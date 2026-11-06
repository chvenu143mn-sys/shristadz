import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const outDir = "docs/design/references/feed/empty-states";
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const TABS = ["for-you", "following"];
const results = [];
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
try {
  for (const vp of VIEWPORTS) {
    for (const tab of TABS) {
      const context = await browser.newContext({ viewport: vp });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
      await page.goto("http://localhost:3000/feed", { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(2000);
      await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
        if (b) b.click();
      });
      await page.waitForTimeout(2500);
      if (tab === "following") {
        await page.evaluate(() => {
          const b = [...document.querySelectorAll("button")].find((x) => /^Following$/i.test((x.textContent || "").trim()));
          if (b) b.click();
        });
        await page.waitForTimeout(1500);
      }
      const file = path.join(outDir, `feed-empty-${tab}-${vp.width}x${vp.height}.png`);
      await page.screenshot({ path: file, fullPage: false });
      const dims = pngSize(file);
      results.push({
        file,
        tab,
        requested: `${vp.width}x${vp.height}`,
        actual: `${dims.width}x${dims.height}`,
        match: dims.width === vp.width && dims.height === vp.height,
        pageErrors: errors,
      });
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.match || r.pageErrors.length);
process.exit(failed.length ? 1 : 0);
