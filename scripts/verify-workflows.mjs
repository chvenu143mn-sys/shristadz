#!/usr/bin/env node
// verify-workflows.mjs — GitHub Actions workflow parse/shape gate.
//
// Why this exists: GitHub does NOT report a malformed workflow file as a YAML
// error. When `.github/workflows/*.yml` fails to parse, GitHub registers ZERO
// triggers — `workflow_dispatch` answers 422 "Workflow does not have
// 'workflow_dispatch' trigger", scheduled runs are created with no jobs, and
// pushes never start a run. Nothing fails, nothing is logged.
//
// Nothing else in this repo reads these files: tsc and eslint never open them,
// `verify:crons` only reads vercel.json, and the pre-commit hook did not look
// at them either. In 2026-11 an `Authorization: Bearer …` step written as a
// plain scalar (a colon-space is illegal inside an unquoted scalar) made
// warmer.yml unparsable, and the warmer silently never ran. This gate is the
// only local check for that class.
//
// Checks per file:
//   1. Parses as exactly one YAML document (a parse error names file:line:col).
//   2. Is a mapping carrying a non-empty trigger key (`on`).
//   3. Has a non-empty `jobs` mapping; every job either declares a reusable
//      `uses:` workflow or has `runs-on:` plus a non-empty `steps:` list.
//   4. Every `schedule:` trigger carries a valid 5-field cron expression.
//
// Usage:
//   node scripts/verify-workflows.mjs            # every workflow file
//   node scripts/verify-workflows.mjs --staged   # staged files only (pre-commit;
//                                                # skips clean when none staged)
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import yaml from "js-yaml";

const WORKFLOW_DIR = ".github/workflows";
const EXTENSIONS = [".yml", ".yaml"];

function validateTriggers(add, triggers) {
  if (triggers === null || triggers === undefined) {
    add("has no trigger key (`on:`) — GitHub would never run this workflow.");
    return;
  }
  if (typeof triggers === "string") return;
  if (Array.isArray(triggers)) {
    if (triggers.length === 0) add("`on:` is an empty list.");
    return;
  }
  if (typeof triggers !== "object") {
    add(`\`on:\` must be a string, list or mapping (got ${typeof triggers}).`);
    return;
  }
  const names = Object.keys(triggers);
  if (names.length === 0) add("`on:` is an empty mapping — no trigger is registered.");
  if (!names.includes("schedule")) return;
  const schedules = triggers.schedule;
  if (!Array.isArray(schedules) || schedules.length === 0) {
    add("`on.schedule` must be a non-empty list of `- cron:` entries.");
    return;
  }
  for (const [index, entry] of schedules.entries()) {
    const cron = entry && typeof entry === "object" ? entry.cron : undefined;
    if (typeof cron !== "string" || cron.trim() === "") {
      add(`\`on.schedule[${index}]\` is missing a \`cron:\` string.`);
    } else if (cron.trim().split(/\s+/).length !== 5) {
      add(`\`on.schedule[${index}]: ${cron}\` is not a 5-field cron expression.`);
    }
  }
}

function validateJobs(add, jobs) {
  if (!jobs || typeof jobs !== "object" || Array.isArray(jobs)) {
    add("has no `jobs:` mapping.");
    return;
  }
  const ids = Object.keys(jobs);
  if (ids.length === 0) {
    add("`jobs:` is empty.");
    return;
  }
  for (const id of ids) {
    const job = jobs[id];
    if (!job || typeof job !== "object" || Array.isArray(job)) {
      add(`job \`${id}\` is not a mapping.`);
      continue;
    }
    if (typeof job.uses === "string") {
      if (job.uses.trim() === "") add(`job \`${id}\` has an empty \`uses:\`.`);
      continue;
    }
    if (typeof job["runs-on"] !== "string" && !Array.isArray(job["runs-on"])) {
      add(`job \`${id}\` has no \`runs-on:\` (only a reusable \`uses:\` job may omit it).`);
    }
    if (!Array.isArray(job.steps) || job.steps.length === 0) {
      add(`job \`${id}\` has no \`steps:\` — the job would be created and do nothing.`);
      continue;
    }
    for (const [index, step] of job.steps.entries()) {
      if (!step || typeof step !== "object" || Array.isArray(step)) {
        add(`job \`${id}\` step ${index + 1} is not a mapping (a bare string step cannot run).`);
        continue;
      }
      if (typeof step.uses !== "string" && typeof step.run !== "string") {
        add(`job \`${id}\` step ${index + 1} has neither \`uses:\` nor \`run:\`.`);
      }
    }
  }
}

/**
 * Pure inspection of one workflow source. Returns a list of human-readable
 * problems (empty = clean). Exported so the regression test can drive it
 * without touching the real `.github/workflows` tree.
 */
export function inspectWorkflow(source, file = "<workflow>") {
  const problems = [];
  const add = (message) => problems.push(`  ${file}: ${message}`);

  let document;
  try {
    document = yaml.load(source, { filename: file });
  } catch (error) {
    const mark = error.mark;
    const where = mark ? `${file}:${mark.line + 1}:${mark.column + 1}` : file;
    const reason = String(error.reason ?? error.message ?? error).split("\n")[0];
    return [
      `  ${where}: YAML does not parse — ${reason}.`,
      "    GitHub reports no error for this: it registers ZERO triggers (see file header).",
    ];
  }

  if (!document || typeof document !== "object" || Array.isArray(document)) {
    add("is not a YAML mapping.");
    return problems;
  }
  if (!Object.prototype.hasOwnProperty.call(document, "on")) {
    add("has no top-level `on:` key.");
  } else {
    validateTriggers(add, document.on);
  }
  validateJobs(add, document.jobs);
  return problems;
}

function listWorkflows() {
  return readdirSync(WORKFLOW_DIR)
    .filter((name) => EXTENSIONS.some((ext) => name.endsWith(ext)))
    .map((name) => `${WORKFLOW_DIR}/${name}`)
    .sort();
}

function stagedWorkflows() {
  return execFileSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "--", `${WORKFLOW_DIR}/*`],
    { encoding: "utf8" }
  )
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && EXTENSIONS.some((ext) => line.endsWith(ext)))
    .sort();
}

function main() {
  const staged = process.argv.includes("--staged");
  const files = staged ? stagedWorkflows() : listWorkflows();

  if (files.length === 0) {
    console.log(
      staged ? "verify-workflows: no workflow file staged — skipping." : `verify-workflows: no files in ${WORKFLOW_DIR}.`
    );
    process.exit(0);
  }

  const problems = files.flatMap((file) =>
    inspectWorkflow(staged ? execFileSync("git", ["show", `:${file}`], { encoding: "utf8" }) : readFileSync(file, "utf8"), file)
  );

  if (problems.length > 0) {
    console.error("verify-workflows: workflow files GitHub would not register correctly:");
    for (const line of problems) console.error(line);
    console.error(
      "A file that does not parse registers NO triggers — `workflow_dispatch` returns 422 and" +
        " scheduled runs have no jobs. Quote scalars that contain `: ` or use a block scalar (`run: |`)."
    );
    process.exit(1);
  }

  console.log(`verify-workflows: ${files.length} workflow file(s) parsed and shaped cleanly.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
