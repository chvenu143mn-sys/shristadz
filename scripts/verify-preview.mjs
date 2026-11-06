// Structural verification + capture for all /preview pages.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const PAGES = [
  { slug: "search", anchors: ["Search products, categories, creators", "Beauty"] },
  { slug: "creator-hub", anchors: ["You are approved. One more step.", "Open workspace"] },
  { slug: "brand-manage", anchors: ["Vastra", "Manage deal"] },
  { slug: "admin-creators", anchors: ["converted brand", "Priya Creates"] },
  { slug: "trending", anchors: ["Loved this week", "Rising creators"] },
  { slug: "video", anchors: ["Saree styling tips", "Products in this video"] },
  { slug: "product", anchors: ["Vastra silk saree", "Buy on Vastra"] },
  { slug: "profile", anchors: ["@priya.creates", "Videos"] },
  { slug: "brand", anchors: ["Vastra", "Business deals"] },
  { slug: "settings", anchors: ["Account", "Creator & billing"] },
  { slug: "auth", anchors: ["Sign in", "Create account"] },
  { slug: "upload", anchors: ["Link products", "Publish"] },
  { slug: "notifications", anchors: ["liked your review", "New follower"] },
  { slug: "saved", anchors: ["Beauty finds", "42 items"] },
  { slug: "pricing", anchors: ["Start free", "Choose Silver"] },
  { slug: "legal", anchors: ["Trust & disclosures", "For creators"] },
];

const OUT = "outputs/preview-shots";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const results = [];
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
try {
  for (const pageDef of PAGES) {
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport: vp });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
      const url = `http://localhost:3000/preview/${pageDef.slug}`;
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(1400);
      await page.evaluate(() => {
        const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
        if (b) b.click();
      });
      await page.waitForTimeout(1200);
      const missing = await page.evaluate((anchors) => {
        const text = document.body.innerText.toLowerCase();
        const placeholders = [...document.querySelectorAll("input,textarea")].map((i) => (i.getAttribute("placeholder") || "").toLowerCase()).filter(Boolean);
        return anchors.filter((a) => {
          const q = a.toLowerCase();
          return !text.includes(q) && !placeholders.some((p) => p.includes(q));
        });
      }, pageDef.anchors);
      const file = path.join(OUT, `${pageDef.slug}-${vp.width}x${vp.height}.png`);
      await page.screenshot({ path: file, fullPage: false });
      const dims = pngSize(file);
      results.push({
        page: pageDef.slug,
        viewport: `${vp.width}x${vp.height}`,
        shot: file,
        dimsMatch: dims.width === vp.width && dims.height === vp.height,
        missingAnchors: missing,
        pageErrors: errors,
      });
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.dimsMatch || r.missingAnchors.length || r.pageErrors.length);
console.log(`SUMMARY ${results.length - failed.length}/${results.length} structural PASS`);
process.exit(failed.length ? 1 : 0);
