import { test } from "@playwright/test";

const ROUTES = [
  "/feed",
  "/login",
  "/signup",
  "/onboarding",
  "/forgot-password",
  "/discover",
  "/search",
  "/profile",
  "/saved",
  "/activity",
  "/upload",
  "/settings",
  "/become-creator",
  "/offline",
] as const;

const VIEWPORTS = {
  mobile: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1280, height: 800 },
} as const;

for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  for (const route of ROUTES) {
    test(`audit: ${route} @ ${vpName}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto(`http://localhost:3000${route}`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(2000);
      await page.screenshot({
        path: `test-results/audit-${route.replace(/\//g, "") || "root"}-${vpName}.png`,
        fullPage: true,
        animations: "disabled",
      });
    });
  }
}
