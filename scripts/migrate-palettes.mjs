#!/usr/bin/env node
// migrate-palettes.mjs — one-shot migration: rewrites feature stylesheet
// palette variables to alias the global design tokens (--color-* etc from
// src/design-system/tokens.css). Rule bodies are NOT touched: they keep
// referencing the same --xx- local names, so visual output is identical.
//
// Run once: node scripts/migrate-palettes.mjs
// Idempotent: aliased values are skipped on re-run.
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const featDir = join(root, "src", "features");

// value → token name (from tokens.css)
const TOKEN_BY_VALUE = {
  "#000000": "--color-bg",
  "#111318": "--color-surface",
  "#18191f": "--color-surface2",
  "#18191F": "--color-surface2",
  "#1e1f26": "--color-surface3",
  "#1E1F26": "--color-surface3",
  "#ffffff": "--color-ink",
  "#FFFFFF": "--color-ink",
  "#fff": "--color-ink",
  "rgba(255,255,255,0.70)": "--color-ink2",
  "rgba(255,255,255,.70)": "--color-ink2",
  "rgba(255,255,255,.72)": "--color-ink2",
  "rgba(255, 255, 255, 0.72)": "--color-ink2",
  "rgba(255,255,255,0.48)": "--color-ink3",
  "rgba(255,255,255,.48)": "--color-ink3",
  "rgba(255, 255, 255, 0.48)": "--color-ink3",
  "rgba(255,255,255,0.10)": "--color-line",
  "rgba(255,255,255,.10)": "--color-line",
  "rgba(255,255,255,.08)": "--color-line",
  "rgba(255,255,255,0.08)": "--color-line",
  "rgba(255,255,255,0.18)": "--color-line-strong",
  "rgba(255,255,255,.12)": "--color-line-strong",
  "rgba(255,255,255,.18)": "--color-line-strong",
  "rgba(255, 255, 255, 0.12)": "--color-line-strong",
  "#E8491D": "--color-accent",
  "#e8491d": "--color-accent",
  "#C93E17": "--color-accent-cta",
  "#c93e17": "--color-accent-cta",
  "#B23511": "--color-accent-press",
  "#b23511": "--color-accent-press",
  "#E65F00": "--color-accent-hover",
  "#e65f00": "--color-accent-hover",
  "rgba(232,73,29,0.16)": "--color-accent-soft",
  "rgba(232, 73, 29, 0.16)": "--color-accent-soft",
  "rgba(255,106,0,.16)": "--color-accent-soft",
  "rgba(255,106,0,0.14)": "--color-accent-soft",
  "rgba(255, 106, 0, 0.16)": "--color-accent-soft",
  "#E5484D": "--color-error",
  "#e5484d": "--color-error",
  "#30A46C": "--color-success",
  "#34C77B": "--color-success",
  "#FE2C55": "--color-like",
  "#fe2c55": "--color-like",
  "#D7D9DE": "--color-verified",
  "#d7d9de": "--color-verified",
  "rgba(255,255,255,0.12)": "--color-glass-fill",
  "rgba(255,255,255,0.15)": "--color-glass-border",
};

const RADIUS_TOKENS = { "12px": "--radius-rmd", "16px": "--radius-rlg", "8px": "--radius-rsm", "999px": "--radius-full", "9999px": "--radius-full" };

function norm(v) {
  return v.trim().replace(/\s+/g, "");
}

let totalAliases = 0;
const report = [];

function processCss(path) {
  const src = readFileSync(path, "utf8");
  let aliases = 0;
  // Match custom-property declarations with literal values.
  const out = src.replace(/(--[a-zA-Z0-9-]+)\s*:\s*([^;{}]+)\s*;/g, (full, prop, rawVal) => {
    const v = norm(rawVal);
    // already a token alias
    if (v.startsWith("var(--")) return full;
    if (TOKEN_BY_VALUE[v]) {
      aliases++;
      return `${prop}: var(${TOKEN_BY_VALUE[v]});`;
    }
    return full;
  });
  if (aliases > 0) {
    writeFileSync(path, out, "utf8");
    totalAliases += aliases;
    report.push(`${path.replace(root + "\\", "")}: ${aliases} vars aliased`);
  }
}

function walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p);
    else if (e.endsWith(".css")) processCss(p);
  }
}
walk(featDir);
console.log(report.join("\n"));
console.log(`migrate-palettes: ${totalAliases} variables now alias design tokens`);
