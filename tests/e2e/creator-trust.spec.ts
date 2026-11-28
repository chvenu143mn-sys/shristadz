import { expect, test } from "@playwright/test";
import { cleanupE2eUser, lastE2eUserId, loginAsFreshUser, setUserRole } from "./helpers";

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

// The trust page is a creator surface: it reads the creator's own allowance
// from `upload_block_reason` (through GET /api/me/creator-status), so it is
// meaningless before the four creator-trust migrations are applied. The
// assertions below are written against the post-migration contract, like the
// other creator specs assume their tables exist.
test.describe("Creator trust surface", () => {
  test.describe.configure({ timeout: 90_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("CREATOR sees the Settings row and /settings/creator renders the allowance", async ({
    context,
    page,
    request,
  }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "CREATOR");

    // The Settings row lives in the account section, next to "Your videos", and
    // is gated on the same capability state that opens /upload. Rows with an
    // href are <button className="st-row"> that router.push (not anchors).
    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    const row = page.locator(".st-row", { hasText: "Creator trust" });
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    await expect(row.locator(".st-row-title")).toHaveText("Creator trust");

    // The API the page reads: a fresh FREE creator has the plan limit, nothing
    // used today or this month, and the published thresholds.
    const res = await cookieRequest(context, request, "get", "/api/me/creator-status");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.allowance).not.toBeNull();
    expect(body.allowance.monthly).toMatchObject({ used: 0, limit: 4, remaining: 4 });
    expect(body.allowance.daily.limit).toBe(20);
    expect(body.allowance.approvalsSinceStrike).toBe(0);
    expect(body.allowance.liveStrikes).toBe(0);
    expect(body.thresholds).toEqual({
      approvals: 10,
      strikeWindowDays: 90,
      strikesBeforeHold: 3,
    });

    // The page renders the sections from that payload.
    await page.goto("/settings/creator", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".st-topbar-title")).toHaveText("Creator trust", {
      timeout: 20_000,
    });
    await expect(page.locator(".st-section-head", { hasText: "Auto-publish" })).toHaveCount(1);
    await expect(
      page.locator(".st-section-head", { hasText: "Upload allowance" })
    ).toHaveCount(1);
    await expect(page.locator(".st-section-head", { hasText: "Strikes" })).toHaveCount(1);
    await expect(page.getByText("0 of 4 this month")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("0 of 20 today")).toBeVisible();
    await expect(page.getByText("0 live strikes in the last 90 days")).toBeVisible();
    // A creator with no moderation history is told so, instead of being shown
    // "0 of 10" as if they had failed a review.
    await expect(page.getByText("No moderation history yet.")).toBeVisible();
  });

  test("plain USER has no Settings row and is bounced from the route", async ({
    context,
    page,
    request,
  }) => {
    await loginAsFreshUser(context);

    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    // Wait for the account section to render before asserting absence, so the
    // count is not a race against the settings data fetch.
    await expect(page.locator(".st-row-title", { hasText: "Your videos" })).toHaveCount(0, {
      timeout: 20_000,
    });
    await expect(page.locator('a[href="/settings/creator"]')).toHaveCount(0);
    await expect(page.locator(".st-row-title", { hasText: "Creator trust" })).toHaveCount(0);

    // Direct URL hits the same canonical capability redirect /upload uses.
    await page.goto("/settings/creator", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/(become-creator|settings\/billing)/, { timeout: 15_000 });
    expect(page.url()).not.toMatch(/\/settings\/creator/);

    // The API itself still answers (it is a read of the caller's own state),
    // but the page never renders for this account.
    const res = await cookieRequest(context, request, "get", "/api/me/creator-status");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(typeof body.allowance.monthly.limit).toBe("number");
  });
});
