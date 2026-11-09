#!/usr/bin/env node
// rate-limit-coverage.mjs — route-coverage gate for rate limiting.
//
// WHY THIS EXISTS
// The rate-limit registry (src/lib/rate-limit-registry.ts) claims to classify
// every API route in BOTH applications. Nothing else checks that claim: tsc
// only sees the registry, and eslint never looks at the route tree. A new
// `route.ts` with no registry entry is therefore silently UNLIMITED — the
// middleware finds no policy, calls no bucket, and the route is wide open.
//
// This gate walks `src/app/api/**/route.ts` and
// `apps/admin/src/app/api/**/route.ts`, extracts every exported HTTP handler
// from the source, and fails (exit 1) when:
//
//   * a route file is not classified in the registry,
//   * a method exported by a route file has no explicit default,
//   * a registry pattern has no route file (stale entry),
//   * two specs expand to the same (app, key, method),
//   * a MAIN-app spec overrides its derived key (hidden alias),
//   * an admin category is outside the DB enum, or
//   * an admin key override is not in the reviewed legacy allowlist.
//
// It also writes a machine-readable (coverage.json) and a human-readable
// (coverage.md) report under reports/rate-limits/ on every successful run.
//
// Usage:
//   node scripts/rate-limit-coverage.mjs            # both apps, write report
//   node scripts/rate-limit-coverage.mjs --no-report  # gate only
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WRITE_REPORT = !process.argv.includes("--no-report");

/* -------------------------------------------------------------------------- */
/* Load the shared registry without a TS build step.                          */
/* -------------------------------------------------------------------------- */

async function loadRegistry() {
  const path = join(ROOT, "src", "lib", "rate-limit-registry.ts");
  const source = readFileSync(path, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const url = `data:text/javascript;base64,${Buffer.from(js, "utf8").toString("base64")}`;
  return import(url);
}

/* -------------------------------------------------------------------------- */
/* Route discovery                                                            */
/* -------------------------------------------------------------------------- */

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const METHOD_RE =
  /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g;

function walk(dir, base = dir) {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else if (entry.name === "route.ts" || entry.name === "route.tsx") {
      out.push(relative(base, full).replace(/\\/g, "/"));
    }
  }
  return out;
}

function exportedMethods(source) {
  const found = new Set();
  let match;
  METHOD_RE.lastIndex = 0;
  while ((match = METHOD_RE.exec(source))) found.add(match[1]);
  return HTTP_METHODS.filter((m) => found.has(m));
}

/** `/api/users/[id]` and `/api/users/[userId]` describe the same route shape. */
function canonical(pattern) {
  return pattern.replace(/\[[^\]]+\]/g, "[]").replace(/\/+$/, "");
}

function discover(app, apiDir) {
  return walk(apiDir).map((file) => {
    // `file` is relative ("alerts/route.ts" / "videos/[id]/route.ts").
    const pattern = `/api/${file.replace(/\/route\.tsx?$/, "")}`;
    return {
      app,
      file: relative(ROOT, join(apiDir, file)).replace(/\\/g, "/"),
      pattern,
      canonical: canonical(pattern),
      methods: exportedMethods(readFileSync(join(apiDir, file), "utf8")),
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Checks                                                                     */
/* -------------------------------------------------------------------------- */

const registry = await loadRegistry();
const { ROUTE_SPECS, ROUTE_DEFINITIONS, ROUTE_SPECS: SPECS } = registry;

/**
 * Admin key overrides that predate the registry and are already in the DB.
 * A pattern may legitimately carry more than one key: `/api/users` is split by
 * method into `users` (GET/PATCH) and `users-plan-grant` (POST).
 */
const LEGACY_ADMIN_KEYS = {
  "/api/users/[id]/purge": ["users-purge"],
  "/api/categories/[id]/image": ["categories-image"],
  "/api/categories/[id]/transfer": ["categories-transfer"],
  "/api/applications/[kind]/[id]": ["applications-id"],
  "/api/users": ["users-plan-grant"],
  "/api/deal-categories/[id]/slots/[slotId]/release": ["deal-categories-release"],
};

const routes = [
  ...discover("main", join(ROOT, "src", "app", "api")),
  ...discover("admin", join(ROOT, "apps", "admin", "src", "app", "api")),
];

const problems = [];
const fail = (msg) => problems.push(msg);

// 1. Every route file is classified.
const specsByAppCanonical = new Map();
for (const app of ["main", "admin"]) {
  for (const spec of SPECS[app]) {
    const key = `${app}:${canonical(spec.pattern)}`;
    const list = specsByAppCanonical.get(key) ?? [];
    list.push(spec);
    specsByAppCanonical.set(key, list);
  }
}

const unclassified = routes.filter(
  (r) => !specsByAppCanonical.has(`${r.app}:${r.canonical}`)
);
for (const r of unclassified) fail(`UNCLASSIFIED ${r.app} ${r.pattern} (${r.file})`);

// 2. Every exported method has an explicit default.
const uncovered = [];
for (const route of routes) {
  const specs = specsByAppCanonical.get(`${route.app}:${route.canonical}`) ?? [];
  for (const method of route.methods) {
    const effective = method === "HEAD" ? "GET" : method;
    const covered = specs.some((s) => s.defaults[effective] || s.defaults["*"]);
    if (!covered) {
      uncovered.push(`${route.app} ${route.pattern} ${method}`);
      fail(`NO POLICY ${route.app} ${route.pattern} ${method}`);
    }
  }
}

// 3. No stale registry entry.
const onDisk = new Set(routes.map((r) => `${r.app}:${r.canonical}`));
for (const app of ["main", "admin"]) {
  for (const spec of SPECS[app]) {
    if (!onDisk.has(`${app}:${canonical(spec.pattern)}`)) {
      fail(`STALE REGISTRY ${app} ${spec.pattern} has no route file`);
    }
  }
}

// 4. No duplicate (app, key, method).
const seen = new Map();
for (const definition of ROUTE_DEFINITIONS) {
  const id = `${definition.app}:${definition.key}:${definition.method}`;
  if (seen.has(id)) {
    fail(`DUPLICATE ${id} (${seen.get(id)} + ${definition.pattern})`);
  } else {
    seen.set(id, definition.pattern);
  }
}

// 5. Main-app keys must be derived from the pattern — no hidden aliases.
for (const spec of SPECS.main) {
  const derived = registry.routeKeyFromPattern(spec.pattern);
  if (spec.key && spec.key !== derived) {
    fail(`MAIN KEY OVERRIDE ${spec.pattern} uses "${spec.key}" (derived "${derived}")`);
  }
}

// 6 + 7. Admin category enum + reviewed legacy-key allowlist.
for (const spec of SPECS.admin) {
  if (!registry.isAdminPolicyCategory(spec.category)) {
    fail(`ADMIN CATEGORY ${spec.pattern} uses "${spec.category}" (outside the DB enum)`);
  }
  if (spec.key) {
    const allowed = LEGACY_ADMIN_KEYS[spec.pattern] ?? [];
    if (!allowed.includes(spec.key)) {
      fail(
        `ADMIN KEY OVERRIDE ${spec.pattern} uses "${spec.key}" but is not in the ` +
          `reviewed legacy allowlist in scripts/rate-limit-coverage.mjs`
      );
    }
  }
}

/* -------------------------------------------------------------------------- */
/* 8. Middleware limits must never be TIGHTER than a route's own limit.       */
/*                                                                            */
/* Most main-app routes already call the limiter themselves with a named      */
/* constant from src/lib/rate-limit.ts (UPLOAD, LOGIN, FEEDBACK, ...), and    */
/* the registry mirrors those numbers. The middleware adds a SECOND bucket    */
/* keyed by route + method. When the two agree, behaviour is unchanged. When  */
/* the registry is LOOSER, the route's own limit still wins. But when the     */
/* registry is TIGHTER it silently overrides a number a human chose for that  */
/* endpoint — that is how a 3/hour global default ends up throttling a route  */
/* that deliberately allowed 60. Nothing else catches it: the route file, the */
/* registry, tsc and eslint all stay individually valid.                      */
/* -------------------------------------------------------------------------- */

const RL_CONSTANTS_RE =
  /export const ([A-Z_]+)\s*=\s*\{\s*limit:\s*(\d+)\s*,\s*windowMs:\s*([\d_]+)\s*\}/g;
const LIMITER_CALL_RE = /rateLimit|rateLimitGuard|consumeMany/;
// Only names actually IMPORTED from the rate-limit module count. A bare
// /\bADMIN\b/ test also matches the string literal in `role === "ADMIN"`, which
// is how this check first produced 23 bogus "tighter than route" failures for
// routes whose limits were byte-for-byte equal to the registry's.
const RL_IMPORT_RE = /import\s*\{([^}]+)\}\s*from\s*["'][^"']*rate-limit["']/g;

function loadLimitConstants() {
  const source = readFileSync(join(ROOT, "src", "lib", "rate-limit.ts"), "utf8");
  const out = new Map();
  let match;
  RL_CONSTANTS_RE.lastIndex = 0;
  while ((match = RL_CONSTANTS_RE.exec(source))) {
    out.set(match[1], {
      limit: Number(match[2]),
      windowMs: Number(match[3].replace(/_/g, "")),
    });
  }
  return out;
}

/** Named limiter constants this file actually imports from the rate-limit module. */
function importedLimitConstants(source) {
  const imported = new Set();
  let match;
  RL_IMPORT_RE.lastIndex = 0;
  while ((match = RL_IMPORT_RE.exec(source))) {
    for (const raw of match[1].split(",")) {
      const name = raw.trim().split(/\s+as\s+/)[0].trim();
      if (name) imported.add(name);
    }
  }
  return [...imported];
}

const limitConstants = loadLimitConstants();
const overlaps = [];
const tighter = [];

for (const route of routes) {
  if (route.app !== "main") continue;
  const source = readFileSync(join(ROOT, route.file), "utf8");
  // Only routes that self-limit are at risk of being undercut.
  if (!LIMITER_CALL_RE.test(source)) continue;

  const used = importedLimitConstants(source).filter((name) => limitConstants.has(name));
  if (used.length === 0) continue;

  const key = registry.routeKeyFromPattern(route.pattern);
  const definitions = registry.definitionsForKey("main", key) ?? [];

  for (const method of route.methods) {
    const effective = method === "HEAD" ? "GET" : method;
    const definition = definitions.find((d) => d.method === effective);
    if (!definition) continue;

    const registryPerHour =
      (definition.default.limit / definition.default.windowMs) * 3_600_000;

    for (const name of used) {
      const constant = limitConstants.get(name);
      const routePerHour = (constant.limit / constant.windowMs) * 3_600_000;
      overlaps.push({ route: route.pattern, method: effective, constant: name });
      // Strictly tighter, with a relative epsilon so equal limits are never
      // reported as an override (60/60s vs 60/60s must pass).
      if (registryPerHour < routePerHour - Math.abs(routePerHour) * 1e-9) {
        tighter.push(
          `${route.pattern} ${effective}: registry ${definition.default.limit}/` +
            `${definition.default.windowMs / 1000}s is TIGHTER than this route's own ` +
            `${name} (${constant.limit}/${constant.windowMs / 1000}s)`
        );
        fail(
          `TIGHTER THAN ROUTE ${route.pattern} ${effective} — registry ` +
            `${definition.default.limit}/${definition.default.windowMs / 1000}s vs ` +
            `route ${name} ${constant.limit}/${constant.windowMs / 1000}s`
        );
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Report                                                                     */
/* -------------------------------------------------------------------------- */

const definitionCount = (app) => ROUTE_DEFINITIONS.filter((d) => d.app === app).length;
const methodCount = (app) =>
  routes.filter((r) => r.app === app).reduce((n, r) => n + r.methods.length, 0);

const byCategory = {};
for (const definition of ROUTE_DEFINITIONS) {
  const key = `${definition.app}:${definition.category}`;
  byCategory[key] = (byCategory[key] ?? 0) + 1;
}
const byScope = {};
for (const definition of ROUTE_DEFINITIONS) {
  const key = `${definition.app}:${definition.default.scope}`;
  byScope[key] = (byScope[key] ?? 0) + 1;
}

const report = {
  generatedAt: new Date().toISOString(),
  ok: problems.length === 0,
  summary: {
    main: {
      routeFiles: routes.filter((r) => r.app === "main").length,
      methodPolicies: definitionCount("main"),
      exportedMethods: methodCount("main"),
    },
    admin: {
      routeFiles: routes.filter((r) => r.app === "admin").length,
      methodPolicies: definitionCount("admin"),
      exportedMethods: methodCount("admin"),
    },
    unclassified: unclassified.length,
    uncoveredMethods: uncovered.length,
    duplicates: problems.filter((p) => p.startsWith("DUPLICATE")).length,
    staleEntries: problems.filter((p) => p.startsWith("STALE REGISTRY")).length,
    legacyAdminKeyOverrides: Object.keys(LEGACY_ADMIN_KEYS).length,
    doubleBucketedRoutes: new Set(overlaps.map((o) => `${o.route} ${o.method}`)).size,
    tighterThanRoute: tighter.length,
  },
  byCategory,
  byScope,
  routes: routes
    .map((r) => ({
      app: r.app,
      pattern: r.pattern,
      file: r.file,
      methods: r.methods,
      classified: specsByAppCanonical.has(`${r.app}:${r.canonical}`),
    }))
    .sort((a, b) => a.app.localeCompare(b.app) || a.pattern.localeCompare(b.pattern)),
  problems,
};

function markdown(data) {
  const lines = [];
  lines.push("# Rate-limit route coverage");
  lines.push("");
  lines.push(`Generated: ${data.generatedAt}`);
  lines.push(`Status: **${data.ok ? "PASS" : "FAIL"}**`);
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push("| App | Route files | Exported methods | Method policies |");
  lines.push("| --- | ---: | ---: | ---: |");
  for (const app of ["main", "admin"]) {
    const s = data.summary[app];
    lines.push(`| ${app} | ${s.routeFiles} | ${s.exportedMethods} | ${s.methodPolicies} |`);
  }
  lines.push("");
  lines.push(
    `Unclassified routes: ${data.summary.unclassified} · uncovered methods: ` +
      `${data.summary.uncoveredMethods} · duplicates: ${data.summary.duplicates} · ` +
      `stale entries: ${data.summary.staleEntries}`
  );
  lines.push("");
  lines.push(
    `Routes behind a second (middleware) bucket as well as their own limiter: ` +
      `${data.summary.doubleBucketedRoutes} · registry defaults tighter than a route's own ` +
      `limit (must be 0): ${data.summary.tighterThanRoute}`
  );
  lines.push("");
  lines.push(
    "> A route that calls the limiter itself is counted twice: once by its own code and"
  );
  lines.push(
    "> once by the middleware. That is harmless while the registry default is equal or"
  );
  lines.push(
    "> looser (the route's own limit decides), and is a bug when the registry is tighter,"
  );
  lines.push("> because it silently overrides a number chosen for that endpoint.");
  lines.push("");
  lines.push("## Policies by category");
  lines.push("");
  lines.push("| App / category | Policies |");
  lines.push("| --- | ---: |");
  for (const [key, value] of Object.entries(data.byCategory).sort()) {
    lines.push(`| ${key} | ${value} |`);
  }
  lines.push("");
  lines.push("## Policies by scope");
  lines.push("");
  lines.push("| App / scope | Policies |");
  lines.push("| --- | ---: |");
  for (const [key, value] of Object.entries(data.byScope).sort()) {
    lines.push(`| ${key} | ${value} |`);
  }
  lines.push("");
  if (data.problems.length > 0) {
    lines.push("## Problems");
    lines.push("");
    lines.push("```");
    for (const problem of data.problems) lines.push(problem);
    lines.push("```");
    lines.push("");
  }
  lines.push("## Routes");
  lines.push("");
  lines.push("| App | Pattern | Methods | Classified | File |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const route of data.routes) {
    lines.push(
      `| ${route.app} | \`${route.pattern}\` | ${route.methods.join(", ") || "—"} | ` +
        `${route.classified ? "yes" : "**NO**"} | \`${route.file}\` |`
    );
  }
  lines.push("");
  return lines.join("\n");
}

if (WRITE_REPORT) {
  const outDir = join(ROOT, "reports", "rate-limits");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "coverage.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  writeFileSync(join(outDir, "coverage.md"), markdown(report), "utf8");
}

if (problems.length > 0) {
  console.error("verify:rate-limits FAILED — the registry does not cover the route tree.");
  console.error(
    `  main: ${report.summary.main.routeFiles} route files / ${report.summary.main.methodPolicies} policies; ` +
      `admin: ${report.summary.admin.routeFiles} route files / ${report.summary.admin.methodPolicies} policies`
  );
  console.error(
    "  Add a spec to src/lib/rate-limit-registry.ts (and copy it byte-identically to " +
      "apps/admin/src/lib/) — an unclassified route has NO rate limit at runtime."
  );
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log(
  `verify:rate-limits: ${report.summary.main.routeFiles} main + ` +
    `${report.summary.admin.routeFiles} admin route files fully classified ` +
    `(${report.summary.main.methodPolicies} + ${report.summary.admin.methodPolicies} method policies)` +
    (WRITE_REPORT ? " — report written to reports/rate-limits/." : ".")
);
