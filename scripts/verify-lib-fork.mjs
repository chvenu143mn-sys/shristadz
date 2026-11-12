#!/usr/bin/env node
/**
 * DEBT-003 drift guard.
 *
 * Two Vercel projects in one repo each used to carry their own copy of the same
 * `lib/` modules. Nothing enforced that they matched, and the divergence already
 * produced three different `x-forwarded-for` trust orders across three files
 * that were all "the rate limiter" — each one needing its own security fix.
 *
 * This gate makes the class unrepresentable:
 *   - A module that exists in BOTH `src/lib/` and `apps/admin/src/lib/` must be
 *     byte-identical, unless it is listed in INTENTIONAL_FORKS below with a
 *     written reason.
 *   - Listing a fork is a reviewed code change (it lives in this file), not a
 *     comment in the module that a diff silently satisfies.
 *   - A stale entry (the files have since converged) also fails, so the ledger
 *     cannot rot into a blanket exemption.
 *   - The two `src/types/database.types.ts` copies must be byte-identical as
 *     well (AGENTS.md). They had drifted with a phantom `User.dealLimit`
 *     column that the live database does not have, and nothing caught it —
 *     this gate only scanned `lib/`. Same class of drift, same gate.
 *
 * Runs from pre-commit (`.githooks/pre-commit`) and from CI via
 * `src/lib/lib-fork-drift.test.ts`, which shells out to this file so there is
 * exactly one implementation of the rule.
 *
 * No npm dependencies — plain Node ESM, like the other scripts/verify-*.mjs.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const MAIN_LIB = join(REPO_ROOT, "src", "lib");
const ADMIN_LIB = join(REPO_ROOT, "apps", "admin", "src", "lib");
const MAIN_TYPES = join(REPO_ROOT, "src", "types", "database.types.ts");
const ADMIN_TYPES = join(REPO_ROOT, "apps", "admin", "src", "types", "database.types.ts");

/**
 * Modules that are deliberately NOT shared, with the reason. Keyed by the
 * module's path relative to each app's `src/` (always forward slashes).
 *
 * Two distinct categories live here:
 *   1. Name collisions — the two files do the same job in name only. Merging
 *      them would be a rewrite, not a de-duplication.
 *   2. Genuine forks — the files share a name AND a purpose, but the two apps
 *      need different behaviour for a documented reason.
 */
const INTENTIONAL_FORKS = {
  "lib/routes.ts": {
    kind: "name collision",
    reason:
      "Main: requireAuthOrRedirect (consumer route guard). " +
      "Admin: requireAdmin (panel guard, service-role DB role check + redirect). " +
      "Same filename, different guard.",
  },
  "lib/session.ts": {
    kind: "name collision",
    reason:
      "Main: consumer profile bootstrap (create/repair the User row from the auth " +
      "identity). Admin: panel auth (requireAdmin, MFA + idle-timeout re-checks, " +
      "per-IP API guard, gate-cookie helpers). Only CurrentUser shares a name.",
  },
  "lib/supabase/actions.ts": {
    kind: "name collision",
    reason:
      "Disjoint server-action sets: consumer sign-in/sign-up/reset vs admin " +
      "sign-in + MFA enrolment. Zero shared exports.",
  },
  "lib/mfa-session.ts": {
    kind: "security fork",
    reason:
      "Different cookie namespaces (gn_mfa_* vs gn_admin_mfa*) and different " +
      "signing keys: the main app delegates to lib/mfa-ticket.ts so the Edge " +
      "middleware can verify the identical ticket, while the admin copy signs " +
      "with ADMIN_ACCESS_KEY. Merging would invalidate every live admin session " +
      "and break the admin Edge gate.",
  },
  "lib/validate.ts": {
    kind: "behavioural fork",
    reason:
      "clampInt/clampLimit/normalizeText are shared, but the DEFAULT BOUNDS are " +
      "not: main caps at max=50 / clampLimit max=50, admin at MAX_SAFE_INTEGER / " +
      "100. Thirteen admin routes call clampInt(page, 1) with two arguments and " +
      "depend on the wider bound, so adopting main's defaults would silently cap " +
      "admin pagination at page 50. Fixing this means passing explicit bounds at " +
      "every admin call site, then deleting this entry.",
  },
  "lib/ui/Avatar.tsx": {
    kind: "behavioural fork",
    reason:
      "Main renders the avatar through OptimizedImage + the Bunny CDN pull zone; " +
      "admin uses a plain <img>. Same name and slot, different image pipeline. " +
      "Mirroring either direction changes rendering in one app.",
  },
  "lib/ui/Badge.tsx": {
    kind: "behavioural fork",
    reason:
      "Same badge slot, divergent variants/tokens per app: the main-app badge " +
      "follows the locked consumer token ramp, the admin badge follows panel " +
      "styling. Unifying would restyle one surface.",
  },
  "lib/ui/Button.tsx": {
    kind: "behavioural fork",
    reason:
      "Main Button adds loading (Loader2 + data-loading), a destructive variant, " +
      "and haptics.tap/warning on click; admin Button has neither loading nor " +
      "destructive and uses inline Tailwind instead of ui-btn--* classes. " +
      "Adopting either copy restyles or de-features the other app's CTAs.",
  },
  "lib/ui/Sheet.tsx": {
    kind: "behavioural fork",
    reason:
      "Same dialog slot, different builds: admin Sheet is 34 lines longer " +
      "(cva + radix wiring, different z-index tokens) than the main-app Sheet. " +
      "Unifying changes overlay stacking or behaviour in one app.",
  },
  "lib/api-error.ts": {
    kind: "name collision",
    reason:
      "Main: client-side response parser (apiErrorMessage reads string-or-object " +
      "error bodies). Admin: server-side error constructor (adminError emits " +
      "{ error, requestId } plus a correlated console.error line). Zero shared " +
      "exports; different runtimes (client vs route handler).",
  },
  "lib/rate-limit-registry.ts": {
    kind: "behavioural fork",
    reason:
      "Admin only extends ADMIN_ROUTE_SPECS with the ops console routes " +
      "(/api/ops/incidents, /api/ops/payments) that exist only in the admin " +
      "app backlog mirrored in the main registry, which has no such endpoints. " +
      "Merging would add dead config to the main app's registry.",
  },
};

const SKIP_FILES = new Set([".DS_Store"]);

/** Recursively list files under `dir`, as posix paths relative to `dir`. */
function listFiles(dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (SKIP_FILES.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      for (const nested of listFiles(full)) out.push(posix.join(entry.split(sep).join(posix.sep), nested));
    } else {
      out.push(entry.split(sep).join(posix.sep));
    }
  }
  return out;
}

/**
 * Normalize line endings and trailing whitespace so a CRLF checkout on Windows
 * and an LF checkout on CI Linux compare equal. Anything beyond that counts as
 * real drift.
 */
function normalize(source) {
  return source
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n+$/, "\n");
}

export function checkLibFork() {
  const mainFiles = new Set(listFiles(MAIN_LIB));
  const adminFiles = new Set(listFiles(ADMIN_LIB));
  const shared = [...mainFiles].filter((f) => adminFiles.has(f)).sort();
  const drifted = [];
  const staleLedger = [];

  for (const name of shared) {
    const mainPath = join(MAIN_LIB, name);
    const adminPath = join(ADMIN_LIB, name);
    const a = normalize(readFileSync(mainPath, "utf8"));
    const b = normalize(readFileSync(adminPath, "utf8"));
    if (a === b) continue;
    const key = `lib/${name}`;
    if (key in INTENTIONAL_FORKS) continue;
    drifted.push({ key, mainPath, adminPath });
  }

  for (const key of Object.keys(INTENTIONAL_FORKS)) {
    const name = key.replace(/^lib\//, "");
    if (!mainFiles.has(name) || !adminFiles.has(name)) {
      staleLedger.push({ key, why: "no longer present in BOTH lib trees" });
      continue;
    }
    const a = normalize(readFileSync(join(MAIN_LIB, name), "utf8"));
    const b = normalize(readFileSync(join(ADMIN_LIB, name), "utf8"));
    if (a === b) {
      staleLedger.push({ key, why: "the two copies have converged — delete the entry" });
    }
  }

  return { shared, drifted, staleLedger };
}

/**
 * AGENTS.md requires `src/types/database.types.ts` and
 * `apps/admin/src/types/database.types.ts` to be byte-identical copies. Both
 * apps need their own copy because they are separate Vercel projects with
 * separate build roots, so this is a rule that must be enforced rather than
 * merely documented. It was not: this gate only scanned `lib/`, and the admin
 * copy drifted with a phantom `User.dealLimit` column that the live database
 * does not have.
 */
function checkTypesFile() {
  for (const path of [MAIN_TYPES, ADMIN_TYPES]) {
    if (!existsSync(path)) return { ok: false, why: `missing: ${relative(REPO_ROOT, path)}` };
  }
  if (normalize(readFileSync(MAIN_TYPES, "utf8")) === normalize(readFileSync(ADMIN_TYPES, "utf8"))) {
    return { ok: true };
  }
  return { ok: false, why: "the two copies are no longer byte-identical" };
}

function main() {
  const { shared, drifted, staleLedger } = checkLibFork();
  const forked = Object.keys(INTENTIONAL_FORKS).length;
  const identical = shared.length - forked;
  const lines = [
    `[verify:lib-fork] ${shared.length} module(s) present in both lib trees: ` +
      `${identical} byte-identical, ${forked} intentionally forked, ${drifted.length} drifted.`,
  ];

  if (drifted.length > 0) {
    lines.push("");
    lines.push("BLOCKED: module(s) drifted between src/lib and apps/admin/src/lib:");
    for (const d of drifted) {
      lines.push(`  - ${d.key}`);
      lines.push(`      main : ${relative(REPO_ROOT, d.mainPath)}`);
      lines.push(`      admin: ${relative(REPO_ROOT, d.adminPath)}`);
    }
    lines.push("");
    lines.push("Fix both sides in one change. If the divergence is intentional (different");
    lines.push("contracts, different keys, different runtimes), add an entry to");
    lines.push("INTENTIONAL_FORKS in scripts/verify-lib-fork.mjs with the reason — that");
    lines.push("entry is reviewed in the same diff as the divergence itself.");
    console.error(lines.join("\n"));
    process.exit(1);
  }

  if (staleLedger.length > 0) {
    lines.push("");
    lines.push("BLOCKED: stale INTENTIONAL_FORKS entries in scripts/verify-lib-fork.mjs:");
    for (const s of staleLedger) lines.push(`  - ${s.key}: ${s.why}`);
    console.error(lines.join("\n"));
    process.exit(1);
  }

  const types = checkTypesFile();
  if (!types.ok) {
    lines.push("");
    lines.push("BLOCKED: src/types/database.types.ts must stay byte-identical to");
    lines.push("apps/admin/src/types/database.types.ts (AGENTS.md):");
    lines.push(`  - ${types.why}`);
    lines.push("");
    lines.push("Each app keeps its own copy because they are separate Vercel build roots,");
    lines.push("so both must be edited in the same change - copying one over the other is");
    lines.push("the entire fix.");
    console.error(lines.join("\n"));
    process.exit(1);
  }

  lines.push("[verify:lib-fork] database.types.ts: byte-identical across both apps.");
  console.log(lines.join("\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}