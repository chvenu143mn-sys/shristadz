import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole } from "./helpers";

// The POST /api/deals/new limiter is keyed by ipKey(request), which trusts
// x-real-ip first. Every suite run in this shared tree (including parallel
// sessions) drains the real-IP hourly bucket, so tests must mint a unique
// per-invocation key or they inherit everyone else's consumption (observed:
// 429 instead of 403/201 after repeated runs). Verified honored: 10 passes
// then 429 at request 11 on one value, fresh passes on the next.
function uniqueIp(): string {
  const t = Date.now();
  return `10.${(t >>> 24) & 255}.${(t >>> 16) & 255}.${t & 255}`;
}

test.describe("Deals", () => {
  test.describe.configure({ timeout: 60_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("guest sees /deals with empty or grid state", async ({ page }) => {
    await page.goto("/deals", { waitUntil: "domcontentloaded" });
    await expect(page.locator("h1.sr-only")).toHaveText("Deals");
    const empty = page.locator(".dl-empty");
    const grid = page.locator(".dl-grid");
    await expect(empty.or(grid).first()).toBeVisible({ timeout: 15_000 });
  });

  test("guest POST to brand endpoint is rejected", async ({ request }) => {
    const res = await request.post("/api/deals/new", {
      data: { title: "Should not work", url: "https://www.amazon.in/dp/B0X" },
      headers: { "x-real-ip": uniqueIp() },
    });
    expect(res.status()).toBe(401);
  });

  test("authenticated non-brand gets 403 on brand endpoint", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const cookies = await context.cookies();
    const authCookie = cookies.find((c) => c.name.includes("auth-token"));
    const res = await request.post("/api/deals/new", {
      data: { title: "Regular user deal", url: "https://www.amazon.in/dp/B0X" },
      headers: {
        cookie: authCookie ? `${authCookie.name}=${authCookie.value}` : "",
        "x-real-ip": uniqueIp(),
      },
    });
    expect(res.status()).toBe(403);
  });

  test("tap on unknown deal returns 404 and rate-limits after repeated calls", async ({ request }) => {
    test.setTimeout(100_000);
    // The store is a FIXED-window limiter keyed per wall-clock minute
    // (RedisRESTStore: rl:{bucketStart}:{key}), so a loop that straddles a
    // minute boundary splits across two buckets and never reaches the limit.
    // Align to the start of a fresh minute first: the previous minute's key
    // is structurally dead, so counts start at zero, then burst well inside
    // one window. Non-429 responses prove the unknown-id 404; the tail of the
    // burst proves the DEAL_TAP limit engages.
    const msIntoMinute = Date.now() % 60_000;
    if (msIntoMinute > 0) {
      await new Promise((r) => setTimeout(r, 60_000 - msIntoMinute + 300));
    }
    const results = await Promise.all(
      Array.from({ length: 25 }, () => request.post("/api/deals/nope-nope/tap"))
    );
    const statuses = results.map((r) => r.status());
    expect(statuses).toContain(404);
    expect(statuses).toContain(429);
  });

  test("BRAND user can post a deal that lands in PENDING_REVIEW", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "BRAND");

    const cookies = await context.cookies();
    const authCookie = cookies.find((c) => c.name.includes("auth-token"));
    const res = await request.post("/api/deals/new", {
      data: {
        title: "E2E deal title",
        url: "https://www.amazon.in/dp/B0E2ETEST",
        status: "ACTIVE",
        mrp: 999,
        salePrice: 499,
      },
      headers: {
        cookie: authCookie ? `${authCookie.name}=${authCookie.value}` : "",
        "x-real-ip": uniqueIp(),
      },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.deal.status).toBe("PENDING_REVIEW");
  });
});
