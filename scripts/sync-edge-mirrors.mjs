#!/usr/bin/env node
// sync-edge-mirrors.mjs — regenerate the send-push mirror DATA TABLES from
// the canonical src/lib definitions.
//
// The Edge Function cannot import from `src/` (Deno deploy root + Next.js
// alias), so it carries mirrors of the three policy tables that MUST match
// the app exactly:
//
//   ALLOWED_ROUTE_PREFIXES + NOTIFICATION_FALLBACK_ROUTE
//     src/lib/notifications/routes.ts        -> send-push/urls.ts
//   PREFERENCE_KEYS + TYPE_PRIORITY
//     src/lib/notifications/types.ts (SPECS) -> send-push/types.ts
//
// The function *shapes* of the mirrors are hand-maintained (they cannot
// import the app's helpers), but these data tables are generated. This
// script is the generator: --write patches the tables in place (preserving
// the hand-written comments around them); plain run / --check verifies the
// tables match and exits 1 on drift. `src/lib/notifications/edge-mirror.test.ts`
// remains the behavioral gate (same fixture through both implementations).
//
// Usage: node scripts/sync-edge-mirrors.mjs [--write]
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

const WRITE = process.argv.includes("--write");
let mutated = false;
let failed = false;

// ---- tiny TS literal readers (no deps) -----------------------------------

function loadTs(file) {
  return readFileSync(join(root, file), "utf8");
}

// Extract the value of `const NAME = ...` / `const NAME: T = ...` (export optional)
// up to the matching close of the first {/[ (arrays/maps only).
function extractConst(src, name) {
  const re = new RegExp(`(?:export\\s+)?const ${name}(?:\\s*:\\s*[^=]+)?\\s*=\\s*([\\[\\{])`);
  const m = src.match(re);
  if (!m) throw new Error(`export const ${name} not found`);
  const open = m[1];
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < src.length; i++) {
    const ch = src[i];
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return src.slice(m.index + m[0].length - 1, i + 1);
    }
  }
  throw new Error(`unbalanced ${open} for ${name}`);
}

// Extract a string-literal export: `export const NAME = "…";`
function extractConstString(src, name) {
  const re = new RegExp(`export const ${name}(?:\\s*:\\s*[^=]+)?\\s*=\\s*["']([^"']+)["']`);
  const m = src.match(re);
  if (!m) throw new Error(`export const ${name} (string) not found`);
  return m[1];
}

// Patch `export const NAME ... = <body>` (possibly `as const` after) in place.
function patchConst(src, name, newBody) {
  const re = new RegExp(
    `(export const ${name}(?:\\s*:\\s*[^=]+)?\\s*=\\s*)([\\[\\{][\\s\\S]*?)(\\]|\\})(\\s*as const)?(\\s*;)`
  );
  const m = src.match(re);
  if (!m) throw new Error(`patch target ${name} not found`);
  if (m[2] !== newBody || (m[4] ?? "") !== "") {
    return src.slice(0, m.index) + m[1] + newBody + m[3] + m[4] + m[5] + src.slice(m.index + m[0].length);
  }
  return src;
}

function diffLabel(file, name) {
  return `${file}::${name}`;
}

function syncConst({ file, name, newBody, isString = false }) {
  const path = join(root, file);
  const src = readFileSync(path, "utf8");
  const current = isString ? extractConstString(src, name) : extractConst(src, name);
  // Compare semantically: the mirror is hand-formatted (trailing commas etc.),
  // so only the VALUES matter. Parsing both sides makes formatting changes
  // invisible to the gate.
  let same;
  if (isString) {
    same = current === newBody.replace(/^"|"$/g, "");
  } else {
    const canonicalParsed = newBody.trim().startsWith("[")
      ? parseArrayLiteral(newBody)
      : parseObjectLiteral(newBody);
    const mirrorParsed = current.trim().startsWith("[")
      ? parseArrayLiteral(current)
      : parseObjectLiteral(current);
    same = JSON.stringify(canonicalParsed) === JSON.stringify(mirrorParsed);
  }
  if (!same) {
    if (WRITE) {
      const patched = patchConst(src, name, newBody);
      if (patched === src) throw new Error(`patchConst no-op for ${name}`);
      writeFileSync(path, patched);
      mutated = true;
      console.log(`  [write] ${diffLabel(file, name)} patched`);
    } else {
      failed = true;
      console.error(`  [drift] ${diffLabel(file, name)} differs from canonical src/lib`);
      console.error(`    canonical: ${newBody}`);
      console.error(`    mirror:    ${current}`);
    }
  }
}

// ---- canonical data extraction -------------------------------------------

function parseObjectLiteral(src) {
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const out = {};
  const re = /["']?([A-Za-z0-9_]+)["']?\s*:\s*["']([^"']*)["']/g;
  let m;
  while ((m = re.exec(clean))) out[m[1]] = m[2];
  return out;
}

function parseArrayLiteral(src) {
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  return [...clean.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
}

// routes.ts canonical
const routesSrc = loadTs("src/lib/notifications/routes.ts");
const routePrefixes = parseArrayLiteral(extractConst(routesSrc, "ALLOWED_ROUTE_PREFIXES"));
const fallbackRoute = extractConstString(routesSrc, "NOTIFICATION_FALLBACK_ROUTE");

// types.ts canonical — derive the two tables from SPECS
const typesSrc = loadTs("src/lib/notifications/types.ts");
const specsBody = extractConst(typesSrc, "SPECS").replace(/\s+as const\s*$/m, "");
const specEntries = [...specsBody.matchAll(/([A-Z][A-Z0-9_]*)\s*:\s*\{([\s\S]*?)\}/g)];
const prefKeys = {};
const priorities = {};
for (const [, canonical, body] of specEntries) {
  const pref = body.match(/preferenceKey:\s*["']([^"']*)["']/);
  if (pref) prefKeys[canonical] = pref[1];
  const pri = body.match(/priority:\s*["'](high)["']/);
  if (pri) priorities[canonical] = "high";
}

const prefKeysLiteral = Object.entries(prefKeys)
  .map(([k, v]) => `  ${k}: "${v}"`)
  .join(",\n");
const prioritiesLiteral = Object.keys(priorities)
  .map((k) => `  ${k}: "high"`)
  .join(",\n");

// ---- mirror targets --------------------------------------------------------

console.log("sync-edge-mirrors (data tables)");

syncConst({
  file: "supabase/functions/send-push/urls.ts",
  name: "ALLOWED_ROUTE_PREFIXES",
  newBody: "[\n" + routePrefixes.map((p) => `  "${p}"`).join(",\n") + "\n]",
});
syncConst({
  file: "supabase/functions/send-push/urls.ts",
  name: "NOTIFICATION_FALLBACK_ROUTE",
  newBody: `"${fallbackRoute}"`,
  isString: true,
});
syncConst({
  file: "supabase/functions/send-push/types.ts",
  name: "PREFERENCE_KEYS",
  newBody: "{\n" + prefKeysLiteral + "\n}",
});
syncConst({
  file: "supabase/functions/send-push/types.ts",
  name: "TYPE_PRIORITY",
  newBody: "{\n" + prioritiesLiteral + "\n}",
});

if (failed) {
  console.error("\nDrift detected. Run `node scripts/sync-edge-mirrors.mjs --write` to regenerate.");
  process.exit(1);
}
if (mutated) {
  console.log("\nMirrors regenerated. Run `npm test` (edge-mirror suite) to confirm behavioral parity.");
} else {
  console.log("\nNo drift — mirrors match canonical src/lib tables.");
}
