import { createHmac } from "crypto";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const SECRET = "test_webhook_secret";

const mocks = vi.hoisted(() => ({
  claim: true,
  applied: [] as Record<string, unknown>[],
  settled: [] as { id: string; error?: string }[],
  planConfig: null as null | {
    plan: string;
    amountPaise: number;
    introAmountPaise?: number;
    currency: string;
  },
  userByRef: null as null | { userId: string; plan: string; status: string },
  dbStatus: {
    planStatus: "NONE" as string,
    planRef: null as string | null,
    plan: "FREE" as string,
  },
  cancelCalls: [] as string[],
}));

vi.mock("@/lib/razorpay", () => ({
  getUserSubscriptionStatus: async (_userId: string) => mocks.dbStatus,
  cancelSubscriptionAtCycleEnd: async (subscriptionId: string) => {
    mocks.cancelCalls.push(subscriptionId);
    return true;
  },
}));

vi.mock("@/lib/subscriptions", () => ({
  claimProviderEvent: async () => mocks.claim,
  settleProviderEvent: async (_s: string, id: string, error?: string) => {
    mocks.settled.push({ id, error });
  },
  findUserByPlanRef: async () => mocks.userByRef,
  configForPlan: () => mocks.planConfig,
  applyPlanEvent: async (input: Record<string, unknown>) => {
    mocks.applied.push(input);
  },
}));

vi.mock("@/lib/security-log", () => ({
  logSecurityEvent: async () => {},
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: () => ({
        eq: () => ({
          eq: async () => ({ error: null }),
        }),
      }),
    }),
  }),
}));

function sign(body: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(body, "utf8").digest("hex");
}

function post(body: string, signature?: string, headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(signature !== undefined ? { "x-razorpay-signature": signature } : {}),
        ...headers,
      },
      body,
    })
  );
}

function chargedPayload(overrides: {
  amount?: number;
  currency?: string;
  planId?: string;
  notesUserId?: string;
} = {}) {
  return JSON.stringify({
    event: "subscription.charged",
    created_at: 1700000000,
    payload: {
      subscription: {
        entity: {
          id: "sub_123",
          plan_id: overrides.planId ?? "plan_pro",
          status: "active",
          notes: overrides.notesUserId ? { userId: overrides.notesUserId } : {},
        },
      },
      payment: {
        entity: {
          id: "pay_123",
          amount: overrides.amount ?? 39900,
          currency: overrides.currency ?? "INR",
        },
      },
    },
  });
}

beforeEach(() => {
  mocks.claim = true;
  mocks.applied = [];
  mocks.settled = [];
  mocks.planConfig = { plan: "PRO", amountPaise: 39900, currency: "INR" };
  mocks.userByRef = { userId: "u1", plan: "FREE", status: "NONE" };
  mocks.dbStatus = { planStatus: "NONE", planRef: null, plan: "FREE" };
  mocks.cancelCalls = [];
  process.env.RAZORPAY_WEBHOOK_SECRET = SECRET;
});

afterEach(() => {
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
});

describe("POST /api/webhooks/razorpay — authenticity", () => {
  it("503s when no webhook secret is configured (fails closed)", async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const res = await post(chargedPayload(), "anything");
    expect(res.status).toBe(503);
    expect(mocks.applied).toHaveLength(0);
  });

  it("401s when the signature header is missing", async () => {
    const res = await post(chargedPayload());
    expect(res.status).toBe(401);
    expect(mocks.applied).toHaveLength(0);
  });

  it("401s on a forged signature and never activates", async () => {
    const body = chargedPayload();
    const res = await post(body, sign(body, "wrong_secret"));
    expect(res.status).toBe(401);
    expect(mocks.applied).toHaveLength(0);
  });

  it("401s when the body is tampered with after signing", async () => {
    const body = chargedPayload({ amount: 39900 });
    const signature = sign(body);
    const tampered = chargedPayload({ amount: 1 });
    const res = await post(tampered, signature);
    expect(res.status).toBe(401);
    expect(mocks.applied).toHaveLength(0);
  });
});

describe("POST /api/webhooks/razorpay — replay and idempotency", () => {
  it("acknowledges a duplicate without repeating the business effect", async () => {
    mocks.claim = false;
    const body = chargedPayload();
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect((await res.json()).duplicate).toBe(true);
    expect(mocks.applied).toHaveLength(0);
  });

  it("activates once on a first delivery", async () => {
    const body = chargedPayload();
    const res = await post(body, sign(body), { "x-razorpay-event-id": "evt_1" });
    expect(res.status).toBe(200);
    expect(mocks.applied).toHaveLength(1);
    expect(mocks.applied[0]).toMatchObject({
      userId: "u1",
      event: "RENEWED",
      toStatus: "ACTIVE",
      toPlan: "PRO",
    });
  });
});

describe("POST /api/webhooks/razorpay — payment validation", () => {
  it("rejects an amount that does not match the configured plan price", async () => {
    const body = chargedPayload({ amount: 1 });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect((await res.json()).rejected).toBe("amount_mismatch");
    expect(mocks.applied).toHaveLength(0);
  });

  it("rejects a currency mismatch", async () => {
    const body = chargedPayload({ currency: "USD" });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect((await res.json()).rejected).toBe("amount_mismatch");
    expect(mocks.applied).toHaveLength(0);
  });

  it("accepts the introductory first-cycle price when one is configured", async () => {
    mocks.planConfig = {
      plan: "PRO",
      amountPaise: 39900,
      introAmountPaise: 9900,
      currency: "INR",
    };
    const body = chargedPayload({ amount: 9900 });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(mocks.applied).toHaveLength(1);
  });

  it("rejects an amount that is neither the standard nor the intro price", async () => {
    mocks.planConfig = {
      plan: "PRO",
      amountPaise: 39900,
      introAmountPaise: 9900,
      currency: "INR",
    };
    const body = chargedPayload({ amount: 19900 });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect((await res.json()).rejected).toBe("amount_mismatch");
    expect(mocks.applied).toHaveLength(0);
  });

  it("rejects an unconfigured plan id", async () => {
    mocks.planConfig = null;
    const body = chargedPayload({ planId: "plan_attacker" });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect((await res.json()).rejected).toBe("unconfigured_plan");
    expect(mocks.applied).toHaveLength(0);
  });

  it("resolves the user by plan ref, not by the payload's own note", async () => {
    mocks.userByRef = { userId: "real_owner", plan: "FREE", status: "NONE" };
    const body = chargedPayload({ notesUserId: "attacker_supplied_id" });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    // planRef lookup wins over the client-influenced note.
    expect(mocks.applied[0]).toMatchObject({ userId: "real_owner" });
  });

  it("reports unresolved (no activation) when planRef lookup fails", async () => {
    // When the subscription is not found in our database, we MUST NOT fall back
    // to notes because those are client-controlled and could be forged.
    mocks.userByRef = null;
    const body = chargedPayload({ notesUserId: "attacker_supplied_id" });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect((await res.json()).unresolved).toBe(true);
    expect(mocks.applied).toHaveLength(0);
  });
});

describe("POST /api/webhooks/razorpay — lifecycle events", () => {
  it("maps subscription.halted to PAST_DUE", async () => {
    const body = JSON.stringify({
      event: "subscription.halted",
      payload: { subscription: { entity: { id: "sub_123", plan_id: "plan_pro" } } },
    });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(mocks.applied[0]).toMatchObject({ event: "PAST_DUE", toStatus: "PAST_DUE" });
  });

  it("ignores unknown events without activating", async () => {
    const body = JSON.stringify({ event: "invoice.something", payload: {} });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect((await res.json()).ignored).toBe("invoice.something");
    expect(mocks.applied).toHaveLength(0);
  });
});

describe("POST /api/webhooks/razorpay — switching plans while active (F-UPGRADE)", () => {
  it("cancels the previous active subscription at cycle end when a new one activates", async () => {
    mocks.dbStatus = { planStatus: "ACTIVE", planRef: "sub_old_plan", plan: "PRO" };
    mocks.planConfig = { plan: "GOLD", amountPaise: 79900, currency: "INR" };
    const body = JSON.stringify({
      event: "subscription.activated",
      created_at: 1700000000,
      payload: {
        subscription: {
          entity: { id: "sub_123", plan_id: "plan_gold", status: "active", notes: {} },
        },
      },
    });
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(mocks.cancelCalls).toEqual(["sub_old_plan"]);
    expect(mocks.applied).toHaveLength(1);
  });

  it("never cancels when a renewal arrives for the current subscription", async () => {
    mocks.dbStatus = { planStatus: "ACTIVE", planRef: "sub_123", plan: "PRO" };
    const body = chargedPayload();
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(mocks.cancelCalls).toEqual([]);
    expect(mocks.applied).toHaveLength(1);
  });

  it("never cancels the current plan on a renewal from a stale old subscription", async () => {
    mocks.dbStatus = { planStatus: "ACTIVE", planRef: "sub_current_plan", plan: "GOLD" };
    const body = chargedPayload();
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(mocks.cancelCalls).toEqual([]);
  });
});
