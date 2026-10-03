import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { loginAsFreshUser } from "./helpers";

/**
 * Consent management + analytics banner.
 *
 * The banner only renders when NEXT_PUBLIC_POSTHOG_KEY is present (the gate:
 * no key = nothing to gate), so the banner block below skips itself when the
 * key is absent — the default e2e run stays banner-free. To exercise it, put
 * the key in .env.local (the file `next dev` actually inlines into the client
 * bundle — a process-env-only key never reaches an already-running server):
 *
 *   NEXT_PUBLIC_POSTHOG_KEY=phc_…  in  .env.local
 *   npx playwright test tests/e2e/consent.spec.ts
 *
 * Remove it again to return to the default suite.
 */

function hasBannerKey(): boolean {
  if (Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY)) return true;
  try {
    return /^\s*NEXT_PUBLIC_POSTHOG_KEY\s*=\s*phc_/m.test(readFileSync(join(process.cwd(), ".env.local"), "utf8"));
  } catch {
    return false;
  }
}

const bannerEnabled = hasBannerKey();

/**
 * AppBoot budgets a cold/slow boot at ~9s (6s + 3s retry) before raising its
 * full-screen overlay, and that overlay can land mid-test when an upstream
 * blip pushes /api/flow/state past the budget — then it intercepts every
 * click. Dismiss and retry, same handling as feed.spec.
 */
async function clickThroughBoot(page: Page, target: Locator) {
  const overlay = page.locator('[aria-labelledby="gn-boot-title"]');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await overlay.isVisible().catch(() => false)) {
      await overlay.getByRole("button", { name: /try again/i }).click().catch(() => {});
      await expect(overlay).toBeHidden({ timeout: 20_000 }).catch(() => {});
    }
    try {
      await target.click({ timeout: 5_000 });
      return;
    } catch (err) {
      if (attempt === 2) throw err;
    }
  }
}

test.describe("Consent management (signed in)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("settings consent page renders for a signed-in user", async ({ context, page }) => {
    await loginAsFreshUser(context);
    await page.goto("/settings/legal/consent");
    await expect(page.getByRole("heading", { name: "Privacy & consent" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Active consent", { exact: true })).toBeVisible();
    await expect(page.getByText("No active consents")).toBeVisible();
  });

  test("grant → withdraw → re-grant round trip via the API", async ({ context }) => {
    await loginAsFreshUser(context);

    const grant1 = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "grant" },
    });
    expect(grant1.status()).toBe(200);

    const list1 = await context.request.get("/api/legal/consent");
    expect(list1.status()).toBe(200);
    const rows1 = (await list1.json()).data as Array<{ purpose: string; status: string }>;
    expect(rows1.find((r) => r.purpose === "ANALYTICS")?.status).toBe("GRANTED");

    // No action field = withdraw (back-compat default the banner used).
    const withdraw = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS" },
    });
    expect(withdraw.status()).toBe(200);
    const list2 = await context.request.get("/api/legal/consent");
    const rows2 = (await list2.json()).data as Array<{ purpose: string; status: string }>;
    expect(rows2.find((r) => r.purpose === "ANALYTICS")?.status).toBe("WITHDRAWN");

    // Re-grant after withdrawal — the two-way guard from migration 202610010003.
    const grant2 = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "grant" },
    });
    expect(grant2.status()).toBe(200);
    const list3 = await context.request.get("/api/legal/consent");
    const rows3 = (await list3.json()).data as Array<{ purpose: string; status: string }>;
    expect(rows3.find((r) => r.purpose === "ANALYTICS")?.status).toBe("GRANTED");
  });

  test("Withdraw moves the row out of Active; Grant restores it", async ({ context, page }) => {
    await loginAsFreshUser(context);
    const grant = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "grant" },
    });
    expect(grant.status()).toBe(200);

    await page.goto("/settings/legal/consent");
    const activeRow = page.locator(".st-consentRow").filter({ hasText: "Analytics" });
    await expect(activeRow).toBeVisible({ timeout: 30_000 });
    await clickThroughBoot(page, activeRow.getByRole("button", { name: "Withdraw" }));
    await expect(page.getByText("Consent withdrawn", { exact: true })).toBeVisible({ timeout: 15_000 });

    const grantBtn = page.getByRole("button", { name: "Grant", exact: true });
    await expect(grantBtn).toBeVisible({ timeout: 15_000 });
    await clickThroughBoot(page, grantBtn);
    await expect(page.getByText("Consent granted", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(activeRow).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("Consent banner (requires NEXT_PUBLIC_POSTHOG_KEY)", () => {
  test.describe.configure({ timeout: 120_000 });
  test.skip(!bannerEnabled, "set NEXT_PUBLIC_POSTHOG_KEY in the process env to exercise the banner");

  test("banner appears on /feed for a fresh guest with both choices", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await expect(banner.getByRole("button", { name: "Accept all" })).toBeVisible();
    await expect(banner.getByRole("button", { name: "Only necessary" })).toBeVisible();
    await expect(banner.getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/legal/privacy-policy"
    );
  });

  test("banner never appears on credential screens", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(1_500); // past the 700ms arm delay
    await expect(page.locator(".lg-consent")).not.toBeVisible();
  });

  test("Accept all persists a grant, hides the banner, and stays hidden", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await banner.getByRole("button", { name: "Accept all" }).click();
    await expect(banner).not.toBeVisible({ timeout: 5_000 });
    expect(await page.evaluate(() => localStorage.getItem("getnayi-consent:ANALYTICS"))).toBe("granted");
    expect(await page.evaluate(() => localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"))).toBe(
      "granted"
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_500);
    await expect(page.locator(".lg-consent")).not.toBeVisible();
  });

  test("Only necessary persists a decline and hides the banner", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await banner.getByRole("button", { name: "Only necessary" }).click();
    await expect(banner).not.toBeVisible({ timeout: 5_000 });
    expect(await page.evaluate(() => localStorage.getItem("getnayi-consent:ANALYTICS"))).toBe("declined");
    expect(await page.evaluate(() => localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"))).toBe(
      "declined"
    );
  });
});
