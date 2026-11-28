import { expect, test } from "@playwright/test";
import {
  loginAsFreshUser,
  cleanupE2eUser,
  lastE2eUserId,
  setUserRole,
  seedUnreadNotification,
  seedCreatorApplication,
  service,
} from "./helpers";

/** Cookie-authenticated call to a Next API route (deals.spec pattern). */
async function cookieRequest(
  context: import("@playwright/test").BrowserContext,
  request: import("@playwright/test").APIRequestContext,
  method: "get" | "post",
  path: string,
  data?: unknown
) {
  const cookies = await context.cookies();
  const authCookie = cookies.find((c) => c.name.includes("auth-token"));
  const opts: { headers: Record<string, string>; data?: unknown } = {
    headers: { cookie: authCookie ? `${authCookie.name}=${authCookie.value}` : "" },
  };
  if (data !== undefined) opts.data = data;
  return method === "get" ? request.get(path, opts) : request.post(path, opts);
}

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
    // Four text links plus the Deals CTA (`.sh-nav-cta`, not `.sh-nav-link`) fill
    // the five slots. This read 5 before the CTA swap and was never updated;
    // BottomNav.test.tsx asserts the same 4.
    await expect(page.locator(".sh-nav-link")).toHaveCount(4);
    await expect(page.locator(".sh-nav-li")).toHaveCount(5);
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
    // Give it the same 15s budget as the nav-CTA checks above: dev-mode client
    // compilation can exceed Playwright's 5s default here (probe: the element
    // is present and the assertion passes when given time).
    await expect(page.locator('.sh-sidenav a[href="/deals"]')).toHaveCount(1, { timeout: 15_000 });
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
    // CREATOR gets the same Deals button and still reaches /upload
    await expect(page.locator('.sh-sidenav a[href="/deals"]')).toHaveCount(1, { timeout: 15_000 });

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

// Account-level refusals answered by create-upload's allowance pre-check
// (`upload_block_reason`), asserted on the JSON body rather than rendered copy:
// the code is the contract the uploader switches on, and the message's date is
// locale-formatted. Both cases are checked BEFORE any Bunny call, so the
// refusals are the route's own answer, not a downstream failure.
test.describe("create-upload account-level refusals", () => {
  test.describe.configure({ timeout: 90_000 });

  test.afterEach(async () => {
    // The three creator-trust tables have no FK/cascade, so cleanupE2eUser
    // cannot reach them; delete our own hold rows first, while the id is still
    // readable.
    const userId = lastE2eUserId();
    if (userId) {
      const { error } = await service().from("CreatorUploadHold").delete().eq("creatorId", userId);
      if (error) console.error(`[cleanup] CreatorUploadHold (${userId}): ${error.message}`);
    }
    await cleanupE2eUser();
  });

  test("a SUSPENDED account is refused with ACCOUNT_SUSPENDED", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();

    const { error } = await service().from("User").update({ role: "SUSPENDED" }).eq("id", userId!);
    if (error) throw new Error(`setUserRole SUSPENDED failed: ${error.message}`);

    const res = await cookieRequest(context, request, "post", "/api/videos/create-upload", {
      title: "E2E suspended upload",
      fileType: "video/mp4",
      fileSize: 1024 * 1024,
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body?.error?.code).toBe("ACCOUNT_SUSPENDED");
    expect(body?.error?.message).toMatch(/account is suspended/i);
  });

  test("an ADMIN hold is refused with UPLOAD_HOLD naming the end date", async ({
    context,
    request,
  }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "CREATOR");

    const endsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const { error } = await service().from("CreatorUploadHold").insert({
      // @ts-expect-error no Database generic, so column keys are not checked
      creatorId: userId,
      endsAt,
      source: "ADMIN",
      reason: "E2E admin hold",
    });
    if (error) throw new Error(`CreatorUploadHold insert failed: ${error.message}`);

    const res = await cookieRequest(context, request, "post", "/api/videos/create-upload", {
      title: "E2E held upload",
      fileType: "video/mp4",
      fileSize: 1024 * 1024,
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body?.error?.code).toBe("UPLOAD_HOLD");
    expect(body?.error?.message).toMatch(/^Uploads are paused until .+\.$/);
  });
});

