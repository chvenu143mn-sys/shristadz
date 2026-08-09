import { expect, test } from "@playwright/test";

test.describe("Auth guards", () => {
  for (const path of ["/upload", "/saved", "/settings"]) {
    test(`${path} redirects guests to login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
    });
  }
});
