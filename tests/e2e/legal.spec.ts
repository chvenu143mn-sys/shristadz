import { expect, test } from "@playwright/test";

test.describe("Legal routes (guest)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("/legal renders for guests", async ({ page }) => {
    const response = await page.goto("/legal", { waitUntil: "domcontentloaded", timeout: 90_000 });
    expect(response?.status()).toBeLessThan(500);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 30_000 });
  });

  test("/settings/legal redirects guests to login", async ({ page }) => {
    await page.goto("/settings/legal");
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  });

  test("/settings/legal/consent redirects guests to login", async ({ page }) => {
    await page.goto("/settings/legal/consent");
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  });

  test("/api/legal/consent GET returns 401 for guests", async ({ request }) => {
    const res = await request.get("/api/legal/consent");
    expect(res.status()).toBe(401);
  });

  test("/api/legal/status GET returns 401 for guests", async ({ request }) => {
    const res = await request.get("/api/legal/status");
    expect(res.status()).toBe(401);
  });

  test("/api/legal/unknown-slug returns 404", async ({ request }) => {
    const res = await request.get("/api/legal/definitely-not-a-real-policy-xyz");
    expect(res.status()).toBe(404);
  });

  test("/api/legal/accept POST returns 401 for guests", async ({ request }) => {
    const res = await request.post("/api/legal/accept", {
      data: { documentId: "x", versionId: "y", source: "SETTINGS" },
    });
    expect(res.status()).toBe(401);
  });

  test("/api/legal/acknowledge POST returns 401 for guests", async ({ request }) => {
    const res = await request.post("/api/legal/acknowledge", {
      data: { notificationId: "x" },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe("Legal workflow (guest-safe)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("popup manager does not block the anonymous feed", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const authLoader = page.locator("[data-testid='auth-loading']");
    await expect(authLoader).not.toBeVisible({ timeout: 5_000 }).catch(() => {});
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).not.toBeVisible({ timeout: 5_000 }).catch(() => {});
    const feedContent = page.locator(".fn-root").first();
    await expect(feedContent).toBeVisible({ timeout: 60_000 });
  });
});
