import { chromium } from "playwright";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => consoleErrors.push("PAGEERR " + String(e).slice(0, 200)));

await page.goto("http://localhost:3000/preview/auth", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
  if (b) b.click();
});
await page.waitForTimeout(700);
const before = await page.evaluate(() => ({
  btns: [...document.querySelectorAll("button")].map((b) => b.textContent.trim()).filter((t) => t === "Sign in" || t === "Create account"),
}));
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Sign in");
  if (b) b.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
await page.waitForTimeout(500);
const after = await page.evaluate(() => ({
  hasBack: document.body.innerText.includes("Welcome back, Priya"),
  statuses: [...document.querySelectorAll('[role="status"]')].map((e) => e.textContent.trim()).filter(Boolean),
}));
console.log(JSON.stringify({ before, after, consoleErrors }));
await browser.close();
