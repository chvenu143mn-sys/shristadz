#!/usr/bin/env node
// gen-screens-inventory.mjs — derive the screen census from the route tree.
//
// The screens inventory (docs/uiux-spec/02-screens-inventory.md) is a
// hand-maintained list that drifted (claimed 66 page.tsx; the tree had 74).
// This script makes the *census* derived: it globs `src/app/**/page.tsx`
// (and the admin app's `(panel)` group), groups routes, and prints the count
// + sorted route list. Run it to refresh the numbers; the verify mode fails
// if the tree disagrees with the frozen-as-of census recorded in the doc.
//
// Usage:
//   node scripts/gen-screens-inventory.mjs            # print census (JSON)
//   node scripts/gen-screens-inventory.mjs --check    # compare vs EXPECTED
//
// EXPECTED is the 2026-11-14 re-enumeration (74 page.tsx = 72 screens +
// 2 boundaries — the 404/500 boundary pages are not page.tsx files).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, sep } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

// Hard expectation from the 2026-11-14 census (review M1/M9). If the tree
// evolves, update BOTH the doc header and this constant deliberately.
const EXPECTED_PAGE_TSX = 74;
// page.tsx under (panel), INCLUDING the root redirect (panel)/page.tsx
// (= 53 screens + 1 root redirect, as recorded in the review).
const EXPECTED_ADMIN_PANEL_PAGES = 54;

function walk(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc);
    } else if (entry.isFile() && entry.name === "page.tsx") {
      acc.push(relative(root, full).split(sep).join("/"));
    }
  }
  return acc;
}

const mainPages = walk(join(root, "src", "app")).sort();
const adminPanelPages = walk(join(root, "apps", "admin", "src", "app", "(panel)")).sort();

// Group main routes by top segment for a readable census.
const groups = {};
for (const p of mainPages) {
  const parts = p.split("/");
  // "src/app/page.tsx" -> root; "src/app/(main)/foo/page.tsx" -> (main)
  const seg = parts.length === 3 ? "(root)" : (parts[2] ?? "(root)");
  (groups[seg] ??= []).push(p);
}

const census = {
  generatedAt: "2026-11-14",
  main: {
    pageTsx: mainPages.length,
    screens: mainPages.length,
    groups: Object.fromEntries(
      Object.entries(groups)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([g, pages]) => [g, pages.length])
    ),
    routes: mainPages,
  },
  admin: {
    panelPageTsx: adminPanelPages.length,
    routes: adminPanelPages,
  },
};

if (process.argv.includes("--check")) {
  const failures = [];
  if (census.main.pageTsx !== EXPECTED_PAGE_TSX) {
    failures.push(
      `main page.tsx census drifted: expected ${EXPECTED_PAGE_TSX}, found ${census.main.pageTsx}`
    );
  }
  if (census.admin.panelPageTsx !== EXPECTED_ADMIN_PANEL_PAGES) {
    failures.push(
      `admin (panel) page.tsx census drifted: expected ${EXPECTED_ADMIN_PANEL_PAGES}, found ${census.admin.panelPageTsx}`
    );
  }
  if (failures.length) {
    console.error("[gen-screens-inventory] census drift:");
    for (const f of failures) console.error("  - " + f);
    console.error("Update docs/uiux-spec/02-screens-inventory.md AND this script's EXPECTED_* together.");
    process.exit(1);
  }
  console.log(`census ok: main ${census.main.pageTsx} page.tsx, admin (panel) ${census.admin.panelPageTsx}`);
  process.exit(0);
}

console.log(JSON.stringify(census, null, 2));
