#!/usr/bin/env node
// OSV scan over both lockfiles. Warns (does not fail) when the scanner binary
// is unavailable so local/dev runs stay usable; CI installs it before this step.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const lockfiles = ["package-lock.json", "apps/admin/package-lock.json"].filter(existsSync);
if (lockfiles.length === 0) {
  console.error("verify-osv: no lockfiles found");
  process.exit(1);
}

const probe = spawnSync("osv-scanner", ["--version"], { stdio: "ignore" });
if (probe.status !== 0) {
  console.warn("verify-osv: osv-scanner not installed  -  skipping (install it to enforce this gate)");
  process.exit(0);
}

const result = spawnSync("osv-scanner", ["scan", "source", ...lockfiles.map((l) => `--lockfile=${l}`)], {
  stdio: "inherit",
});
if (result.status !== 0) {
  console.error("verify-osv: vulnerabilities found");
  process.exit(1);
}
console.log("verify-osv: clean");
