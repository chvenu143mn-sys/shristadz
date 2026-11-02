import { chromium } from "playwright";
import path from "node:path";

const ARTIFACT_DIR = "C:/Users/venug/.gemini/antigravity/brain/502696fb-64f1-4001-9aa9-9dd1b921bcae";

async function main() {
  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: true });

  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 820 },
    deviceScaleFactor: 2,
  });
  const page = await desktopContext.newPage();

  console.log("Navigating to Master Brand Mark on Desktop...");
  await page.goto("http://localhost:3000/temp-splash?view=desktop&variant=master&duration=2400", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".gn-master-wordmark-text", { state: "visible", timeout: 15000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "splash_ultra_2_master_desktop.png") });
  console.log("Verified and saved splash_ultra_2_master_desktop.png");

  // Mobile
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  });
  const mobilePage = await mobileContext.newPage();
  console.log("Navigating to Master Brand Mark on Mobile...");
  await mobilePage.goto("http://localhost:3000/temp-splash?view=mobile&variant=master&duration=2400", { waitUntil: "domcontentloaded" });
  await mobilePage.waitForSelector(".gn-master-wordmark-text", { state: "visible", timeout: 15000 });
  await mobilePage.waitForTimeout(600);
  await mobilePage.screenshot({ path: path.join(ARTIFACT_DIR, "splash_ultra_1_master_mobile.png") });
  console.log("Verified and saved splash_ultra_1_master_mobile.png");

  await browser.close();
}

main().catch(err => {
  console.error("Failed:", err);
  process.exit(1);
});
