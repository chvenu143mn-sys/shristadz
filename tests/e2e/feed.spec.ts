import { expect, test } from "@playwright/test";

test.describe("Feed", () => {
  test.describe.configure({ timeout: 120_000 });

  test("guest feed renders", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });

    await expect(page.locator("nav").first()).toBeVisible({ timeout: 30_000 });
    const feed = page.locator("article").first().or(page.getByText("No videos yet"));
    await expect(feed).toBeVisible({ timeout: 30_000 });
  });

  test("switching to Following as a guest bounces to login", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });

    // Wait for React hydration: /api/categories only fires from FeedTabs' mounted useEffect.
    await page
      .waitForResponse((r) => r.url().includes("/api/categories"), { timeout: 60_000 })
      .catch(() => {});
    await page.waitForTimeout(2_000);

    await page.getByRole("button", { name: "Following" }).click({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
  });
});
