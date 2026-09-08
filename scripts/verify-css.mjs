#!/usr/bin/env node
// verify-css.mjs — CSS structural gate.
//
// `tsc` and `eslint` do not parse stylesheets, so a broken .css file sails
// through typecheck/lint and only explodes in `next build` on Vercel
// (see: discover.css stray `}` at 138:1 that killed the 48abc01 deploy).
//
// NOTE: PostCSS's own parser is error-recovering and does NOT throw on
// stray closing braces, so this gate uses a strict structural scan instead:
// every `{`, `(`, `[` must balance, and depth may never go negative.
// That is exactly the failure class webpack's css-loader rejects.
//
// Usage:
//   node scripts/verify-css.mjs            # all tracked *.css
//   node scripts/verify-css.mjs --staged   # staged *.css only (pre-commit)
//   node scripts/verify-css.mjs a.css b.css
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

function trackedCssFiles() {
  const out = execFileSync("git", ["ls-files", "--", "*.css"], { encoding: "utf8" });
  return out.split("\n").map((s) => s.trim()).filter(Boolean);
}

function stagedCssFiles() {
  const out = execFileSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "--", "*.css"],
    { encoding: "utf8" }
  );
  return out.split("\n").map((s) => s.trim()).filter(Boolean);
}

function stagedBlob(path) {
  return execFileSync("git", ["show", `:${path}`], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
}

const PAIRS = { "{": "}", "(": ")", "[": "]" };
const OPENERS = new Set(Object.keys(PAIRS));
const CLOSERS = new Set(Object.values(PAIRS));

// Strict scan: braces inside /* comments */ and "strings" don't count.
function checkStructure(name, css) {
  const stack = [];
  let line = 1;
  let col = 0;
  let i = 0;
  const errors = [];
  const pos = () => `${name}:${line}:${col}`;

  while (i < css.length) {
    const c = css[i];
    const next = css[i + 1];
    col += 1;

    if (c === "\n") {
      line += 1;
      col = 0;
      i += 1;
      continue;
    }
    // Block comment: skip to */
    if (c === "/" && next === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end === -1) {
        errors.push(`${pos()} unclosed /* comment`);
        break;
      }
      const skipped = css.slice(i, end);
      line += (skipped.match(/\n/g) || []).length;
      i = end + 2;
      col = 0;
      continue;
    }
    // String: skip to matching quote (handles \" escapes)
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c) {
        if (css[j] === "\\") j += 1;
        j += 1;
      }
      if (j >= css.length) {
        errors.push(`${pos()} unclosed string`);
        break;
      }
      const skipped = css.slice(i, j);
      line += (skipped.match(/\n/g) || []).length;
      i = j + 1;
      col = 0;
      continue;
    }
    if (OPENERS.has(c)) {
      stack.push({ ch: c, line, col });
    } else if (CLOSERS.has(c)) {
      const top = stack.pop();
      if (!top) {
        errors.push(`${pos()} unexpected '${c}' — no open block (this fails \`next build\`)`);
        // keep scanning to report every stray closer
      } else if (PAIRS[top.ch] !== c) {
        errors.push(
          `${pos()} mismatched '${c}' — closes '${top.ch}' opened at ${name}:${top.line}:${top.col}`
        );
      }
    }
    i += 1;
  }

  for (const unclosed of stack) {
    errors.push(`${name}:${unclosed.line}:${unclosed.col} unclosed '${unclosed.ch}'`);
  }
  return errors;
}

const args = process.argv.slice(2);
let targets;
if (args.includes("--staged")) {
  const files = stagedCssFiles();
  if (files.length === 0) {
    console.log("verify-css: no staged stylesheets, nothing to check.");
    process.exit(0);
  }
  targets = files.map((f) => ({ name: `${f} (staged)`, css: stagedBlob(f) }));
} else if (args.length > 0) {
  targets = args.map((f) => ({ name: f, css: readFileSync(f, "utf8") }));
} else {
  targets = trackedCssFiles().map((f) => ({ name: f, css: readFileSync(f, "utf8") }));
}

let failures = 0;
for (const t of targets) {
  for (const err of checkStructure(t.name, t.css)) {
    failures += 1;
    console.error(`CSS SYNTAX ERROR: ${err}`);
  }
}

if (failures > 0) {
  console.error(`verify-css: ${failures} error(s) — this would fail \`next build\`.`);
  process.exit(1);
}
console.log(`verify-css: ${targets.length} stylesheet(s) structurally clean.`);
