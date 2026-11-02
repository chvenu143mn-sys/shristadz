import { expect, test } from "@playwright/test";
import {
  loginAsFreshUser,
  cleanupE2eUser,
  lastE2eUserId,
  setUserRole,
  seedUnreadNotification,
  seedCreatorApplication,
} from "./helpers";

test.describe("Deals nav entry + creator upload gate", () => {
  test.describe.configure({ timeout: 60_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("guest bottom nav shows the Deals accent and never an upload link", async ({ page }) => {
    // Bottom nav only renders below 768px — assert visibility on a phone
    // viewport; count-only checks work at any width.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/offline", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-cta")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".sh-nav-cta")).toHaveAttribute("href", "/deals");
    await expect(page.locator('.sh-nav a[href="/upload"]')).toHaveCount(0);
    await expect(page.locator(".sh-nav-link")).toHaveCount(5);
  });

  test("plain USER gets the same Deals button and /upload still hits the funnel", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsFreshUser(context);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-cta")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".sh-nav-cta")).toHaveAttribute("href", "/deals");
    await expect(page.locator('.sh-nav a[href="/upload"]')).toHaveCount(0);
    // Side nav (tablet/desktop system) is in the DOM at every width on /feed.
    await expect(page.locator('.sh-sidenav a[href="/deals"]')).toHaveCount(1);
    await expect(page.locator('.sh-sidenav a[href="/upload"]')).toHaveCount(0);

    // /upload -> /become-creator -> its legacy forwarder lands on billing.
    // What matters: the funnel, never the uploader.
    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/(become-creator|settings\/billing)/, { timeout: 15_000 });
    expect(page.url()).not.toMatch(/\/upload/);
  });

  test("CREATOR gets the same Deals button and still reaches /upload", async ({ context, page }) => {
    // The nav role gate went away with the upload-button swap: every role sees
    // the Deals accent. Only the /upload route itself stays creator-gated.
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "CREATOR");

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-cta")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".sh-nav-cta")).toHaveAttribute("href", "/deals");
    await expect(page.locator('.sh-nav a[href="/upload"]')).toHaveCount(0);
    await expect(page.locator('.sh-sidenav a[href="/deals"]')).toHaveCount(1);

    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/upload/, { timeout: 15_000 });
    expect(page.url()).not.toMatch(/become-creator/);
  });

  test("HttpOnly session cookie: gn_authed marker still drives the client session gate (finding I1)", async ({
    context,
    page,
  }) => {
    // Production's server auth client writes the session cookie HttpOnly, so
    // document.cookie can never read it — clients have to trust the middleware's
    // gn_authed presence marker instead (review finding I1, reproduced live
    // 2026-10-05). The nav gate that consumed the marker is gone (the Create
    // button was replaced by Deals for everyone); the marker's remaining
    // consumer is useUnreadCount's session gate, so the chain is pinned there.
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await seedUnreadNotification(userId!);

    const cookies = await context.cookies("http://localhost:3000");
    const session = cookies.find((c) => c.name.startsWith("sb-"));
    expect(session, "loginAsFreshUser should install an sb- session cookie").toBeTruthy();
    await context.addCookies([{ ...session!, httpOnly: true }]);

    const countFetch = page
      .waitForRequest((req) => req.url().includes("/api/notifications/unread"), {
        timeout: 25_000,
      })
      .catch(() => null);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });

    // The real session is invisible to JS...
    const jar = await page.evaluate(() => document.cookie);
    expect(jar).not.toContain(session!.name);
    // ...but the middleware stamped the presence marker the client gate trusts.
    expect(jar).toContain("gn_authed=1");
    // And the gate opens: the client attempts the authed unread-count fetch.
    // It targets the route handler, not PostgREST directly — since 9efea7e7 the
    // browser calls GET /api/notifications/unread and the RPC runs server-side,
    // so waiting for a browser-side /rpc/get_unread_notification_count can never
    // match. The marker is what decides whether this request happens at all,
    // which is exactly what finding I1 pins.
    expect(
      await countFetch,
      "unread-count fetch must fire through the gn_authed marker"
    ).not.toBeNull();
  });

  test("unread badge renders for a seeded notification", async ({ context, page }) => {
    // The badge is the readable-session half of the same chain: session visible
    // to the browser client -> unread-count RPC returns the seeded row -> the
    // nav badge appears. (Under a forced HttpOnly cookie the browser client
    // cannot authenticate the RPC at all, so the two halves stay separate.)
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await seedUnreadNotification(userId!);

    const cookies = await context.cookies("http://localhost:3000");
    const session = cookies.find((c) => c.name.startsWith("sb-"));
    expect(session, "loginAsFreshUser should install an sb- session cookie").toBeTruthy();
    await context.addCookies([{ ...session!, httpOnly: false }]);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-badge")).toBeVisible({ timeout: 25_000 });
  });
});

// The upload affordance is a creator surface, not a generic one. These pin the
// visibility rule the product states: approved creators see it (free or paid
// plan — the plan only sets the quota), while a normal user, a pending
// applicant and a plain business account never do. Server-side gates
// (/upload, the media console, create-upload) already enforce the same
// predicate; these assertions are about not advertising a door that redirects.
test.describe("upload affordances are creator-gated", () => {
  test.describe.configure({ timeout: 90_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("plain USER sees no upload affordance in Settings or on their profile", async ({
    context,
    page,
  }) => {
    await loginAsFreshUser(context);

    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    // The "Your videos" row is the Settings door into the media console.
    await expect(page.locator(".st-row-title", { hasText: "Your videos" })).toHaveCount(0, {
      timeout: 20_000,
    });

    await page.goto("/profile", { waitUntil: "domcontentloaded" });
    // Empty posts tab: the CTA points at content, never at the uploader.
    await expect(page.locator(".pf-emptyCta")).toHaveText(/discover videos/i, { timeout: 20_000 });
    await expect(page.locator(".pf-emptyCta", { hasText: "Create a review" })).toHaveCount(0);

    // Direct URL: the media console is a creator surface, so it forwards into
    // the same funnel /upload uses.
    await page.goto("/settings/media", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/(become-creator|settings\/billing)/, { timeout: 15_000 });
    expect(page.url()).not.toMatch(/\/settings\/media/);
  });

  test("pending creator applicant stays hidden", async ({ context, page }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await seedCreatorApplication(userId!, "PENDING");

    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".st-row-title", { hasText: "Your videos" })).toHaveCount(0, {
      timeout: 20_000,
    });

    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/(become-creator|settings\/billing)/, { timeout: 15_000 });
  });

  test("plain BRAND (no approved creator application) stays hidden", async ({ context, page }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "BRAND");

    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".st-row-title", { hasText: "Your videos" })).toHaveCount(0, {
      timeout: 20_000,
    });

    await page.goto("/settings/media", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/(become-creator|settings\/billing)/, { timeout: 15_000 });
  });

  test("CREATOR on the FREE plan sees every upload affordance", async ({ context, page }) => {
    // The point of the free-vs-paid half of the rule: capability is what gates
    // the button, and a creator who has not subscribed still has it.
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "CREATOR");

    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".st-row-title", { hasText: "Your videos" })).toHaveCount(1, {
      timeout: 20_000,
    });

    await page.goto("/profile", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".pf-emptyCta")).toHaveText(/create a review/i, { timeout: 20_000 });

    await page.goto("/settings/media", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/settings\/media/, { timeout: 15_000 });
    await expect(page.locator("button", { hasText: "Upload a video" })).toBeVisible({
      timeout: 20_000,
    });
  });
});
