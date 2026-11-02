// Getnayi brand asset pipeline — RETIRED (see guard below).
// One master mark (pure SVG geometry) -> every raster export rendered by
// headless Chrome at EXACT pixel size via `chrome --headless --screenshot`.
// No npm packages required. Nothing is ever upscaled.
//
// Usage: node scripts/render-brand.mjs
//
// RETIRED 2026-10-13 (DESIGN-003): this generator's GLYPH_PATH geometry
// (single-path "g" from 8c7f228) no longer matches the shipped masters in
// public/brand/ (three-path mark + outlined vector wordmark glyphs from
// 6b1c8d2), and its splash/OG compositions (orb fields + system-font text)
// no longer match the shipped *-master.svg compositions. Running it would
// overwrite the correct masters and rasters with stale-geometry output.
// It now refuses to run unless passed --allow-master-rewrite, which exists
// only for a future full re-authoring of this script — never for routine use.
// Rasters in public/icons/, public/splash/, favicons and the OG card are
// shipped assets; they are already correct and must not be regenerated.

import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

if (!process.argv.includes("--allow-master-rewrite")) {
  console.error(
    "render-brand.mjs is retired: its glyph geometry and splash/OG compositions " +
    "no longer match the shipped masters in public/brand/. Running it would " +
    "overwrite correct assets with stale output (DESIGN-003). Rasters are shipped " +
    "as-is; do not regenerate."
  );
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUB = join(root, "public");

const INK = "#FFFFFF";
// Legacy #FF6A00 is BANNED (DESIGN.md §4 — 2.87:1, AA fail). Brand rasters
// used to ship in it while the product UI is vermillion; they are one brand.
const ACCENT = "#E8491D";
// accent.press — replaces the untokenised #7A4B2A third orb.
const ACCENT_DEEP = "#B23511";
const BG = "#000000";

// ---------------------------------------------------------------------------
// Master mark — geometric "g" + orange dot, pure path data, 512 viewBox.
// ---------------------------------------------------------------------------
const GLYPH_PATH = "M366.2 96.6c47.8 0 87.6 39.8 87.6 87.7 0 46-38.6 87.6-87.6 87.6-47.9 0-87.7-40.4-87.7-87.6 0-47.9 39.9-87.7 87.7-87.7zM366.2 52.4c-75.7 0-132 56.3-132 132 0 77.1 55.8 131.9 132 131.9 42.6 0 73.6-16.8 89.7-43.6v30.8c0 71.1-53.3 102.8-105.4 102.8-44.8 0-77.6-20.2-89.2-45.9l-39.3 21.2c20.2 50.6 73.1 73.6 128.5 73.6 81.1 0 149.6-51.6 149.6-148.6V82.6h-44.3v22.3c-20.3-30.3-53.3-52.4-89.6-52.4z";

// Glyph ink bounding box (path + dot): x [234..516], y [52..455].
// Optical center = (375, 253.5) in glyph units. To center it in the 512
// canvas the group must translate by (256-375, 256-253.5) *before* scale.
const GLYPH_CENTER_X = 375;
const GLYPH_CENTER_Y = 253.5;

function markGroup({ ink = INK, dot = ACCENT } = {}) {
  return `<path fill="${ink}" d="${GLYPH_PATH}"/><circle cx="487" cy="399" r="25" fill="${dot}"/>`;
}

function markSvg({ bg = null, pad = 0, ink = INK, dot = ACCENT, rx = 110 } = {}) {
  const s = 1 - pad * 2;
  const off = 512 * pad;
  // center the glyph ink, then apply the pad offset
  const tx = off + (256 - GLYPH_CENTER_X) * s;
  const ty = off + (256 - GLYPH_CENTER_Y) * s;
  // bg === null  -> transparent tile (glyph only)
  // bg given     -> full-bleed square fill unless rx > 0 (squircle)
  const bgRect = bg
    ? (rx > 0
        ? `<rect width="512" height="512" rx="${rx}" fill="${bg}"/>`
        : `<rect width="512" height="512" fill="${bg}"/>`)
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${bgRect}<g transform="translate(${tx} ${ty}) scale(${s})">${markGroup({ ink, dot })}</g></svg>`;
}

const WORDMARK = "Getnayi";
const FONT_STACK = "Segoe UI, system-ui, -apple-system, sans-serif";

const wordmarkSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 128"><text x="0" y="96" font-family="${FONT_STACK}" font-weight="700" font-size="88" letter-spacing="-2" fill="${INK}">${WORDMARK}</text></svg>`;

// Logo = mark + wordmark laid out as one composition, then centered in the
// viewBox. Mark column is 160 wide, gap 32, wordmark ~420 wide at 96px.
// Total ~612 in an 880 canvas -> left offset 134 centers the pair.
const logoSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 160"><g transform="translate(134 10)"><g transform="translate(0 0) scale(0.2734)"><path fill="${INK}" d="${GLYPH_PATH}"/><circle cx="487" cy="399" r="25" fill="${ACCENT}"/></g><text x="185" y="120" font-family="${FONT_STACK}" font-weight="700" font-size="96" letter-spacing="-2" fill="${INK}">${WORDMARK}</text></g></svg>`;

const notificationSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="#FFFFFF" d="${GLYPH_PATH}"/></svg>`;

// Splash composition — Zomato-style: centered mark + wordmark + tagline over a
// dark canvas with a soft product-color ambient field. Product colours are the
// locked vermillion ramp; nothing off-palette.
const PRODUCT_ORBS = [
  { cx: 90, cy: 120, r: 120, fill: ACCENT, opacity: 0.28 },
  { cx: 430, cy: 90, r: 90, fill: "#FE2C55", opacity: 0.16 },
  { cx: 60, cy: 420, r: 100, fill: ACCENT_DEEP, opacity: 0.22 },
  { cx: 460, cy: 430, r: 110, fill: ACCENT, opacity: 0.14 },
  { cx: 256, cy: 480, r: 70, fill: "#D7D9DE", opacity: 0.07 },
];
const splashSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <filter id="soft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="42"/></filter>
  </defs>
  <rect width="512" height="512" fill="${BG}"/>
  ${PRODUCT_ORBS.map((o) => `<circle cx="${o.cx}" cy="${o.cy}" r="${o.r}" fill="${o.fill}" opacity="${o.opacity}" filter="url(#soft)"/>`).join("")}
  <g transform="translate(${(256 - GLYPH_CENTER_X) * 0.7422 + 256 * (1 - 0.7422) / 2} ${256 - GLYPH_CENTER_Y * 0.7422 - 52}) scale(0.7422)">${markGroup()}</g>
  <text x="256" y="452" text-anchor="middle" font-family="${FONT_STACK}" font-weight="700" font-size="56" letter-spacing="-1.5" fill="${INK}">${WORDMARK}</text>
  <text x="256" y="486" text-anchor="middle" font-family="${FONT_STACK}" font-weight="500" font-size="17" letter-spacing="4.5" fill="rgba(255,255,255,0.5)">DISCOVER · LEARN · SHOP</text>
</svg>`;

// ---------------------------------------------------------------------------
// Headless Chrome rendering
// ---------------------------------------------------------------------------

function findChrome() {
  const candidates = [];
  const pw = join(process.env.LOCALAPPDATA || "", "ms-playwright");
  if (existsSync(pw)) {
    for (const dir of readdirSync(pw)) {
      candidates.push(join(pw, dir, "chrome-win64", "chrome.exe"));
    }
  }
  candidates.push(
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
  );
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("No Chromium/Chrome/Edge binary found");
  return found;
}

const chrome = findChrome();
// Fresh work dir per run; a stale lock from a killed renderer must not crash
// the pipeline (rmSync EPERM), so fall back to a timestamped dir instead.
const baseWorkDir = join(tmpdir(), "getnayi-brand-render");
let workDir = baseWorkDir;
try {
  rmSync(workDir, { recursive: true, force: true });
} catch {
  workDir = `${baseWorkDir}-${Date.now()}`;
  try { rmSync(workDir, { recursive: true, force: true }); } catch {}
}
mkdirSync(workDir, { recursive: true });

let jobId = 0;
function render(svg, outPath, w, h, { transparent = false } = {}) {
  const htmlPath = join(workDir, `job-${jobId}.html`);
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden}svg{display:block;width:${w}px;height:${h}px}</style></head><body>${svg}</body></html>`;
  writeFileSync(htmlPath, html, "utf8");
  mkdirSync(dirname(outPath), { recursive: true });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--disable-lcd-text",
    "--force-color-profile=srgb",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    `--screenshot=${outPath}`,
    `--window-size=${w},${h}`,
    "--default-background-color=00000000",
    `file:///${htmlPath.replace(/\\/g, "/")}`,
  ];
  if (!transparent) args.splice(args.indexOf("--default-background-color=00000000"), 1);
  execFileSync(chrome, args, { stdio: "pipe" });
  jobId++;
  console.log(`  ${outPath.slice(PUB.length + 1).replace(/\\/g, "/")} (${w}x${h})`);
}

// ---------------------------------------------------------------------------
// Build everything
// ---------------------------------------------------------------------------

console.log(`renderer: ${chrome}\n`);

mkdirSync(join(PUB, "brand"), { recursive: true });
writeFileSync(join(PUB, "brand", "getnayi-wordmark.svg"), wordmarkSvg(), "utf8");
writeFileSync(join(PUB, "brand", "getnayi-logo.svg"), logoSvg(), "utf8");
writeFileSync(join(PUB, "brand", "notification-icon.svg"), notificationSvg(), "utf8");
writeFileSync(join(PUB, "brand", "splash-logo.svg"), splashSvg(), "utf8");
// brand marks — optically centered; transparent for dark UI usage
writeFileSync(join(PUB, "brand", "getnayi-mark.svg"), markSvg({ pad: 0.02 }), "utf8");
writeFileSync(join(PUB, "brand", "getnayi-mark-dark.svg"), markSvg({ bg: BG, pad: 0.09 }), "utf8");
// favicon — adaptive light/dark tile for tab visibility on both white and dark browser chrome
const faviconAdaptiveSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><style>.ink{fill:#FFFFFF} .bg{fill:#000000} @media (prefers-color-scheme: light){ .ink{fill:#FFFFFF} .bg{fill:#000000} }</style><rect class="bg" width="512" height="512" rx="110"/><g transform="translate(${(256 - GLYPH_CENTER_X) * 0.7422 + 256 * 0.2578} ${(256 - GLYPH_CENTER_Y) * 0.7422 + 256 * 0.2578}) scale(0.7422)"><path class="ink" d="${GLYPH_PATH}"/><circle cx="487" cy="399" r="25" fill="${ACCENT}"/></g></svg>`;
writeFileSync(join(PUB, "favicon.svg"), faviconAdaptiveSvg, "utf8");
console.log("vector masters written\n");

// PWA standard icons — transparent background, tight mark
for (const s of [72, 96, 128, 144, 152, 192, 384, 512]) {
  render(markSvg({ pad: 0.06, ink: INK }), join(PUB, "icons", `icon-${s}.png`), s, s, { transparent: true });
}

// Maskable icons — full-bleed SQUARE black (Android applies its own circular
// mask; rounded corners would leak the page background into the safe zone)
for (const s of [192, 512]) {
  render(markSvg({ bg: BG, pad: 0.28, rx: 0 }), join(PUB, "icons", `icon-${s}-maskable.png`), s, s);
}

// Apple touch icon (opaque square — iOS applies its own corner mask)
render(markSvg({ bg: BG, pad: 0.18, rx: 0 }), join(PUB, "apple-touch-icon.png"), 180, 180);

// Favicons — SQUARE opaque black tile: Chrome/taskbar show favicons unmasked,
// so rounded corners leak the white page background and the icon "disappears"
// on white tabs. Square tile + centered glyph stays visible on any surface.
for (const s of [16, 32, 48]) {
  render(markSvg({ bg: BG, pad: 0.12, rx: 0 }), join(PUB, `favicon-${s}x${s}.png`), s, s);
}

// Notification glyph (white on transparent, system tints it)
render(notificationSvg(), join(PUB, "icons", "notification-monochrome.png"), 192, 192, { transparent: true });

// iOS splash screens — Zomato-style static composition (iOS launch images
// cannot animate): centered mark + wordmark + tagline over a black canvas with
// a soft product-color ambient field matching the in-app web splash.
const SPLASH_SCREENS = [
  [1320, 2868], [1290, 2796], [1284, 2778], [1170, 2532], [1179, 2556],
  [1125, 2436], [1242, 2688], [828, 1792], [750, 1334], [2048, 2732],
];
for (const [w, h] of SPLASH_SCREENS) {
  const u = h / 512; // scale unit relative to the 512 composition
  const markScale = 0.7422 * u;
  const markW = 512 * markScale;
  const markX = (w - markW) / 2 + (256 - GLYPH_CENTER_X) * markScale;
  const markY = h * 0.335 + (256 - GLYPH_CENTER_Y) * markScale;
  const orb = (cx, cy, r, fill, opacity) =>
    `<circle cx="${cx * u}" cy="${cy * u}" r="${r * u}" fill="${fill}" opacity="${opacity}" filter="url(#soft)"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <defs><filter id="soft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${42 * u}"/></filter></defs>
  <rect width="${w}" height="${h}" fill="${BG}"/>
  ${orb(90, 120, 120, ACCENT, 0.26)}
  ${orb(430, 90, 90, "#FE2C55", 0.15)}
  ${orb(60, 420, 100, ACCENT_DEEP, 0.2)}
  ${orb(460, 430, 110, ACCENT, 0.13)}
  <g transform="translate(${markX} ${markY}) scale(${markScale})">${markGroup()}</g>
  <text x="${w / 2}" y="${h * 0.335 + markW + h * 0.075}" text-anchor="middle" font-family="${FONT_STACK}" font-weight="700" font-size="${56 * u}" letter-spacing="${-1.5 * u}" fill="${INK}">${WORDMARK}</text>
  <text x="${w / 2}" y="${h * 0.335 + markW + h * 0.075 + 34 * u}" text-anchor="middle" font-family="${FONT_STACK}" font-weight="500" font-size="${17 * u}" letter-spacing="${4.5 * u}" fill="rgba(255,255,255,0.5)">DISCOVER · LEARN · SHOP</text>
</svg>`;
  render(svg, join(PUB, "splash", `${w}x${h}.png`), w, h);
}

// OG / social share card 1200x630 — mark + wordmark pair centered as a unit
{
  const w = 1200, h = 630, mw = 330;
  const pairW = mw + 60 + 430; // mark + gap + approximate wordmark width at 104px
  const startX = (w - pairW) / 2;
  const my = (h - mw) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${BG}"/>
    <g transform="translate(${startX} ${my}) scale(${mw / 512})">${markGroup()}</g>
    <text x="${startX + mw + 60}" y="${my + 210}" font-family="${FONT_STACK}" font-weight="700" font-size="104" letter-spacing="-2" fill="${INK}">${WORDMARK}</text>
    <text x="${startX + mw + 64}" y="${my + 285}" font-family="${FONT_STACK}" font-size="42" fill="rgba(255,255,255,0.55)">Short-form video product discovery</text>
  </svg>`;
  render(svg, join(PUB, "social", "og-image.png"), w, h);
}

console.log("\nAll brand assets rendered.");
