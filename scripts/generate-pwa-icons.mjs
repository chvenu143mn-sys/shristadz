import sharp from "sharp";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Refuses to run without --allow-master-rewrite (same fail-closed guard as
// scripts/render-brand.mjs): the committed rasters in public/ are shipped
// assets and must not be silently regenerated (DESIGN-003).
if (!process.argv.includes("--allow-master-rewrite")) {
  console.error(
    "generate-pwa-icons.mjs writes shipped rasters in public/ (favicons, " +
    "apple-touch-icon, PWA icons, PWABuilder screenshots). They are correct " +
    "as committed; regenerate only as part of a deliberate re-authoring, " +
    "with --allow-master-rewrite."
  );
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "../public");

function svgIcon(size, { maskable = false } = {}) {
  const bgRadius = maskable ? 0 : Math.round(size * 0.1875);
  const fontSize = maskable ? Math.round(size * 0.42) : Math.round(size * 0.54);
  const dotR = Math.round(size * 0.062);
  const dotX = size * 0.76;
  const dotY = size * 0.76;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" rx="${bgRadius}" fill="#000000"/>
  <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-weight="800" font-size="${fontSize}" fill="#FFFFFF" letter-spacing="-0.04em">G</text>
  <circle cx="${dotX}" cy="${dotY}" r="${dotR}" fill="#E8491D"/>
</svg>`;
}

async function generate() {
  const targets = [
    { file: "icon-192.png", size: 192, maskable: false },
    { file: "icon-512.png", size: 512, maskable: false },
    { file: "icon-192-maskable.png", size: 192, maskable: true },
    { file: "icon-512-maskable.png", size: 512, maskable: true },
    { file: "apple-touch-icon.png", size: 180, maskable: false },
    { file: "favicon-32x32.png", size: 32, maskable: false },
  ];

  for (const t of targets) {
    const svg = svgIcon(t.size, { maskable: t.maskable });
    const out = path.join(outDir, t.file);
    await sharp(Buffer.from(svg)).png().toFile(out);
    console.log(`✓ ${t.file} (${t.size}x${t.size}${t.maskable ? " maskable" : ""})`);
  }

  // favicon.ico generation via sharp -> keep existing ico but also ensure 32 png exists
  // Generate screenshots placeholders for PWABuilder (light + dark feel)
  // We use simple OLED black screenshots as placeholder - PWABuilder needs at least one screenshot
  // Generate 1280x720 and 750x1334 minimal branded screenshots if not exist
  const screenshotDir = path.join(outDir, "screenshots");
  if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });

  const makeScreenshot = async (w, h, file) => {
    const out = path.join(screenshotDir, file);
    if (fs.existsSync(out)) {
      console.log(`= ${file} exists, skip`);
      return;
    }
    const svg = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${w}" height="${h}" fill="#000000"/>
      <g transform="translate(${w/2}, ${h/2 - 40})" text-anchor="middle">
        <text x="0" y="-20" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif" font-weight="700" font-size="${w > 1000 ? 64 : 42}" fill="#FFFFFF" letter-spacing="-0.03em">Getnayi</text>
        <text x="0" y="${w > 1000 ? 40 : 30}" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif" font-weight="400" font-size="${w > 1000 ? 22 : 16}" fill="rgba(255,255,255,0.70)">Discover. Learn. Shop Confidently.</text>
      </g>
      <rect x="${w/2 - 120}" y="${h/2 + 60}" width="240" height="48" rx="12" fill="#C93E17"/>
      <text x="${w/2}" y="${h/2 + 90}" text-anchor="middle" font-family="-apple-system, sans-serif" font-weight="600" font-size="15" fill="#FFFFFF">Explore Feed</text>
      <text x="${w/2}" y="${h - 40}" text-anchor="middle" font-family="-apple-system, sans-serif" font-weight="400" font-size="12" fill="rgba(255,255,255,0.32)">getnayi.com • Short-form video product discovery</text>
    </svg>`;
    await sharp(Buffer.from(svg)).png().toFile(out);
    console.log(`✓ screenshots/${file} (${w}x${h})`);
  };

  await makeScreenshot(1280, 720, "screenshot-wide-1280x720.png");
  await makeScreenshot(750, 1334, "screenshot-narrow-750x1334.png");
}

generate().catch((e) => {
  console.error(e);
  process.exit(1);
});
