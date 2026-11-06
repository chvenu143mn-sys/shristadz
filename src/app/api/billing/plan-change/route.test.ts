import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  subscription: {
    plan: "PRO",
    status: "ACTIVE",
    startedAt: "2026-01-01T00:00:00.000Z" as string | null,
    renewsAt: "2027-01-01T00:00:00.000Z" as string | null,
    providerRef: "sub_L5xQRjmOL2UZdK" as string | null,
  },
  resolveCalls: [] as { planId: string; cycle?: string }[],
  resolveResult: null as null | { razorpayPlanId: string },
  fetchCalls: [] as { url: string; method: string; body: Record<string, unknown> }[],
}));

vi.mock("@/lib/session", () => ({ getCurrentUser: async () => mocks.user }));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "1.2.3.4",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: (_ms: number, msg: string) =>
    new Response(JSON.stringify({ error: { message: msg } }), { status: 429 }),
  BILLING_PLAN_CHANGE: { limit: 3, windowMs: 60_000 },
}));

vi.mock("@/lib/security-log", () => ({ logSecurityEvent: async () => {} }));

vi.mock("@/lib/razorpay", () => ({
  getUserSubscriptionStatus: async () => ({ planStatus: "ACTIVE", planRef: mocks.subscription.providerRef, plan: mocks.subscription.plan }),
  resolveRazorpayPlan: (planId: string, cycle?: string) => {
    mocks.resolveCalls.push({ planId, cycle });
    return mocks.resolveResult;
  },
}));

vi.mock("@/lib/entitlements", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlements/types")>("@/lib/entitlements/types");
  return {
    getSubscription: async () => mocks.subscription,
    isPlanId: actual.isPlanId,
  };
});

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }),
  }),
}));

function post(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/billing/plan-change", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  mocks.user = { id: "u1" };
  mocks.subscription = {
    plan: "PRO",
    status: "ACTIVE",
    startedAt: "2026-01-01T00:00:00.000Z",
    renewsAt: "2027-01-01T00:00:00.000Z",
    providerRef: "sub_L5xQRjmOL2UZdK",
  };
  mocks.resolveCalls = [];
  mocks.resolveResult = { razorpayPlanId: "plan_GOLD_Y" };
  mocks.fetchCalls = [];
  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_key");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "test_secret");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: { method?: string; body?: string }) => {
      mocks.fetchCalls.push({
        url: String(url),
        method: String(init?.method ?? ""),
        body: JSON.parse(String(init?.body)),
      });
      return { ok: true, json: async () => ({ id: "sub_x" }) };
    })
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// resolveRazorpayPlan(planId) with no cycle returned the FIRST catalog match,
// which is monthly. An annual subscriber was silently moved onto the monthly
// plan id on every change.
describe("POST /api/billing/plan-change  -  billing cycle (F6)", () => {
  it("resolves the target plan on the subscriber's annual cycle", async () => {
    const res = await post({ toPlanId: "GOLD" });
    expect(res.status).toBe(200);
    expect(mocks.resolveCalls).toContainEqual({ planId: "GOLD", cycle: "annual" });
    expect(mocks.fetchCalls[0].body.plan_id).toBe("plan_GOLD_Y");
  });

  it("resolves the target plan on the subscriber's monthly cycle", async () => {
    mocks.subscription = {
      ...mocks.subscription,
      startedAt: "2026-09-01T00:00:00.000Z",
      renewsAt: "2026-10-01T00:00:00.000Z",
    };
    mocks.resolveResult = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ toPlanId: "GOLD" });
    expect(res.status).toBe(200);
    expect(mocks.resolveCalls).toContainEqual({ planId: "GOLD", cycle: "monthly" });
    expect(mocks.fetchCalls[0].body.plan_id).toBe("plan_GOLD_M");
  });

  it("404s rather than switching a subscriber onto a cycle they never bought", async () => {
    // Only monthly GOLD exists; an annual subscriber must not be moved to it.
    mocks.resolveResult = null;
    const res = await post({ toPlanId: "GOLD" });
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("PLAN_UNAVAILABLE");
    expect(mocks.fetchCalls).toHaveLength(0);
  });

  it("falls back to monthly when the subscriber has no recorded period", async () => {
    mocks.subscription = { ...mocks.subscription, startedAt: null, renewsAt: null };
    mocks.resolveResult = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ toPlanId: "GOLD" });
    expect(res.status).toBe(200);
    expect(mocks.resolveCalls).toContainEqual({ planId: "GOLD", cycle: "monthly" });
  });
});

// Razorpay's subscription update endpoint is PATCH /v1/subscriptions/:id with
// only updatable fields (plan_id, quantity, remaining_count, schedule_change_at)
// in the body. A POST or extra fields (e.g. notes) returns 404/400 — this was
// a live defect reproduced on staging (release blocker, fixed here).
describe("POST /api/billing/plan-change  -  Razorpay API contract (release)", () => {
  it("calls PATCH /v1/subscriptions/{ref} with plan_id only", async () => {
    const res = await post({ toPlanId: "GOLD" });
    expect(res.status).toBe(200);
    expect(mocks.fetchCalls).toHaveLength(1);
    const call = mocks.fetchCalls[0];
    expect(call.method).toBe("PATCH");
    expect(call.url).toBe("https://api.razorpay.com/v1/subscriptions/sub_L5xQRjmOL2UZdK");
    expect(call.body).toEqual({ plan_id: "plan_GOLD_Y" });
  });

  it("never sends notes or user-derived fields to Razorpay", async () => {
    await post({ toPlanId: "GOLD" });
    expect(mocks.fetchCalls[0].body).not.toHaveProperty("notes");
    expect(mocks.fetchCalls[0].body).not.toHaveProperty("getnayi_user_id");
  });
});

// Upgrades and downgrades used to take an identical path. Razorpay applies a
// plan_id change immediately by default, so a "downgrade" silently stripped a
// paying customer's entitlements mid-period  -  the same class of bug as
// revoking access on a cancel-at-cycle-end. Scheduling it for cycle end would
// need `change_at_cycle_end`, whose semantics could not be confirmed from
// source, so refuse instead  -  consistent with /api/billing/checkout, which
// already refuses a downgrade while ACTIVE.
describe("POST /api/billing/plan-change  -  downgrade is refused (F6)", () => {
  it("refuses to downgrade an active subscriber and never calls Razorpay", async () => {
    mocks.subscription = {
      ...mocks.subscription,
      plan: "GOLD",
      startedAt: "2026-09-01T00:00:00.000Z",
      renewsAt: "2026-10-01T00:00:00.000Z",
    };
    const res = await post({ toPlanId: "PRO" });
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error.code).toBe("DOWNGRADE_NOT_ALLOWED");
    expect(mocks.fetchCalls).toHaveLength(0);
    expect(mocks.resolveCalls).toHaveLength(0);
  });

  it("still allows an upgrade", async () => {
    const res = await post({ toPlanId: "GOLD" });
    expect(res.status).toBe(200);
    expect(mocks.fetchCalls).toHaveLength(1);
  });

  it("treats an unknown current plan as not a downgrade", async () => {
    mocks.subscription = { ...mocks.subscription, plan: "Mystery" };
    const res = await post({ toPlanId: "PRO" });
    expect(res.status).toBe(200);
  });
});