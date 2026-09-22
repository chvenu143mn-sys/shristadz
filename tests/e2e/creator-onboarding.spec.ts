import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser } from "./helpers";

test.describe("Creator onboarding flow", () => {
  test.describe.configure({ timeout: 60_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("guest cannot access become-creator page (redirects to login)", async ({ page }) => {
    await page.goto("/become-creator");
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  test("guest cannot access creator workspace (redirects to login)", async ({ page }) => {
    await page.goto("/creator/workspace");
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  async function navigateToBecomeCreator(page: any) {
    await page.goto("/become-creator", { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);
    await page.locator('div[aria-hidden="true"]').filter({ hasText: "" }).nth(0).waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
  }

  async function clickButton(page: any, name: RegExp) {
    const button = page.locator("button").filter({ hasText: name }).first();
    await button.waitFor({ state: "attached", timeout: 10000 });
    await button.click({ force: true, timeout: 15000 });
    await page.waitForTimeout(1000);
  }

  test.describe("authenticated user", () => {
    test.beforeEach(async ({ context }) => {
      await loginAsFreshUser(context);
    });

    test("become-creator page shows plan selection", async ({ page }) => {
      await navigateToBecomeCreator(page);

      const title = page.getByTestId("auth-title");
      await expect(title).toBeVisible();
      await expect(title).toHaveText(/Choose your plan/i);

      const applyButton = page.getByRole("button", { name: /Apply to be a creator/i });
      await expect(applyButton).toBeVisible();
    });

    test("become-creator page shows current plan and quota", async ({ page }) => {
      await navigateToBecomeCreator(page);

      const subhead = page.getByTestId("auth-subhead");
      await expect(subhead).toBeVisible();
      const subheadText = await subhead.textContent();
      expect(subheadText).toContain("Current plan");
    });

    test("application form appears when applying", async ({ page }) => {
      await navigateToBecomeCreator(page);
      
      const button = page.getByRole("button", { name: /Apply to be a creator/i });
      await expect(button).toBeVisible();
      
      const box = await button.boundingBox();
      if (box) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      }
      await page.waitForTimeout(1000);

      const title = page.getByTestId("auth-title");
      await expect(title).toHaveText(/Apply to be a creator/i, { timeout: 10000 });

      const displayName = page.getByPlaceholder("Display name");
      await expect(displayName).toBeVisible();
    });

    test("application submission works with valid data", async ({ page }) => {
      await navigateToBecomeCreator(page);
      await clickButton(page, /Apply to be a creator/i);

      await page.getByPlaceholder("Display name").fill("Test Creator");
      await page.getByPlaceholder("Tagline (e.g. Beauty reviews & hauls)").fill("Beauty & skincare");
      await page.getByPlaceholder("Bio").fill("I make skincare reviews");

      const submitButton = page.getByRole("button", { name: /Submit application/i });
      await expect(submitButton).toBeVisible();

      await Promise.all([page.waitForResponse((r) => r.url().includes("/api/creator/application") && r.request().method() === "POST", { timeout: 15000 }), clickButton(page, /Submit application/i)]);
    });

    test("application shows error without display name", async ({ page }) => {
      await navigateToBecomeCreator(page);
      await clickButton(page, /Apply to be a creator/i);

      await clickButton(page, /Submit application/i);

      const errorMsg = page.locator(".au-fieldError").first();
      await expect(errorMsg).toBeVisible();
    });

    test("creator workspace redirects non-creators to become-creator", async ({ page }) => {
      await page.goto("/creator/workspace", { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      await expect(page).toHaveURL(/\/become-creator/, { timeout: 10_000 });
    });

    test("settings page has 'Become a creator' entry", async ({ page }) => {
      await page.goto("/settings", { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);

      const creatorLink = page.getByRole("button", { name: /Become a creator/i });
      await expect(creatorLink).toBeVisible();
    });
  });
});