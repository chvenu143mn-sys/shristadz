#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const STALE_PATTERNS = [
  { name: "stale public health route", re: /\/api\/health\/detailed/ },
  {
    name: "stale admin feature flag surface",
    // Admin surface paths are `/feature-flags` and `/api/feature-flags`, but the
    // main app ships a real module at `src/lib/feature-flags.ts`. Require a path
    // boundary and no `.ts`/`.tsx` extension so a module reference never trips
    // this, while `open /feature-flags` and `POST /api/feature-flags` still do.
    re: /(?:GET|POST|PATCH|PUT|DELETE|open|visit)?\s*(?:\/feature-flags(?![\w.-])|\/api\/feature-flags(?![\w.-]))/,
  },
];

export function verifyOpsDocs(files) {
  const errors = [];
  for (const [path, content] of Object.entries(files)) {
    for (const { name, re } of STALE_PATTERNS) {
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        if (!re.test(line)) continue;
        const normalized = line.toLowerCase();
        const isHealthExempt =
          name === "stale public health route" &&
          normalized.includes("/api/health/live") &&
          normalized.includes("/api/health/ready") &&
          (normalized.includes("admin-only") || normalized.includes("admin only"));
        const isFeatureFlagExempt =
          name === "stale admin feature flag surface" &&
          (normalized.includes("do not exist") || normalized.includes("does not exist"));
        if (isHealthExempt || isFeatureFlagExempt) continue;
        errors.push(`${path}: ${name}: ${line.trim()}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

function trackedDocs() {
  const out = execFileSync(
    "git",
    ["ls-files", "--", "docs/ops", "docs/uiux-spec/04-admin-app.md", "docs/architecture/PAGE_INVENTORY.md"],
    { encoding: "utf8" },
  );
  return out.split("\n").map((line) => line.trim()).filter(Boolean);
}

function isCliInvocation() {
  if (!process.argv[1]) return false;
  const invoked = process.argv[1].replace(/\\/g, "/").split("/").pop();
  return invoked === "verify-ops-docs.mjs";
}

if (isCliInvocation()) {
  const files = {};
  for (const path of trackedDocs()) files[path] = readFileSync(path, "utf8");
  const result = verifyOpsDocs(files);
  if (!result.ok) {
    for (const error of result.errors) console.error(`OPS DOCS ERROR: ${error}`);
    console.error(`verify-ops-docs: ${result.errors.length} stale reference(s).`);
    process.exit(1);
  }
  console.log(`verify-ops-docs: ${Object.keys(files).length} doc(s) clean.`);
}
