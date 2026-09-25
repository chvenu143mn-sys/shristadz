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
    // next dev compiles each route on its first hit, so a cold run burns most
    // of the default 30s budget before anything paints — give it room.
    test.setTimeout(120_000);
    await page.goto(route, { waitUntil: "domcontentloaded", timeout: 60000 });
    // `load` (all chunks/fonts/images fetched), best-effort. networkidle is
    // deliberately NOT used: HMR sockets keep it from ever settling on runs.
    await page.waitForLoadState("load", { timeout: 15000 }).catch(() => {});
    // SplashScreen covers every fresh session for ~1400ms after hydration
    // (+420ms fade) and only then writes `getnayi:splash-shown`. A fixed settle
    // raced that timer by ~120ms, so the shot sometimes caught the splash
    // overlay instead of the page. Gate on the flag, then let the fade finish.
    await page
      .waitForFunction(() => sessionStorage.getItem("getnayi:splash-shown") === "1", null, {
        timeout: 15000,
      })
      .catch(() => {});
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
