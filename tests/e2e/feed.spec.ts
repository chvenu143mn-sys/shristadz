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

    const followBtn = page.getByRole("button", { name: "Following" });
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
      await followBtn.click({ timeout: 5_000 }).catch(() => {});
      if (page.url().includes("/login")) break;
      await page.waitForTimeout(1_000);
    }
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });
});
