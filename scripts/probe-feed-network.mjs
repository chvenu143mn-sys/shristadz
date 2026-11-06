// Feed network instrumentation: logs /api/feed status, body, console errors.
import { chromium } from "playwright";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const findings = { feed: null, consoleErrors: [], pageErrors: [] };
page.on("response", async (res) => {
  if (res.url().includes("/api/feed")) {
    let body = null;
    try { body = (await res.text()).slice(0, 600); } catch {}
    findings.feed = { status: res.status(), url: res.url(), body };
  }
});
page.on("console", (msg) => { if (msg.type() === "error") findings.consoleErrors.push(String(msg.text()).slice(0, 200)); });
page.on("pageerror", (e) => findings.pageErrors.push(String(e).slice(0, 200)));
await page.goto("http://localhost:3000/feed", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
  if (b) b.click();
});
await page.waitForTimeout(4000);
findings.pageText = (await page.evaluate(() => document.body.innerText.slice(0, 400)));
console.log(JSON.stringify(findings, null, 2));
await browser.close();
