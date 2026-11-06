import { chromium } from "playwright";
import fs from "node:fs";
const OUT = "outputs/preview-shots";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();

async function dismiss(page) {
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
    if (b) b.click();
  });
  await page.waitForTimeout(700);
}

for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const ctx = await browser.newContext({ viewport: vp });

  // Welcome toast after Sign in
  let page = await ctx.newPage();
  await page.goto("http://localhost:3000/preview/auth", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1600);
  await dismiss(page);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Sign in");
    if (b) b.click();
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/auth-welcome-toast-${vp.width}x${vp.height}.png` });
  await page.close();

  // Confirm dialog on settings
  page = await ctx.newPage();
  await page.goto("http://localhost:3000/preview/settings", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1600);
  await dismiss(page);
  await page.getByText("Delete account").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/settings-confirm-${vp.width}x${vp.height}.png` });
  await page.close();
  await ctx.close();
}
await browser.close();
console.log("evidence shots captured");
