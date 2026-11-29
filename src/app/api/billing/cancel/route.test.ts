import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  subscription: {
    plan: "PRO",
    status: "ACTIVE",
    startedAt: "2026-09-01T00:00:00.000Z",
    renewsAt: "2026-10-01T00:00:00.000Z",
    providerRef: "sub_L5xQRjmOL2UZdK" as string | null,
  },
  idemKeys: [] as (string | null)[],
  cancelCalls: [] as string[],
}));

vi.mock("@/lib/session", () => ({ getCurrentUser: async () => mocks.user }));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "1.2.3.4",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: (_ms: number, msg: string) =>
    new Response(JSON.stringify({ error: { message: msg } }), { status: 429 }),
  BILLING_CANCEL: { limit: 5, windowMs: 60_000 },
}));

vi.mock("@/lib/security-log", () => ({ logSecurityEvent: async () => {} }));

vi.mock("@/lib/razorpay", () => ({
  getUserSubscriptionStatus: async () => ({
    planStatus: mocks.subscription.status,
    plan: mocks.subscription.plan,
    planRef: mocks.subscription.providerRef,
    pendingSubscriptionId: null,
    pendingPlanId: null,
    pendingSinceAt: null,
  }),
}));

vi.mock("@/lib/entitlements", async () => {
  const actual = await vi.importActual<typeof import("@/lib/entitlements/types")>("@/lib/entitlements/types");
  return {
    getSubscription: async () => mocks.subscription,
    isPlanId: actual.isPlanId,
  };
});

function post(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/billing/cancel", {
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
    startedAt: "2026-09-01T00:00:00.000Z",
    renewsAt: "2026-10-01T00:00:00.000Z",
    providerRef: "sub_L5xQRjmOL2UZdK",
  };
  mocks.idemKeys = [];
  mocks.cancelCalls = [];
  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_key");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "test_secret");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: { headers?: Record<string, string> }) => {
      const u = String(url);
      if (u.includes("/cancel")) {
        mocks.cancelCalls.push(u);
        mocks.idemKeys.push(init?.headers?.["X-Razorpay-Idempotency-Key"] ?? null);
      }
      return { ok: true, json: async () => ({ id: "sub_x", status: "cancelled" }) };
    })
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function postRaw(raw: string) {
  return POST(
    new Request("http://localhost/api/billing/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw,
    })
  );
}

// `request.json()` can resolve to null/[]/"text"; the route used to read
// `body.cancelAtPeriodEnd` straight off it, so a malformed body was a 500.
describe("POST /api/billing/cancel  -  body contract (M-2)", () => {
  it("rejects a JSON body that is not an object with a 400", async () => {
    for (const raw of ["null", "[]", '"x"', "7"]) {
      const res = await postRaw(raw);
      expect(res.status).toBe(400);
    }
    expect(mocks.cancelCalls).toHaveLength(0);
  });

  it("rejects a non-boolean cancelAtPeriodEnd instead of coercing it", async () => {
    const res = await post({ cancelAtPeriodEnd: "no" });
    expect(res.status).toBe(400);
    expect(mocks.cancelCalls).toHaveLength(0);
  });

  it("still accepts an absent cancelAtPeriodEnd as the period-end default", async () => {
    const res = await postRaw("{}");
    expect(res.status).toBe(200);
    expect(mocks.cancelCalls).toHaveLength(1);
  });
});

// The key was `cancel_<user>_<epochSeconds>`: a double-click one second apart
// produced two DIFFERENT keys, so Razorpay treated the second call as new work.
// The key must be stable for a given subscription + cancel mode.
describe("POST /api/billing/cancel  -  idempotency (F10)", () => {
  it("sends the same idempotency key when cancel is retried", async () => {
    await post({ cancelAtPeriodEnd: true });
    await post({ cancelAtPeriodEnd: true });
    expect(mocks.idemKeys).toHaveLength(2);
    expect(mocks.idemKeys[0]).toBeTruthy();
    expect(mocks.idemKeys[1]).toBe(mocks.idemKeys[0]);
  });

  it("uses a distinct key for an immediate cancel", async () => {
    await post({ cancelAtPeriodEnd: true });
    await post({ cancelAtPeriodEnd: false });
    expect(mocks.idemKeys[0]).not.toBe(mocks.idemKeys[1]);
  });

  it("keys on the subscription, so it differs per subscriber", async () => {
    await post({ cancelAtPeriodEnd: true });
    mocks.subscription = { ...mocks.subscription, providerRef: "sub_OTHERsub12345" };
    await post({ cancelAtPeriodEnd: true });
    expect(mocks.idemKeys[0]).not.toBe(mocks.idemKeys[1]);
  });
});