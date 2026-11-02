import { chromium } from "playwright";
import path from "node:path";

const ARTIFACT_DIR = "C:/Users/venug/.gemini/antigravity/brain/502696fb-64f1-4001-9aa9-9dd1b921bcae";

async function main() {
  console.log("Launching browser for ultra-premium splash screen captures...");
  const browser = await chromium.launch({ headless: true });

  // 1. Mobile PWA View: Master Brand Mark
  console.log("Capturing 1. Master Brand Mark on Mobile...");
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto("http://localhost:3000/temp-splash?view=mobile&variant=master&duration=2400", { waitUntil: "domcontentloaded" });
  await mobilePage.waitForTimeout(650);
  await mobilePage.screenshot({ path: path.join(ARTIFACT_DIR, "splash_ultra_1_master_mobile.png") });
  console.log("Saved splash_ultra_1_master_mobile.png");
  await mobileContext.close();

  // Desktop context
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 820 },
    deviceScaleFactor: 2,
  });
  const page = await desktopContext.newPage();

  // 2. Desktop View: Master Brand Mark
  console.log("Capturing 2. Master Brand Mark on Desktop...");
  await page.goto("http://localhost:3000/temp-splash?view=desktop&variant=master&duration=2400", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "splash_ultra_2_master_desktop.png") });
  console.log("Saved splash_ultra_2_master_desktop.png");

  // 3. Desktop View: 3D App Icon Tile
  console.log("Capturing 3. 3D App Icon Tile...");
  await page.goto("http://localhost:3000/temp-splash?view=desktop&variant=icon3d&duration=2400", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "splash_ultra_3_3d_icon_tile.png") });
  console.log("Saved splash_ultra_3_3d_icon_tile.png");

  // 4. Desktop View: Video Aperture Stage
  console.log("Capturing 4. Video Aperture Stage...");
  await page.goto("http://localhost:3000/temp-splash?view=desktop&variant=video&duration=2400", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "splash_ultra_4_video_aperture.png") });
  console.log("Saved splash_ultra_4_video_aperture.png");

  // 5. Desktop View: Completed Transition State
  console.log("Capturing 5. Completed Transition State...");
  await page.goto("http://localhost:3000/temp-splash?view=desktop&stage=completed", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "splash_ultra_5_completed.png") });
  console.log("Saved splash_ultra_5_completed.png");

  await browser.close();
  console.log("All ultra-premium splash captures successfully generated!");
}

main().catch((err) => {
  console.error("Capture script error:", err);
  process.exit(1);
});
