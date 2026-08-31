// Getnayi brand asset pipeline.
// One master mark (pure SVG geometry) -> every raster export rendered by
// headless Chrome at EXACT pixel size via `chrome --headless --screenshot`.
// No npm packages required. Nothing is ever upscaled.
//
// Usage: node scripts/render-brand.mjs

import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUB = join(root, "public");

const INK = "#FFFFFF";
const ACCENT = "#FF6A00";
const BG = "#000000";

// ---------------------------------------------------------------------------
// Master mark — geometric "g" + orange dot, pure path data, 512 viewBox.
// ---------------------------------------------------------------------------
const GLYPH_PATH = "M366.2 96.6c47.8 0 87.6 39.8 87.6 87.7 0 46-38.6 87.6-87.6 87.6-47.9 0-87.7-40.4-87.7-87.6 0-47.9 39.9-87.7 87.7-87.7zM366.2 52.4c-75.7 0-132 56.3-132 132 0 77.1 55.8 131.9 132 131.9 42.6 0 73.6-16.8 89.7-43.6v30.8c0 71.1-53.3 102.8-105.4 102.8-44.8 0-77.6-20.2-89.2-45.9l-39.3 21.2c20.2 50.6 73.1 73.6 128.5 73.6 81.1 0 149.6-51.6 149.6-148.6V82.6h-44.3v22.3c-20.3-30.3-53.3-52.4-89.6-52.4z";

function markGroup({ ink = INK, dot = ACCENT } = {}) {
  return `<path fill="${ink}" d="${GLYPH_PATH}"/><circle cx="487" cy="399" r="25" fill="${dot}"/>`;
}

function markSvg({ bg = null, pad = 0, ink = INK, dot = ACCENT } = {}) {
  const s = 1 - pad * 2;
  const off = 512 * pad;
  const optX = -14 * s;
  const optY = -8 * s;
  const tx = off + optX;
  const ty = off + optY;
  const bgRect = bg ? `<rect width="512" height="512" rx="110" fill="${bg}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${bgRect}<g transform="translate(${tx} ${ty}) scale(${s})">${markGroup({ ink, dot })}</g></svg>`;
}

const WORDMARK = "Getnayi";
const FONT_STACK = "Segoe UI, system-ui, -apple-system, sans-serif";

const wordmarkSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 128"><text x="0" y="96" font-family="${FONT_STACK}" font-weight="700" font-size="88" letter-spacing="-2" fill="${INK}">${WORDMARK}</text></svg>`;

const logoSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 160"><g transform="translate(10 10) scale(0.2734)">${markGroup()}</g><text x="185" y="120" font-family="${FONT_STACK}" font-weight="700" font-size="96" letter-spacing="-2" fill="${INK}">${WORDMARK}</text></svg>`;

const notificationSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="#FFFFFF" d="${GLYPH_PATH}"/></svg>`;

const splashSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BG}"/><g transform="translate(66 66) scale(0.7422)">${markGroup()}</g></svg>`;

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
const workDir = join(tmpdir(), "getnayi-brand-render");
rmSync(workDir, { recursive: true, force: true });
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
// brand marks — optically corrected but keep transparent for dark UI usage
writeFileSync(join(PUB, "brand", "getnayi-mark.svg"), markSvg({ pad: 0.02 }), "utf8");
writeFileSync(join(PUB, "brand", "getnayi-mark-dark.svg"), markSvg({ bg: BG, pad: 0.09 }), "utf8");
// favicon — adaptive light/dark squircle for tab visibility on both white and dark browser chrome
const faviconAdaptiveSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><style>.ink{fill:#FFFFFF} .bg{fill:#000000} @media (prefers-color-scheme: light){ .ink{fill:#FFFFFF} .bg{fill:#000000} }</style><rect class="bg" width="512" height="512" rx="110"/><g transform="translate(52 58) scale(0.7422)"><path class="ink" d="${GLYPH_PATH}"/><circle cx="487" cy="399" r="25" fill="${ACCENT}"/></g></svg>`;
writeFileSync(join(PUB, "favicon.svg"), faviconAdaptiveSvg, "utf8");
console.log("vector masters written\n");

// PWA standard icons — transparent background, tight mark
for (const s of [72, 96, 128, 144, 152, 192, 384, 512]) {
  render(markSvg({ pad: 0.06, ink: INK }), join(PUB, "icons", `icon-${s}.png`), s, s, { transparent: true });
}

// Maskable icons — full-bleed black, mark inside the 80% safe zone
for (const s of [192, 512]) {
  render(markSvg({ bg: BG, pad: 0.28 }), join(PUB, "icons", `icon-${s}-maskable.png`), s, s);
}

// Apple touch icon (opaque)
render(markSvg({ bg: BG, pad: 0.18 }), join(PUB, "apple-touch-icon.png"), 180, 180);

// Favicons — opaque squircle on black for visibility against light browser tabs (16px legibility needs solid bg)
for (const s of [16, 32, 48]) {
  render(markSvg({ bg: BG, pad: 0.12 }), join(PUB, `favicon-${s}x${s}.png`), s, s);
}

// Notification glyph (white on transparent, system tints it)
render(notificationSvg(), join(PUB, "icons", "notification-monochrome.png"), 192, 192, { transparent: true });

// iOS splash screens — mark centred on black
const SPLASH_SCREENS = [
  [1320, 2868], [1290, 2796], [1284, 2778], [1170, 2532], [1179, 2556],
  [1125, 2436], [1242, 2688], [828, 1792], [750, 1334], [2048, 2732],
];
for (const [w, h] of SPLASH_SCREENS) {
  const markH = Math.round(h * 0.16);
  const x = Math.round((w - markH) / 2);
  const y = Math.round((h - markH) / 2) - Math.round(h * 0.05);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${BG}"/><g transform="translate(${x} ${y}) scale(${markH / 512})">${markGroup()}</g></svg>`;
  render(svg, join(PUB, "splash", `${w}x${h}.png`), w, h);
}

// OG / social share card 1200x630
{
  const w = 1200, h = 630, mw = 330;
  const mx = 96, my = (h - mw) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${BG}"/>
    <g transform="translate(${mx} ${my}) scale(${mw / 512})">${markGroup()}</g>
    <text x="500" y="305" font-family="${FONT_STACK}" font-weight="700" font-size="104" letter-spacing="-2" fill="${INK}">${WORDMARK}</text>
    <text x="504" y="380" font-family="${FONT_STACK}" font-size="42" fill="rgba(255,255,255,0.55)">Short-form video product discovery</text>
  </svg>`;
  render(svg, join(PUB, "social", "og-image.png"), w, h);
}

console.log("\nAll brand assets rendered.");
