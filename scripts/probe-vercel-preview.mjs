import { chromium } from "playwright";
const URL = "https://shristadz-h9giils8y-getnayiofficial-9747s-projects.vercel.app";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE " + m.text().slice(0, 300)); });
page.on("pageerror", (e) => errors.push("PAGEERR " + String(e).slice(0, 300)));
for (const path of ["/", "/preview/search", "/preview/creator-hub", "/preview/admin-creators"]) {
  try {
    await page.goto(URL + path, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2500);
    const text = await page.evaluate(() => document.body.innerText.slice(0, 200));
    errors.push(`ROUTE ${path} | text: ${JSON.stringify(text.slice(0, 120))}`);
  } catch (e) {
    errors.push(`ROUTE ${path} FAIL ${String(e).slice(0, 200)}`);
  }
}
console.log(JSON.stringify(errors, null, 1));
await browser.close();
