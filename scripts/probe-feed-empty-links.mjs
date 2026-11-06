import { chromium } from "playwright";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto("http://localhost:3000/feed", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
  if (b) b.click();
});
await page.waitForTimeout(2500);
async function links() {
  return page.evaluate(() => [...document.querySelectorAll("a.fn-state-btn")].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute("href") })));
}
const forYou = await links();
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => /^Following$/i.test((x.textContent || "").trim()));
  if (b) b.click();
});
await page.waitForTimeout(1500);
const following = await links();
console.log(JSON.stringify({ forYou, following }, null, 2));
await browser.close();
