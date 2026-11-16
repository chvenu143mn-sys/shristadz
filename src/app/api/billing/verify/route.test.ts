import { createHmac } from "crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const SECRET = "rzp_test_secret";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  gate: { ok: true } as { ok: true } | { ok: false; code: string; message: string },
  dbStatus: {
    pendingSubscriptionId: null as string | null,
    planStatus: "NONE" as string,
    planRef: null as string | null,
  },
  userByRef: null as null | { userId: string },
  config: {
    plan: "PRO",
    amountPaise: 39900,
    currency: "INR",
    cycle: "monthly",
  } as { plan: string; amountPaise: number; currency: string; cycle: string },
  applied: [] as Record<string, unknown>[],
  logged: [] as { type: string; key: string; detail: Record<string, unknown> }[],
  pendingUpdates: [] as Record<string, unknown>[],
  cancelCalls: [] as string[],
  sub: null as null | Record<string, unknown>,
  fetchStatus: 200,
}));

vi.mock("@/lib/session", () => ({ getCurrentUser: async () => mocks.user }));

vi.mock("@/lib/billing-gate", () => ({ gateBillingPurchase: async () => mocks.gate }));

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: (_ms: number, msg: string) =>
    new Response(JSON.stringify({ error: { message: msg } }), { status: 429 }),
  BILLING_VERIFY: { limit: 5, windowMs: 60_000 },
}));

vi.mock("@/lib/security-log", () => ({
  logSecurityEvent: async (
    type: string,
    _scope: string,
    key: string,
    detail: Record<string, unknown>
  ) => {
    mocks.logged.push({ type, key, detail });
  },
}));

vi.mock("@/lib/subscriptions", () => ({
  applyPlanEvent: async (input: Record<string, unknown>) => {
    mocks.applied.push(input);
  },
  configForPlan: () => mocks.config,
  findUserByPlanRef: async () => mocks.userByRef,
}));

vi.mock("@/lib/razorpay", () => ({
  getUserSubscriptionStatus: async () => mocks.dbStatus,
  cancelSubscriptionAtCycleEnd: async (subscriptionId: string) => {
    mocks.cancelCalls.push(subscriptionId);
    return true;
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: (row: Record<string, unknown>) => {
        mocks.pendingUpdates.push(row);
        return { eq: () => ({ eq: async () => ({ error: null }) }) };
      },
    }),
  }),
}));

function sign(paymentId: string, subscriptionId: string): string {
  return createHmac("sha256", SECRET).update(`${paymentId}|${subscriptionId}`, "utf8").digest("hex");
}

function post(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/billing/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  mocks.user = { id: "u1" };
  mocks.gate = { ok: true };
  mocks.dbStatus = { pendingSubscriptionId: "sub_abc", planStatus: "NONE", planRef: null };
  mocks.userByRef = null;
  mocks.config = { plan: "PRO", amountPaise: 39900, currency: "INR", cycle: "monthly" };
  mocks.applied = [];
  mocks.logged = [];
  mocks.pendingUpdates = [];
  mocks.cancelCalls = [];
  mocks.fetchStatus = 200;
  mocks.sub = {
    id: "sub_abc",
    status: "authenticated",
    plan_id: "plan_SILVER_M",
    notes: { getnayi_user_id: "u1" },
  };

  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_key");
  vi.stubEnv("RAZORPAY_KEY_SECRET", SECRET);

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: mocks.fetchStatus === 200,
      status: mocks.fetchStatus,
      json: async () => mocks.sub,
    }))
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/billing/verify  -  subscription id format (F11)", () => {
  // Every real Razorpay subscription id is `sub_` + 12 alphanumerics, so it
  // always contains an underscore. The path-injection guard used the class
  // [a-zA-Z0-9-], which excludes "_", so it rejected every genuine id with
  // 400 before the signature was ever checked. The in-app checkout modal was
  // broken in production; only the webhook path still activated plans.
  const REAL_SUB = "sub_L5xQRjmOL2UZdK";

  it("accepts a real Razorpay subscription id", async () => {
    mocks.sub = {
      id: REAL_SUB,
      status: "authenticated",
      plan_id: "plan_SILVER_M",
      notes: { getnayi_user_id: "u1" },
    };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: REAL_SUB,
      razorpay_signature: sign("pay_1", REAL_SUB),
    });
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });

  it("still rejects an id carrying a path separator", async () => {
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc/../../admin",
      razorpay_signature: "0".repeat(64),
    });
    expect(res.status).toBe(400);
    expect(mocks.applied).toHaveLength(0);
  });
});

describe("POST /api/billing/verify (subscriptions v2)", () => {
  it("activates when the signature matches and the subscription is confirmed", async () => {
    mocks.sub = {
      id: "sub_abc",
      status: "active",
      plan_id: "plan_SILVER_M",
      notes: { getnayi_user_id: "u1" },
    };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true, activated: true, subscriptionStatus: "active" });
    expect(mocks.applied).toHaveLength(1);
    expect(mocks.applied[0]).toMatchObject({
      userId: "u1",
      event: "ACTIVATED",
      toStatus: "ACTIVE",
      providerRef: "sub_abc",
    });
    expect(mocks.pendingUpdates).toHaveLength(1);
  });

  it("does not activate while the UPI mandate is pending (authenticated)", async () => {
    // A subscription in `authenticated` has approved the mandate but the first
    // charge is not yet captured. Granting ACTIVE here would hand the customer
    // a paid tier for free if the charge later fails — activation is the
    // webhook's job once the charge lands.
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      ok: true,
      activated: false,
      subscriptionStatus: "authenticated",
      message: "Payment confirmed but activation is pending",
    });
    expect(mocks.applied).toHaveLength(0);
    expect(mocks.pendingUpdates).toHaveLength(0);
  });

  it("rejects a bad signature with 401 and never touches the database", async () => {
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: "0".repeat(64),
    });
    expect(res.status).toBe(401);
    expect(mocks.applied).toHaveLength(0);
    expect(mocks.pendingUpdates).toHaveLength(0);
    expect(mocks.logged.some((l) => l.type === "webhook_signature_invalid")).toBe(true);
  });

  it("403s when the session owns neither the pending row, the notes, nor the planRef", async () => {
    mocks.dbStatus = { pendingSubscriptionId: null, planStatus: "NONE", planRef: null };
    mocks.sub = {
      id: "sub_abc",
      status: "authenticated",
      plan_id: "plan_SILVER_M",
      notes: { getnayi_user_id: "someone_else" },
    };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(403);
    expect(mocks.applied).toHaveLength(0);
    expect(mocks.logged.some((l) => l.detail.reason === "verify_owner_mismatch")).toBe(true);
  });

  it("403s even when this session's pending row AND notes match a bound subscription", async () => {
    // Confused-deputy guard: the subscription is already bound to another user.
    // Neither a matching pending row nor matching notes may override that  - 
    // pendingSubscriptionId and notes are server-written only (no UPDATE policy
    // on "User" for authenticated, and checkout writes notes), but the
    // authoritative planRef binding must still win.
    mocks.userByRef = { userId: "victim" };
    mocks.dbStatus = { pendingSubscriptionId: "sub_abc", planStatus: "NONE", planRef: null };
    mocks.sub = {
      id: "sub_abc",
      status: "authenticated",
      plan_id: "plan_SILVER_M",
      notes: { getnayi_user_id: "u1" },
    };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(403);
    expect(mocks.applied).toHaveLength(0);
    expect(mocks.pendingUpdates).toHaveLength(0);
  });

  it("skips applyPlanEvent when the webhook already bound this subscription", async () => {
    mocks.dbStatus = { pendingSubscriptionId: null, planStatus: "NONE", planRef: null };
    mocks.userByRef = { userId: "u1" };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(mocks.applied).toHaveLength(0);
  });

  it("400s for a subscription that is not confirmed yet (status created)", async () => {
    mocks.sub = {
      id: "sub_abc",
      status: "created",
      plan_id: "plan_SILVER_M",
      notes: { getnayi_user_id: "u1" },
    };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("NOT_CONFIRMED");
    expect(mocks.applied).toHaveLength(0);
  });

  it("cancels the previous active subscription at cycle end when switching plans", async () => {
    mocks.sub = {
      id: "sub_abc",
      status: "active",
      plan_id: "plan_SILVER_M",
      notes: { getnayi_user_id: "u1" },
    };
    mocks.dbStatus = {
      pendingSubscriptionId: "sub_abc",
      planStatus: "ACTIVE",
      planRef: "sub_previous_plan",
    };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.activated).toBe(true);
    expect(mocks.cancelCalls).toEqual(["sub_previous_plan"]);
    expect(mocks.applied).toHaveLength(1);
  });

  it("never cancels anything when the active planRef is this same subscription", async () => {
    mocks.dbStatus = {
      pendingSubscriptionId: null,
      planStatus: "ACTIVE",
      planRef: "sub_abc",
    };
    mocks.userByRef = { userId: "u1" };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(200);
    expect(mocks.cancelCalls).toEqual([]);
  });
});

// BUG-002 (2026-11-01 billing QA): applyPlanEvent ran with no approval check, so
// an unapproved buyer who reached this endpoint ended up `plan=PRO,
// planStatus=ACTIVE`  -  and gateVideoUpload still refused every upload, because
// it checks approval BEFORE quota. A paid plan the holder cannot use is worse
// than a refused checkout, so the gate that BUG-001 puts in front of the money
// must also stand in front of activation.
describe("POST /api/billing/verify (creator approval gate)", () => {
  it("refuses to activate a plan for an account the gate does not admit", async () => {
    mocks.gate = {
      ok: false,
      code: "CREATOR_APPROVAL_REQUIRED",
      message: "Only approved creators can buy a creator plan.",
    };

    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("CREATOR_APPROVAL_REQUIRED");
    expect(mocks.applied).toHaveLength(0);
    expect(mocks.pendingUpdates).toHaveLength(0);
    // Audited, so the refusal is recoverable rather than a silent dead end.
    expect(mocks.logged.some((l) => l.type === "plan_transition_rejected")).toBe(true);
  });

  it("activates normally for an account the gate admits", async () => {
    mocks.sub = {
      id: "sub_abc",
      status: "active",
      plan_id: "plan_SILVER_M",
      notes: { getnayi_user_id: "u1" },
    };
    const res = await post({
      razorpay_payment_id: "pay_1",
      razorpay_subscription_id: "sub_abc",
      razorpay_signature: sign("pay_1", "sub_abc"),
    });
    expect(res.status).toBe(200);
    expect(mocks.applied).toHaveLength(1);
  });
});
