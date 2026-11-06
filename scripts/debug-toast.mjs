import { chromium } from "playwright";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();

async function dismiss(page) {
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
    if (b) b.click();
  });
  await page.waitForTimeout(600);
}

await page.goto("http://localhost:3000/preview/auth", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1600);
await dismiss(page);
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Sign in");
  if (b) b.click();
});
await page.waitForTimeout(400);
const r1 = await page.evaluate(() => ({
  hasBack: document.body.innerText.includes("Welcome back, Priya"),
  statuses: [...document.querySelectorAll('[role="status"]')].map((e) => e.textContent.trim()),
}));
console.log(JSON.stringify(r1));
await browser.close();
