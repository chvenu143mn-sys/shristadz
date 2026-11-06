#!/usr/bin/env node
// verify-routes.mjs — leftover route-directory gate.
//
// Deleted app routes have silently survived in production builds before
// (`src/app/(main)/preview/creator-billing` kept being served for weeks
// after removal). This gate makes that class of leftover impossible to
// commit: any route directory named `preview` or `temp-*` under either app
// tree fails the check, so removing a route means removing the whole
// directory — not just the page file.
//
// Usage:
//   node scripts/verify-routes.mjs            # scan the worktree
//   node scripts/verify-routes.mjs --staged   # only staged paths (pre-commit)
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const STAGED = process.argv.includes("--staged");

const APP_ROOTS = ["src/app", "apps/admin/src/app"];
const BANNED_SEGMENT = (name) => name === "preview" || name.startsWith("temp-");

function fail(lines) {
  for (const line of lines) console.error(line);
  process.exit(1);
}

function findBanned(root) {
  const hits = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (BANNED_SEGMENT(entry.name)) {
          hits.push(full);
        } else {
          walk(full);
        }
      }
    }
  };
  walk(root);
  return hits;
}

function stagedBanned() {
  const staged = execFileSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR"],
    { encoding: "utf8" }
  )
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const hits = [];
  for (const path of staged) {
    const norm = path.split("/").join(sep);
    const isApp = APP_ROOTS.some((root) => {
      const r = root.split("/").join(sep);
      return norm === r || norm.startsWith(r + sep);
    });
    if (!isApp) continue;
    const segments = norm.split(sep);
    for (let i = 0; i < segments.length; i++) {
      if (BANNED_SEGMENT(segments[i])) {
        hits.push(path);
        break;
      }
    }
  }
  return hits;
}

const hits = STAGED ? stagedBanned() : APP_ROOTS.flatMap(findBanned);

if (hits.length === 0) {
  console.log(`verify-routes: ${STAGED ? "staged" : "worktree"} has no leftover preview/temp- route directories.`);
  process.exit(0);
}

fail([
  `verify-routes: ${hits.length} leftover route director${hits.length === 1 ? "y" : "ies"} found:`,
  ...hits.map((h) => `  - ${relative(process.cwd(), h)}`),
  "",
  "Routes under `preview/` or `temp-*/` must be fully removed (directory included) —",
  "orphaned page files keep shipping in production builds after deletion. Delete the",
  "directory and its references, then re-run.",
]);
