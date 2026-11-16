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

  async function navigateToCreatorIntent(page: any) {
    // /become-creator is a LEGACY forwarder to /settings/billing?intent=creator,
    // which now renders <CreatorJourney> (plan cards + application form).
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

    // CreatorJourney ships the plan cards (TierCard) and the application form on
    // /settings/billing?intent=creator. Selectors target that shipped surface.

    async function openApplicationForm(page: any) {
      // The Free tier advertises "4 videos a month"; its card opens the
      // application form (paid cards route to checkout instead).
      const freeCard = page.locator("button").filter({ hasText: "4 videos a month" }).first();
      await freeCard.waitFor({ state: "visible", timeout: 10_000 });
      await freeCard.click({ force: true, timeout: 15_000 });
      await expect(page.getByRole("heading", { name: /Apply to become a creator/i })).toBeVisible({
        timeout: 10_000,
      });
    }

    test("creator intent shows plan selection", async ({ page }) => {
      await navigateToCreatorIntent(page);

      await expect(page).toHaveURL(/\/settings\/billing\?intent=creator/, { timeout: 15_000 });

      // Plan cards: Free / Silver (Recommended) / Gold, each a button.
      await expect(page.locator("button").filter({ hasText: "Start free" })).toBeVisible();
      await expect(page.locator("button").filter({ hasText: "Choose Silver" })).toBeVisible();
      await expect(page.locator("button").filter({ hasText: "Choose Gold" })).toBeVisible();
      await expect(page.locator("button").filter({ hasText: "Recommended" })).toBeVisible();
    });

    test("creator intent shows the free quota", async ({ page }) => {
      await navigateToCreatorIntent(page);
      await expect(page.locator("button").filter({ hasText: "4 videos a month" })).toBeVisible();
    });

    test("application form appears when applying", async ({ page }) => {
      await navigateToCreatorIntent(page);
      await openApplicationForm(page);

      await expect(page.getByLabel("Display name *")).toBeVisible();
      await expect(page.getByLabel("Bio")).toBeVisible();
    });

    test("application submission works with valid data", async ({ page }) => {
      await navigateToCreatorIntent(page);
      await openApplicationForm(page);

      await page.getByLabel("Display name *").fill("Test Creator");
      await page.getByLabel("Tagline").fill("Beauty & skincare");
      await page.getByLabel("Bio").fill("I make skincare reviews");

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
      await navigateToCreatorIntent(page);
      await openApplicationForm(page);

      await clickButton(page, /Submit application/i);

      const errorMsg = page.locator('p[role="alert"]').first();
      await expect(errorMsg).toBeVisible();
      await expect(errorMsg).toHaveText(/Display name/i);
    });

    test("creator workspace redirects non-creators to the creator billing page", async ({ page }) => {
      await page.goto("/creator/workspace", { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      await expect(page).toHaveURL(/\/settings\/billing\?intent=creator/, { timeout: 10_000 });
    });

    test("settings page has a Creator entry routing to intent=creator", async ({ page }) => {
      await page.goto("/settings", { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);

      const creatorRow = page.getByRole("button", { name: /Creator/i });
      await expect(creatorRow).toBeVisible();
      await creatorRow.click();
      await expect(page).toHaveURL(/\/settings\/billing\?intent=creator/, { timeout: 10_000 });
    });
  });
});
