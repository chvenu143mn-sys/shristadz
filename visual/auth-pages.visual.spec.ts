import { expect, test } from "@playwright/test";

// Static, DB-independent routes — they render the same for every visitor,
// so their screenshots are stable baselines. (Feed/discover/product need
// live data and are intentionally NOT snapshotted.)
const ROUTES = [
  "/login",
  "/signup",
  "/onboarding",
  "/forgot-password",
  "/offline",
] as const;

for (const route of ROUTES) {
  test(`visual: ${route}`, async ({ page }) => {
    // domcontentloaded + settle: `networkidle` never fires reliably against
    // next dev (HMR/polling sockets), so settle best-effort instead of
    // gating the screenshot on it.
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await expect(page).toHaveScreenshot({
      animations: "disabled",
      caret: "hide",
      scale: "css",
      // Cross-OS tolerance: same webfont rasterizes slightly differently on
      // Windows (baselines) vs Ubuntu (CI). Layout shifts blow far past this.
      maxDiffPixelRatio: 0.03,
      threshold: 0.3,
    });
  });
}
