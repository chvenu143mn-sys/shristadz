import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser } from "./helpers";

test.describe("Creator subscription flow", () => {
  test.describe.configure({ timeout: 60_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test.describe("authenticated user", () => {
    test.beforeEach(async ({ context }) => {
      await loginAsFreshUser(context);
    });

    test("billing page shows current plan and status", async ({ page }) => {
      await page.goto("/settings/billing?intent=creator", { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);

      // The page framing plus the CreatorApplication surface, which carries the
      // plan/status line — a fresh account renders "Current: FREE (NONE)".
      // (There is no "Current plan" heading and no [data-testid=billing-status].)
      await expect(page.locator("h1.st-topbar-title")).toHaveText(/Creator & billing/);
      await expect(page.locator("#become-creator")).toContainText(/Current: /);
      await expect(page.locator("#become-creator .sub-applyCard").filter({ hasText: "4 videos per month" })).toBeVisible();
    });

    test("checkout API returns a checkout URL for PRO monthly", async ({ page, request }) => {
      // Get the session cookie to authenticate the API call
      const cookies = await page.context().cookies();
      const authCookie = cookies.find((c) => c.name.includes("auth-token"));

      if (!authCookie) {
        // Fall back to navigating directly
        await page.goto("/settings/billing?intent=creator", { waitUntil: "networkidle" });
        await page.waitForTimeout(1000);
      }

      const response = await request.post("/api/billing/checkout", {
        data: { planId: "PRO", cycle: "monthly" },
        headers: authCookie ? { cookie: `${authCookie.name}=${authCookie.value}` } : undefined,
      });

      // In test mode without Razorpay env vars, expect either:
      // - 200 with checkoutUrl (Subscription Link configured)
      // - 404 PLAN_UNAVAILABLE (no plan configured in test env)
      // - 503 NOT_CONFIGURED (no payment system configured)
      const status = response.status();
      expect([200, 404, 503]).toContain(status);

      if (status === 200) {
        const body = await response.json();
        expect(body.checkoutUrl).toBeTruthy();
        expect(body.checkoutUrl).toMatch(/^https?:\/\//);
        expect(body.pendingPlanId).toBe("PRO");
      }
    });

    test("checkout rejects invalid planId", async ({ page, request }) => {
      const cookies = await page.context().cookies();
      const authCookie = cookies.find((c) => c.name.includes("auth-token"));

      const response = await request.post("/api/billing/checkout", {
        data: { planId: "ENTERPRISE", cycle: "monthly" },
        headers: authCookie ? { cookie: `${authCookie.name}=${authCookie.value}` } : undefined,
      });

      expect(response.status()).toBe(400);
      const body = await response.json();
      expect(body.error.code).toBe("INVALID_PLAN");
    });

    test("checkout rejects unauthenticated requests", async ({ request }) => {
      // Fresh page context without cookies
      const response = await request.post("/api/billing/checkout", {
        data: { planId: "PRO", cycle: "monthly" },
      });

      expect(response.status()).toBe(401);
      const body = await response.json();
      expect(body.error.code).toBe("UNAUTHORIZED");
    });

    test("status endpoint returns subscription data", async ({ page, request }) => {
      const cookies = await page.context().cookies();
      const authCookie = cookies.find((c) => c.name.includes("auth-token"));

      const response = await request.get("/api/billing/status", {
        headers: authCookie ? { cookie: `${authCookie.name}=${authCookie.value}` } : undefined,
      });

      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body).toHaveProperty("plan");
      expect(body).toHaveProperty("status");
      expect(body).toHaveProperty("entitlements");
      expect(body).toHaveProperty("quota");
      expect(body).toHaveProperty("pendingCheckout");
      expect(body.quota).toHaveProperty("used");
      expect(body.quota).toHaveProperty("limit");
      expect(body.quota).toHaveProperty("remaining");
    });

    test("become-creator redirects to billing page", async ({ page }) => {
      await page.goto("/become-creator", { waitUntil: "networkidle" });
      // Should redirect to /settings/billing?intent=creator
      await expect(page).toHaveURL(/\/settings\/billing\?intent=creator/, { timeout: 10000 });
    });

    test("settings page has creator workspace entry", async ({ page }) => {
      await page.goto("/settings", { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);

      const creatorLink = page.getByRole("button", { name: /creator/i });
      await expect(creatorLink).toBeVisible();
    });

    test("billing page shows payment processing state during checkout", async ({ page }) => {
      // Navigate to billing page
      await page.goto("/settings/billing?intent=creator", { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);

      // The page should show current plan status (not "Active" if not subscribed)
      // For a fresh user, it should show "No plan" or similar
      const statusText = page.locator("text=/Active|No plan|Payment due|Cancelled|Expired/");
      await expect(statusText).toBeVisible();
    });
  });

  test.describe("rate limiting", () => {
    test.beforeEach(async ({ context }) => {
      await loginAsFreshUser(context);
    });

    test("checkout API rate limits per IP", async ({ page, request }) => {
      const cookies = await page.context().cookies();
      const authCookie = cookies.find((c) => c.name.includes("auth-token"));

      const headers = authCookie ? { cookie: `${authCookie.name}=${authCookie.value}` } : undefined;

      // Send multiple rapid requests to trigger rate limit (limit is 3/min)
      const promises = [];
      for (let i = 0; i < 5; i++) {
        promises.push(
          request.post("/api/billing/checkout", {
            data: { planId: "PRO", cycle: "monthly" },
            headers,
          })
        );
      }

      const responses = await Promise.all(promises);
      const statuses = responses.map((r) => r.status());

      // At least one should be rate limited (429)
      expect(statuses).toContain(429);
    });
  });
});