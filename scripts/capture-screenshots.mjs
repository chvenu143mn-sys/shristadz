import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const OUT_DIR = "C:/Users/venug/.gemini/antigravity/brain/502696fb-64f1-4001-9aa9-9dd1b921bcae";

async function main() {
  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }

  const browser = await chromium.launch({ headless: true });

  console.log("==> Capturing Desktop Screens (1280x850)...");
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 850 },
    deviceScaleFactor: 2,
  });
  await desktopContext.addInitScript(() => {
    localStorage.setItem("getnayi-consent:analytics", "granted");
    localStorage.setItem("getnayi-consent:session_recording", "granted");
  });

  const desktopPage = await desktopContext.newPage();
  await desktopPage.goto("http://localhost:3000/temp-onboarding?view=desktop", { waitUntil: "domcontentloaded" });
  await desktopPage.waitForTimeout(1000);

  // Desktop Step 1: Welcome
  await desktopPage.screenshot({ path: path.join(OUT_DIR, "desktop_1_welcome.png") });
  console.log("Captured: desktop_1_welcome.png");

  // Desktop Step 2: Interests
  await desktopPage.getByRole("button", { name: /2\.\s*Interests/i }).click();
  await desktopPage.waitForTimeout(500);
  await desktopPage.screenshot({ path: path.join(OUT_DIR, "desktop_2_interests.png") });
  console.log("Captured: desktop_2_interests.png");

  // Desktop Step 3: Identity
  await desktopPage.getByRole("button", { name: /3\.\s*Identity/i }).click();
  await desktopPage.waitForTimeout(500);
  await desktopPage.screenshot({ path: path.join(OUT_DIR, "desktop_3_identity.png") });
  console.log("Captured: desktop_3_identity.png");

  // Desktop Step 4: Intent / Mode
  await desktopPage.getByRole("button", { name: /4\.\s*Mode/i }).click();
  await desktopPage.waitForTimeout(500);
  await desktopPage.screenshot({ path: path.join(OUT_DIR, "desktop_4_intent.png") });
  console.log("Captured: desktop_4_intent.png");

  // Desktop Step 5: Launch Pass
  await desktopPage.getByRole("button", { name: /5\.\s*Launch/i }).click();
  await desktopPage.waitForTimeout(500);
  await desktopPage.screenshot({ path: path.join(OUT_DIR, "desktop_5_launch.png") });
  console.log("Captured: desktop_5_launch.png");

  await desktopContext.close();

  console.log("==> Capturing Mobile PWA Screens (390x844 iPhone)...");
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await mobileContext.addInitScript(() => {
    localStorage.setItem("getnayi-consent:analytics", "granted");
    localStorage.setItem("getnayi-consent:session_recording", "granted");
  });

  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto("http://localhost:3000/temp-onboarding?view=mobile", { waitUntil: "domcontentloaded" });
  await mobilePage.waitForTimeout(1000);

  // Mobile Step 1: Welcome
  await mobilePage.screenshot({ path: path.join(OUT_DIR, "mobile_1_welcome.png") });
  console.log("Captured: mobile_1_welcome.png");

  // Advance to Step 2: Interests
  const startBtn = mobilePage.locator(".gn-btn-primary");
  await startBtn.waitFor({ state: "visible", timeout: 8000 });
  await startBtn.click();
  await mobilePage.waitForTimeout(600);
  await mobilePage.screenshot({ path: path.join(OUT_DIR, "mobile_2_interests.png") });
  console.log("Captured: mobile_2_interests.png");

  // Pick 3 categories on mobile
  const catTiles = mobilePage.locator(".gn-cat-photo-tile");
  await catTiles.nth(0).click({ force: true });
  await catTiles.nth(1).click({ force: true });
  await catTiles.nth(2).click({ force: true });
  await mobilePage.waitForTimeout(500);

  // Advance to Step 3: Identity
  const continueBtn = mobilePage.locator(".gn-btn-primary");
  await continueBtn.click({ force: true });
  await mobilePage.waitForTimeout(600);
  await mobilePage.screenshot({ path: path.join(OUT_DIR, "mobile_3_identity.png") });
  console.log("Captured: mobile_3_identity.png");

  // Advance to Step 4: Intent / Mode
  await continueBtn.click({ force: true });
  await mobilePage.waitForTimeout(600);
  await mobilePage.screenshot({ path: path.join(OUT_DIR, "mobile_4_intent.png") });
  console.log("Captured: mobile_4_intent.png");

  // Advance to Step 5: Launch Pass
  await continueBtn.click({ force: true });
  await mobilePage.waitForTimeout(600);
  await mobilePage.screenshot({ path: path.join(OUT_DIR, "mobile_5_launch.png") });
  console.log("Captured: mobile_5_launch.png");

  await mobileContext.close();
  await browser.close();
  console.log("==> All 10 screenshots captured successfully!");
}

main().catch((err) => {
  console.error("Error capturing screenshots:", err);
  process.exit(1);
});
