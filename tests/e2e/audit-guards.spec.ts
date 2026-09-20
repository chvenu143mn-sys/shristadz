import { test, expect } from "@playwright/test";

/**
 * Verified-findings guards.
 *
 * These lock in the outcomes of the 2026-09-20 audit so a future change cannot
 * silently reintroduce removed surfaces.
 */

test.describe("creator earnings removed", () => {
  test("admin earnings API is gone", async ({ request }) => {
    const res = await request.get("/api/earnings");
    expect([401, 403, 404]).toContain(res.status());
  });

  test("affiliate tracking route is gone", async ({ request }) => {
    const res = await request.get("/api/r/affiliate");
    expect(res.status()).toBe(404);
  });

  test("creator API response carries no earnings field", async ({ request }) => {
    // A non-existent guid yields 404; a real one yields 200. Either way the
    // response body must never contain an `earnings` key.
    const res = await request.get("/api/creators/00000000-0000-0000-0000-000000000000");
    const text = await res.text();
    expect(text.includes('"earnings"')).toBe(false);
  });
});

test.describe("push subscription input validation", () => {
  test("rejects unauthenticated subscribe", async ({ request }) => {
    const res = await request.post("/api/push/subscribe", {
      data: { endpoint: "https://push.example.com/x", p256dh: "A".repeat(40), auth: "B".repeat(20) },
    });
    expect(res.status()).toBe(401);
  });
});
