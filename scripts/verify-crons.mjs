#!/usr/bin/env node
// verify-crons.mjs — Vercel cron plan gate.
//
// `tsc` and `eslint` never look at vercel.json, so an over-frequent cron
// sails through typecheck/lint and then kills the deploy. Worse: on Hobby
// Vercel rejects the deployment BEFORE creating a record, so the GitHub
// webhook answers 200, the dashboard shows nothing, and the push looks
// "lost" (see docs/CRON_JOBS.md — Oct 2026: a9a54b2 + b2b9d0e silently
// never deployed after the Pro trial lapsed).
//
// Rule enforced: every cron must run at most ONCE per day, unless the
// project is actually on Pro/Enterprise. Plan resolution:
//   1. VERCEL_PLAN env (hobby | pro | enterprise) — set VERCEL_PLAN=pro
//      locally/CI only while the team is really on Pro.
//   2. Default: hobby (strictest). A Pro schedule fails loudly here instead
//      of silently never deploying — that is the point of the gate.
//
// Usage:
//   node scripts/verify-crons.mjs            # worktree vercel.json
//   node scripts/verify-crons.mjs --staged   # staged vercel.json (pre-commit;
//                                            // skips clean when not staged)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PLAN = (process.env.VERCEL_PLAN ?? "hobby").toLowerCase();
const STAGED = process.argv.includes("--staged");

function fail(lines) {
  for (const line of lines) console.error(line);
  process.exit(1);
}

function loadVercelJson() {
  if (STAGED) {
    const staged = execFileSync(
      "git",
      ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "--", "vercel.json"],
      { encoding: "utf8" }
    )
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!staged.includes("vercel.json")) {
      console.log("verify-crons: vercel.json not staged — skipping.");
      process.exit(0);
    }
    return execFileSync("git", ["show", ":vercel.json"], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    });
  }
  return readFileSync("vercel.json", "utf8");
}

// Expand one cron field to its value set. Returns null when the field uses
// anything Vercel rejects (names like MON/JAN, out-of-range numbers).
function expandField(field, min, max) {
  const values = new Set();
  const addRange = (from, to, step) => {
    for (let v = from; v <= to; v += step) values.add(v);
  };
  for (const raw of field.split(",")) {
    if (raw === "*") {
      addRange(min, max, 1);
      continue;
    }
    let m = raw.match(/^\*\/(\d+)$/);
    if (m) {
      const step = Number(m[1]);
      if (step < 1) return null;
      addRange(min, max, step);
      continue;
    }
    m = raw.match(/^(\d+)(?:-(\d+))?(?:\/(\d+))?$/);
    if (!m) return null;
    const from = Number(m[1]);
    const to = m[2] !== undefined ? Number(m[2]) : m[3] !== undefined ? max : from;
    const step = m[3] !== undefined ? Number(m[3]) : 1;
    if (step < 1 || from < min || to > max || from > to) return null;
    addRange(from, to, step);
  }
  return values;
}

// Conservative Hobby math: on any day the schedule fires, it fires
// |minutes| x |hours| times. More than 1 run on an active day violates the
// once-per-day limit, regardless of which months/weekdays are selected.
function analyze(schedule) {
  const parts = schedule.trim().split(/\s+/);
  if (parts.length !== 5) return { error: `expected 5 fields, got ${parts.length}` };
  const [mi, hh, dom, mo, dow] = parts;
  const minutes = expandField(mi, 0, 59);
  const hours = expandField(hh, 0, 23);
  const dayOfMonth = expandField(dom, 1, 31);
  const month = expandField(mo, 1, 12);
  const dayOfWeek = expandField(dow, 0, 7);
  if (!minutes || !hours || !dayOfMonth || !month || !dayOfWeek) {
    return { error: "unsupported value (Vercel allows numbers, ranges, steps, lists only — no MON/JAN names)" };
  }
  if (dom !== "*" && dow !== "*") {
    return { error: "day-of-month and day-of-week are both restricted (Vercel requires one of them to be *)" };
  }
  return { runsPerActiveDay: minutes.size * hours.size };
}

const raw = loadVercelJson();
let parsed;
try {
  parsed = JSON.parse(raw);
} catch {
  fail(["verify-crons: vercel.json is not valid JSON (would fail deploy)."]);
}

const crons = parsed.crons ?? [];
if (!Array.isArray(crons) || crons.length === 0) {
  console.log("verify-crons: no crons configured — nothing to check.");
  process.exit(0);
}

const problems = [];
for (const cron of crons) {
  const label = `${cron.path} (${cron.schedule})`;
  const result = analyze(String(cron.schedule ?? ""));
  if (result.error) {
    problems.push(`  REJECTED ${label} — ${result.error}.`);
  } else if (PLAN !== "pro" && PLAN !== "enterprise" && result.runsPerActiveDay > 1) {
    problems.push(
      `  TOO FREQUENT ${label} — up to ${result.runsPerActiveDay} runs on an active day, ` +
        `but plan '${PLAN}' allows each cron at most once per day.`
    );
  }
}

if (problems.length > 0) {
  fail([
    "verify-crons: staged vercel.json has cron schedules the current plan rejects.",
    "On Hobby such a push returns webhook-200 yet creates NO deployment (silent skip) —",
    "or fails CLI deploy outright. Fix the schedule (one minute x one hour per day),",
    "or set VERCEL_PLAN=pro only while the team is really on Pro. See docs/CRON_JOBS.md.",
    ...problems,
  ]);
}

console.log(
  `verify-crons: ${crons.length} cron(s) checked against plan '${PLAN}' — clean.`
);
