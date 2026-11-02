import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole, seedBrandProfile, service, accessTokenFrom, ensureDealCategory } from "./helpers";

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
    // FK-ordered fixture teardown (Deal -> BrandProfile -> user). The Deal and
    // BrandProfile deletes are explicit (not left to on-delete cascade) and every
    // { error } is checked — a silent failure here would leave a fixture row that
    // later runs of the RLS title/count assertions would trip over.
    const userId = lastE2eUserId();
    const errors: string[] = [];
    if (userId) {
      try {
        const svc = service();
        const { error: dealError } = await svc.from("Deal").delete().eq("brandId", userId);
        if (dealError) errors.push(`Deal (brandId=${userId}): ${dealError.message}`);
        const { error: profileError } = await svc.from("BrandProfile").delete().eq("userId", userId);
        if (profileError) errors.push(`BrandProfile (userId=${userId}): ${profileError.message}`);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
    await cleanupE2eUser();
    if (errors.length) throw new Error(`[deals cleanup] ${errors.length} error(s):\n- ${errors.join("\n- ")}`);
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
    await seedBrandProfile(userId!);

    // SP1 §14: deals are a paid-plan feature (planEntitlements("FREE").dealLimit
    // is 0), so a FREE brand is answered 403 DEAL_PLAN_REQUIRED before any deal
    // row is written — pinned by src/app/api/deals/new/route.test.ts. This fixture
    // therefore has to be a *paying* brand, or the 201 below can never happen.
    const { error: planErr } = await service()
      .from("User")
      .update({ plan: "PRO", planStatus: "ACTIVE", planRef: "sub_e2e_deals" })
      .eq("id", userId!);
    expect(planErr).toBeNull();
    await ensureDealCategory();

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

  test("brand without a complete profile gets 403 BRAND_PROFILE_INCOMPLETE", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "BRAND");

    const cookies = await context.cookies();
    const authCookie = cookies.find((c) => c.name.includes("auth-token"));
    const res = await request.post("/api/deals/new", {
      data: { title: "No profile deal", url: "https://www.amazon.in/dp/B0NOPROF1" },
      headers: {
        cookie: authCookie ? `${authCookie.name}=${authCookie.value}` : "",
        "x-real-ip": uniqueIp(),
      },
    });
    expect(res.status()).toBe(403);
    expect((await res.json()).code).toBe("BRAND_PROFILE_INCOMPLETE");
  });

  test("direct REST insert without a complete profile is rejected by RLS", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId();
    expect(uid).toBeTruthy();
    const token = await accessTokenFrom(context);
    const res = await request.post(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/Deal`, {
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      data: { "brandId": uid!, "createdBy": uid!, title: "RLS bypass attempt",
              url: "https://www.amazon.in/dp/B0RLSTEST", status: "PENDING_REVIEW" },
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    // Scoped to the fixture identity too, so a leaked row from any other run
    // can never satisfy/fail this count.
    const { count, error: countError } = await service()
      .from("Deal").select("id", { count: "exact", head: true })
      .eq("title", "RLS bypass attempt").eq("brandId", uid!);
    if (countError) throw new Error(`Deal count check failed: ${countError.message}`);
    expect(count).toBe(0);
  });

  test("direct REST insert with a complete profile but non-BRAND role is rejected by RLS", async ({ context, request }) => {
    // Final-review I1: profile alone must not unlock REST inserts — 202610060004
    // adds the role='BRAND' half of §14's gate, closing the two-call bypass
    // (self-create BrandProfile, then insert a Deal) that 003 alone left open.
    await loginAsFreshUser(context);
    const uid = lastE2eUserId();
    expect(uid).toBeTruthy();
    await seedBrandProfile(uid!);
    const token = await accessTokenFrom(context);
    const res = await request.post(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/Deal`, {
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      data: { "brandId": uid!, "createdBy": uid!, title: "Role gate bypass attempt",
              url: "https://www.amazon.in/dp/B0ROLETEST", status: "PENDING_REVIEW" },
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    const { count, error: countError } = await service()
      .from("Deal").select("id", { count: "exact", head: true })
      .eq("title", "Role gate bypass attempt").eq("brandId", uid!);
    if (countError) throw new Error(`Deal count check failed: ${countError.message}`);
    expect(count).toBe(0);
  });
});
