#!/usr/bin/env node
// verify-illustrations.mjs — illustration gate.
//
// Source of truth (AGENTS.md, Design):
//   "Empty/loading/error states use monochrome Lucide icons + title + body
//    — no custom illustrations"
//
// Nothing in tsc/eslint/next build enforces that rule, so an illustration
// can be dropped into the tree and ship silently. This gate makes the rule
// mechanical: illustrations are a build error, not a review comment.
//
// What counts as an illustration (and therefore fails):
//   1. Any tracked file whose NAME says it is one (undraw/storyset/doodle/…)
//      under src/, apps/admin/src/ or public/.
//   2. Raster art committed under src/ — real imagery is remote (Bunny CDN)
//      or lives in public/; it never belongs in the source tree.
//   3. Any .svg under src/ that is not a Next.js metadata icon.
//   4. An illustration/Lottie runtime dependency in either package.json.
//   5. A stylesheet background-image pointing at a local art file
//      (gradients, data: URIs and remote URLs are all fine).
//
// Deliberately NOT flagged: Lucide icons, emoji in copy, the brand marks in
// public/brand/, favicons/PWA icons, public/splash/ launch screens, and real
// content imagery (video posters, thumbnails, avatars, product photos).
//
// Usage:
//   node scripts/verify-illustrations.mjs            # all tracked files
//   node scripts/verify-illustrations.mjs --staged   # staged only (pre-commit)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const SRC_ROOTS = ["src/", "apps/admin/src/"];
const ASSET_ROOTS = ["public/", "apps/admin/public/"];
const PKG_FILES = ["package.json", "apps/admin/package.json"];

// 1 — illustration vendor/term names
const ILLUSTRATION_NAME =
  /(illustration|illustrations|undraw|storyset|drawkit|blush|humaaans|opendoodles|doodle|lottie|mascot|sticker)/i;

// 2 — bitmap art has no business in the source tree
const RASTER = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?)$/i;

// 3 — the only SVGs allowed under src/ are Next.js metadata icons
const ALLOWED_SRC_SVG = /(^|\/)(icon|apple-icon|opengraph-image|twitter-image)\.svg$/i;

// 4 — runtime deps that ship illustrations
const BANNED_DEP =
  /(lottie|undraw|storyset|drawkit|blush|humaaans|illustration|opendoodles|doodle)/i;

// 5 — local art referenced from CSS
const ART_EXT = /\.(svg|png|jpe?g|webp|gif|avif)$/i;

function trackedFiles() {
  const out = execFileSync("git", ["ls-files"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split("\n").map((s) => s.trim()).filter(Boolean);
}

function stagedFiles() {
  const out = execFileSync(
    "git",
    ["diff", "--cached", "--name-only", "--diff-filter=ACMR"],
    { encoding: "utf8" }
  );
  return out.split("\n").map((s) => s.trim()).filter(Boolean);
}

function readBlob(path, staged) {
  if (staged) {
    return execFileSync("git", ["show", `:${path}`], {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
  }
  return readFileSync(path, "utf8");
}

const inRoots = (path, roots) => roots.some((r) => path.startsWith(r));
const basename = (path) => path.split("/").pop();

// Background-image declarations that resolve to a local art file.
// The declaration may follow a selector, so anchor on the `{`/`;` that opens
// it rather than on the start of the chunk — otherwise `.x { background-image:
// url(art.svg) }` slips through.
function localArtInCss(name, css) {
  const errors = [];
  const declRe = /(?:^|[;{])\s*background(?:-image)?\s*:\s*([^;}]*)/gi;
  for (const [, value] of css.matchAll(declRe)) {
    for (const [, target] of value.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
      const t = target.trim();
      if (/^(https?:)?\/\//i.test(t) || t.startsWith("data:") || t.startsWith("#")) {
        continue;
      }
      if (ART_EXT.test(t)) {
        errors.push(
          `${name}: background-image references local art "${t}" — use a gradient, ` +
            `a remote URL, or a Lucide icon instead`
        );
      }
    }
  }
  return errors;
}

const args = process.argv.slice(2);
const staged = args.includes("--staged");

const all = staged ? stagedFiles() : trackedFiles();
const relevant = all.filter(
  (f) => inRoots(f, SRC_ROOTS) || inRoots(f, ASSET_ROOTS) || PKG_FILES.includes(f)
);

const errors = [];

// Rule 1 — illustration-named files
for (const f of relevant) {
  if (inRoots(f, SRC_ROOTS) || inRoots(f, ASSET_ROOTS)) {
    if (ILLUSTRATION_NAME.test(basename(f))) {
      errors.push(
        `${f}: filename marks this as an illustration — the design system requires ` +
          `monochrome Lucide icons for empty/loading/error states`
      );
    }
  }
}

// Rules 2 & 3 — art committed inside the source tree
for (const f of relevant) {
  if (!inRoots(f, SRC_ROOTS)) continue;
  if (RASTER.test(f)) {
    errors.push(
      `${f}: raster art under src/ — real imagery belongs on the CDN (Bunny) or in public/`
    );
  } else if (/\.svg$/i.test(f) && !ALLOWED_SRC_SVG.test(f)) {
    errors.push(
      `${f}: SVG under src/ — only Next.js metadata icons ` +
        `(icon/apple-icon/opengraph-image/twitter-image.svg) are allowed`
    );
  }
}

// Rule 4 — illustration dependencies
for (const pkg of relevant.filter((f) => PKG_FILES.includes(f))) {
  let json;
  try {
    json = JSON.parse(readBlob(pkg, staged));
  } catch {
    errors.push(`${pkg}: could not parse as JSON`);
    continue;
  }
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    for (const dep of Object.keys(json[field] ?? {})) {
      if (BANNED_DEP.test(dep)) {
        errors.push(`${pkg}: "${dep}" in ${field} ships illustrations/Lottie — not allowed`);
      }
    }
  }
}

// Rule 5 — CSS background-image local art
for (const f of relevant) {
  if (!/\.css$/i.test(f)) continue;
  errors.push(...localArtInCss(f, readBlob(f, staged)));
}

if (errors.length > 0) {
  for (const e of errors) console.error(`ILLUSTRATION: ${e}`);
  console.error(
    `\nverify-illustrations: ${errors.length} violation(s). See the Design section of AGENTS.md.`
  );
  process.exit(1);
}

const scope = staged ? "staged" : "tracked";
console.log(
  `verify-illustrations: ${relevant.length} ${scope} file(s) clean — app is illustration-free.`
);
