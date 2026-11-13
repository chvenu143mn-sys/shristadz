#!/usr/bin/env node
import { chromium } from "playwright";

const urlArg =
  process.argv.find((a) => a.startsWith("--url="))?.slice("--url=".length) ??
  "https://www.getnayi.com/";

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();

const errors = [];
page.on("pageerror", (err) => {
  errors.push({
    message: err.message,
    stack: (err.stack ?? "").slice(0, 2000),
  });
});

await page.goto(urlArg, { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(4000);

console.log(JSON.stringify({ url: page.url(), errors }, null, 2));
await browser.close();
