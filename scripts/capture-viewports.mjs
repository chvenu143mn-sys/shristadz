// Independent Playwright screenshot script (fixes fixed-viewport limitation).
// Usage: node scripts/capture-viewports.mjs <url> <outDir> <label>
// Captures at 390x844, 430x932, 768x1024, 1440x900 and validates PNG dimensions.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const [url, outDir, label, consent] = process.argv.slice(2);
if (!url || !outDir || !label) {
  console.error("usage: node scripts/capture-viewports.mjs <url> <outDir> <label> [consent]");
  process.exit(2);
}

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const results = [];

try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2500);
    if (consent === "consent") {
      const clicked = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
        if (b) { b.click(); return true; }
        return false;
      });
      await page.waitForTimeout(3000);
      results.push({ consentClicked: clicked });
    }
    const file = path.join(outDir, `${label}-${vp.width}x${vp.height}.png`);
    await page.screenshot({ path: file, fullPage: false });
    const dims = pngSize(file);
    results.push({
      file,
      requested: `${vp.width}x${vp.height}`,
      actual: `${dims.width}x${dims.height}`,
      match: dims.width === vp.width && dims.height === vp.height,
      pageErrors: errors,
    });
    await context.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.match || r.pageErrors.length);
process.exit(failed.length ? 1 : 0);
