import { chromium } from "playwright";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();

async function dismissConsent(page) {
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /Only necessary/i.test(x.textContent || ""));
    if (b) b.click();
  });
  await page.waitForTimeout(600);
}

// Auth: sign-in triggers welcome toast
await page.goto("http://localhost:3000/preview/auth", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
await dismissConsent(page);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForTimeout(400);
const authToast = await page.evaluate(() => document.body.innerText.includes("Welcome back, Priya"));

// Settings: delete account opens confirm dialog
await page.goto("http://localhost:3000/preview/settings", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
await dismissConsent(page);
await page.getByText("Delete account").click();
await page.waitForTimeout(400);
const confirmOpen = await page.evaluate(() => !!document.querySelector('[role="alertdialog"]'));

// Saved: remove opens confirm then confirm fires toast
await page.goto("http://localhost:3000/preview/saved", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
await dismissConsent(page);
await page.getByRole("button", { name: "Remove" }).first().click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Remove" }).last().click();
await page.waitForTimeout(400);
const savedToast = await page.evaluate(() => document.body.innerText.includes("Removed from saved"));

console.log(JSON.stringify({ authToast, confirmOpen, savedToast }));
await browser.close();
