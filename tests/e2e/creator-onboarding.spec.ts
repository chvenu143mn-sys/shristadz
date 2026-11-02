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

    // /become-creator is a LEGACY forwarder (see its page.tsx): the plan cards and
    // the application form both live on /settings/billing?intent=creator now, in
    // <CreatorApplication>. These assertions target that shipped surface.
    function planSurface(page: any) {
      return page.locator("#become-creator");
    }

    async function openApplicationForm(page: any) {
      // Shipped UI: plan cards live in .sub-applyCard; the FREE tier's quota
      // feature is "4 videos per month" and clicking that card opens the
      // application form directly (paid cards route to checkout instead).
      const freeCard = page.locator(".sub-applyCard").filter({ hasText: "4 videos per month" });
      await freeCard.waitFor({ state: "visible", timeout: 10_000 });
      await freeCard.click({ force: true, timeout: 15_000 });
      await expect(page.getByRole("heading", { name: /Apply to be a creator/i })).toBeVisible({
        timeout: 10_000,
      });
    }

    test("become-creator page shows plan selection", async ({ page }) => {
      await navigateToBecomeCreator(page);

      await expect(page).toHaveURL(/\/settings\/billing\?intent=creator/, { timeout: 15_000 });

      const title = page.locator("#become-creator .sub-applyTitle");
      await expect(title).toBeVisible();
      await expect(title).toHaveText(/Become a creator/i);

      const surface = planSurface(page);
      await expect(surface.locator(".sub-applyCard").filter({ hasText: "4 videos per month" })).toBeVisible();
      await expect(surface.locator(".sub-applyCard").filter({ hasText: "Recommended" })).toBeVisible();
    });

    test("become-creator page shows current plan and quota", async ({ page }) => {
      await navigateToBecomeCreator(page);

      const surface = planSurface(page);
      await expect(surface).toBeVisible();
      await expect(surface).toContainText(/Current:/);
      // The Free tier's monthly upload quota is the "quota" half of this claim
      await expect(surface).toContainText("4 videos per month");
    });

    test("application form appears when applying", async ({ page }) => {
      await navigateToBecomeCreator(page);
      await openApplicationForm(page);

      const displayName = page.getByPlaceholder("Display name");
      await expect(displayName).toBeVisible();
      await expect(page.getByPlaceholder("Bio")).toBeVisible();
    });

    test("application submission works with valid data", async ({ page }) => {
      await navigateToBecomeCreator(page);
      await openApplicationForm(page);

      await page.getByPlaceholder("Display name").fill("Test Creator");
      await page.getByPlaceholder("Tagline (e.g. Beauty reviews & hauls)").fill("Beauty & skincare");
      await page.getByPlaceholder("Bio").fill("I make skincare reviews");

      const submitButton = page.getByRole("button", { name: /Submit application/i });
      await expect(submitButton).toBeVisible();

      await Promise.all([
        page.waitForResponse(
          (r) => r.url().includes("/api/creator/application") && r.request().method() === "POST",
          { timeout: 15000 },
        ),
        clickButton(page, /Submit application/i),
      ]);
    });

    test("application shows error without display name", async ({ page }) => {
      await navigateToBecomeCreator(page);
      await openApplicationForm(page);

      await clickButton(page, /Submit application/i);

      const errorMsg = page.locator(".au-fieldError").first();
      await expect(errorMsg).toBeVisible();
      await expect(errorMsg).toHaveText(/Display name/i);
    });

    test("creator workspace redirects non-creators to the creator billing page", async ({ page }) => {
      await page.goto("/creator/workspace", { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      // CREATOR_BILLING_PATH in src/lib/flow/state.ts — /become-creator is only a
      // legacy alias for this same destination.
      await expect(page).toHaveURL(/\/settings\/billing\?intent=creator/, { timeout: 10_000 });
    });

    test("settings page has a Creator entry routing to intent=creator", async ({ page }) => {
      await page.goto("/settings", { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);

      // T8 replaced the old "Become a creator" general row with the spec §10
      // "Your Getnayi Account" Creator row (label "Creator", value "Not started",
      // href /settings/billing?intent=creator).
      const creatorRow = page.getByRole("button", { name: /Creator/i });
      await expect(creatorRow).toBeVisible();
      await creatorRow.click();
      await expect(page).toHaveURL(/\/settings\/billing\?intent=creator/, { timeout: 10_000 });
    });
  });
});