import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole } from "./helpers";

test.describe("Creator-only upload gate", () => {
  test.describe.configure({ timeout: 60_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("guest does not see the Create button", async ({ page }) => {
    await page.goto("/offline", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-create")).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator(".sh-nav-link")).toHaveCount(5);
  });

  test("plain USER has no Create button and /upload redirects to the funnel", async ({ context, page }) => {
    await loginAsFreshUser(context);
    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-create")).toHaveCount(0, { timeout: 15_000 });

    // /upload -> /become-creator -> its legacy forwarder lands on billing.
    // What matters: the funnel, never the uploader.
    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/(become-creator|settings\/billing)/, { timeout: 15_000 });
    expect(page.url()).not.toMatch(/\/upload/);
  });

  test("CREATOR sees the Create button and reaches /upload", async ({ context, page }) => {
    // Desktop width hides .chrome-bottom entirely (>=768px) - assert on a
    // phone viewport where the bottom nav actually renders.
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "CREATOR");

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-create")).toBeVisible({ timeout: 20_000 });

    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/upload/, { timeout: 15_000 });
    expect(page.url()).not.toMatch(/become-creator/);
  });

  test("CREATOR sees Create with an HttpOnly session cookie (middleware marker path)", async ({ context, page }) => {
    // Production's server auth client writes the session cookie HttpOnly, so
    // document.cookie can never read it — the nav gate has to trust the
    // middleware's gn_authed presence marker instead. Without that marker
    // Create stayed hidden for every password login (review finding I1,
    // reproduced live 2026-10-05); this pins the full marker chain.
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "CREATOR");

    const cookies = await context.cookies("http://localhost:3000");
    const session = cookies.find((c) => c.name.startsWith("sb-"));
    expect(session, "loginAsFreshUser should install an sb- session cookie").toBeTruthy();
    await context.addCookies([{ ...session!, httpOnly: true }]);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-create")).toBeVisible({ timeout: 20_000 });
  });
});
