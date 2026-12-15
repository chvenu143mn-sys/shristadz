import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  user: null as null | { id: string },
  gate: { ok: true } as { ok: true } | { ok: false; code: string; message: string },
  resolved: null as null | { razorpayPlanId: string },
  status: {
    planStatus: "NONE",
    plan: "FREE",
    pendingSubscriptionId: null as string | null,
    pendingSinceAt: null as string | null,
  },
  hasPending: false,
  unpayable: false,
  cleared: [] as string[],
  fetchCalls: [] as {
    url: string;
    body: Record<string, unknown>;
    headers: Record<string, string>;
  }[],
}));

const legalMocks = vi.hoisted(() => ({ serviceReqs: [] as unknown[], userRow: { birthDate: null } as { birthDate: string | null } | null }));

// Razorpay subscription ids are `sub_` + 12 alphanumerics. The route rejects
// anything shorter than 10 chars, so fixtures must use a realistic length.
const REAL_SUB_ID = "sub_L5xQRjmOL2UZdK";

vi.mock("@/lib/session", () => ({ getCurrentUser: async () => mocks.user }));

vi.mock("@/lib/billing-gate", () => ({
  gateBillingPurchase: async () => mocks.gate,
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "1.2.3.4",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: (_ms: number, msg: string) =>
    new Response(JSON.stringify({ error: { message: msg } }), { status: 429 }),
  BILLING_CHECKOUT: { limit: 3, windowMs: 60_000 },
}));

vi.mock("@/lib/security-log", () => ({ logSecurityEvent: async () => {} }));

vi.mock("@/lib/razorpay", () => ({
  getUserSubscriptionStatus: async () => mocks.status,
  hasActiveOrPendingSubscription: async () => mocks.hasPending,
  isPendingCheckoutStale: (since: string | null) =>
    !since || Date.now() - new Date(since).getTime() >= 30 * 60 * 1000,
  isPendingSubscriptionUnpayable: async () => mocks.unpayable,
  clearPendingSubscription: async (id: string) => {
    mocks.cleared.push(id);
  },
  resolveRazorpayPlan: () => mocks.resolved,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async () => ({ data: [], error: null }),
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: legalMocks.userRow, error: null }) }),
      }),
    }),
  }),
}));

vi.mock("@/lib/legal", () => ({
  getServiceLegalRequirements: async () => legalMocks.serviceReqs,
}));

function post(body: Record<string, unknown>) {
  return POST(
    new Request("http://localhost/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

function lastPayload(): Record<string, any> {
  const call = mocks.fetchCalls[mocks.fetchCalls.length - 1];
  expect(call).toBeDefined();
  return call.body as Record<string, any>;
}

beforeEach(() => {
  mocks.user = { id: "u1" };
  mocks.gate = { ok: true };
  mocks.resolved = { razorpayPlanId: "plan_SILVER_M" };
  mocks.status = { planStatus: "NONE", plan: "FREE", pendingSubscriptionId: null, pendingSinceAt: null };
  mocks.hasPending = false;
  mocks.unpayable = false;
  mocks.cleared = [];
  mocks.fetchCalls = [];
  legalMocks.serviceReqs = [];
  legalMocks.userRow = { birthDate: null };

  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_key");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "test_secret");
  vi.stubEnv("RAZORPAY_PLAN_SILVER_MONTHLY", "plan_SILVER_M");
  vi.stubEnv("RAZORPAY_PLAN_SILVER_ANNUAL", "plan_SILVER_Y");
  vi.stubEnv("RAZORPAY_PLAN_GOLD_MONTHLY", "plan_GOLD_M");
  vi.stubEnv("RAZORPAY_PLAN_GOLD_ANNUAL", "plan_GOLD_Y");
  vi.stubEnv("RAZORPAY_OFFER_SILVER_INTRO", "offer_SILVER");
  vi.stubEnv("RAZORPAY_OFFER_GOLD_INTRO", "offer_GOLD");

  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init?: { body?: string; headers?: Record<string, string> }) => {
      mocks.fetchCalls.push({
        url: String(_url),
        body: JSON.parse(String(init?.body)),
        headers: init?.headers ?? {},
      });
      return {
        ok: true,
        json: async () => ({
          id: REAL_SUB_ID,
          short_url: "https://rzp.io/l/xyz",
        }),
      };
    })
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/billing/checkout — legal requirement gate", () => {
  it("409s with LEGAL_REQUIREMENT_PENDING when an enabled, unmet requirement exists", async () => {
    legalMocks.serviceReqs = [
      {
        documentId: "d1",
        slug: "subscription-refund-policy",
        title: "Subscription & Refund Policy",
        category: "TRANSACTIONAL",
        latestVersionId: "v1",
        latestVersion: "1.0",
        status: "NOT_ACCEPTED",
      },
    ];
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("LEGAL_REQUIREMENT_PENDING");
    expect(mocks.fetchCalls).toHaveLength(0); // no Razorpay call was made
  });

  it("proceeds when no requirement is pending", async () => {
    legalMocks.serviceReqs = [];
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(200);
  });

  it("403s with GUARDIAN_CONFIRMATION_REQUIRED for an under-18 account without consent", async () => {
    legalMocks.userRow = { birthDate: "2011-06-15" };
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("GUARDIAN_CONFIRMATION_REQUIRED");
    expect(mocks.fetchCalls).toHaveLength(0); // no Razorpay call was made
  });

  it("proceeds for an under-18 account once guardian consent is sent", async () => {
    legalMocks.userRow = { birthDate: "2011-06-15" };
    const res = await post({ planId: "PRO", cycle: "monthly", guardianConsent: true });
    expect(res.status).toBe(200);
  });

  it("proceeds for adult accounts without any consent field", async () => {
    legalMocks.userRow = { birthDate: "1995-04-10" };
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(200);
  });
});

describe("POST /api/billing/checkout (subscriptions v2)", () => {
  it("attaches the Silver intro offer on a monthly checkout and returns the modal key pair", async () => {
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      checkoutUrl: "https://rzp.io/l/xyz",
      subscriptionId: REAL_SUB_ID,
      pendingPlanId: "PRO",
    });
    expect(json.keyId).toBe("rzp_test_key");
    expect(lastPayload().offer_id).toBe("offer_SILVER");
  });

  it("attaches the Gold intro offer for a GOLD monthly checkout", async () => {
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(200);
    expect(lastPayload().plan_id).toBe("plan_GOLD_M");
    expect(lastPayload().offer_id).toBe("offer_GOLD");
  });

  it("never attaches an intro offer to an annual checkout (two months free already embedded)", async () => {
    mocks.resolved = { razorpayPlanId: "plan_SILVER_Y" };
    const res = await post({ planId: "PRO", cycle: "annual" });
    expect(res.status).toBe(200);
    expect(lastPayload().plan_id).toBe("plan_SILVER_Y");
    expect(lastPayload().offer_id).toBeUndefined();
  });

  it("returns 404 PLAN_UNAVAILABLE for invite-only Elite", async () => {
    mocks.resolved = null;
    const res = await post({ planId: "ELITE", cycle: "monthly" });
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.code).toBe("PLAN_UNAVAILABLE");
    expect(mocks.fetchCalls).toHaveLength(0);
  });
});

// BUG-001 (2026-11-01 billing QA): the approval gate lived only in the UI, so an
// account with no application and no approval could still start a real Razorpay
// subscription here  -  and `gateVideoUpload` then refused every upload, leaving
// it charged for capacity it could not use. The same predicate the billing page
// renders Buy from (`canSeeBilling`, via gateBillingPurchase) must be asked
// before any money can move.
describe("POST /api/billing/checkout (creator approval gate)", () => {
  it("refuses a checkout the approval gate does not admit, before calling Razorpay", async () => {
    mocks.gate = {
      ok: false,
      code: "CREATOR_APPROVAL_REQUIRED",
      message: "Only approved creators can buy a creator plan.",
    };

    const res = await post({ planId: "PRO", cycle: "monthly" });

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe("CREATOR_APPROVAL_REQUIRED");
    // No subscription may be minted, so no pending row is ever written.
    expect(mocks.fetchCalls).toHaveLength(0);
  });

  it("lets an approved account through and mints the subscription as before", async () => {
    const res = await post({ planId: "PRO", cycle: "monthly" });

    expect(res.status).toBe(200);
    expect(mocks.fetchCalls).toHaveLength(1);
  });
});

// Razorpay's payments/create endpoint rejects any subscription whose implied
// end_time is past 4765046400 (2121-01-01) with
// "end_time must be between 946684800 and 4765046400"  -  subscription creation
// accepts the count, then every payment 400s. 10-year horizon for both cycles.
const RAZORPAY_PAYMENT_END_CAP = 4765046400;

function impliedEndSeconds(totalCount: number, cycle: "monthly" | "annual") {
  const maxDaysPerCycle = cycle === "annual" ? 366 : 31;
  return Math.floor(Date.now() / 1000) + totalCount * maxDaysPerCycle * 86_400;
}

describe("subscription cycle count stays inside Razorpay's payment window", () => {
  it("monthly checkout sends a 10-year count whose implied end is payable", async () => {
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(200);
    const count = lastPayload().total_count;
    expect(count).toBe(120);
    expect(count).toBeGreaterThan(0);
    expect(impliedEndSeconds(count, "monthly")).toBeLessThanOrEqual(
      RAZORPAY_PAYMENT_END_CAP
    );
  });

  it("annual checkout sends a 10-year count whose implied end is payable", async () => {
    mocks.resolved = { razorpayPlanId: "plan_SILVER_Y" };
    const res = await post({ planId: "PRO", cycle: "annual" });
    expect(res.status).toBe(200);
    const count = lastPayload().total_count;
    expect(count).toBe(10);
    expect(count).toBeGreaterThan(0);
    expect(impliedEndSeconds(count, "annual")).toBeLessThanOrEqual(
      RAZORPAY_PAYMENT_END_CAP
    );
  });
});

describe("switching plans while a subscription is active (F-UPGRADE)", () => {
  it("allows a higher-tier checkout while an active plan runs", async () => {
    mocks.status = { planStatus: "ACTIVE", plan: "PRO", pendingSubscriptionId: null, pendingSinceAt: null };
    mocks.hasPending = true;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(200);
    expect(lastPayload().plan_id).toBe("plan_GOLD_M");
  });

  it("still blocks when a pending checkout row is genuinely in flight", async () => {
    mocks.status = {
      planStatus: "ACTIVE",
      plan: "PRO",
      pendingSubscriptionId: "sub_inflight",
      pendingSinceAt: new Date().toISOString(),
    };
    mocks.hasPending = true;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.code).toBe("CHECKOUT_IN_PROGRESS");
  });

  it("still refuses a same-plan re-purchase", async () => {
    mocks.status = { planStatus: "ACTIVE", plan: "GOLD", pendingSubscriptionId: null, pendingSinceAt: null };
    mocks.hasPending = true;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.code).toBe("ALREADY_SUBSCRIBED");
  });

  it("still refuses a downgrade while active", async () => {
    mocks.status = { planStatus: "ACTIVE", plan: "GOLD", pendingSubscriptionId: null, pendingSinceAt: null };
    mocks.hasPending = true;
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(409);
  });
});

// A failed renewal leaves the customer on PAST_DUE. hasActiveOrPendingSubscription
// treats that as blocking, but the webhook has already cleared the pending row, so
// neither escape hatch applied and checkout 409'd until the reconcile cron expired
// them 2-3 days later. PAST_DUE grants no entitlements, so it must be retryable.
describe("re-subscribing after a failed payment (F1)", () => {
  it("lets a PAST_DUE customer start a new checkout", async () => {
    mocks.status = { planStatus: "PAST_DUE", plan: "GOLD", pendingSubscriptionId: null, pendingSinceAt: null };
    mocks.hasPending = true;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(200);
    expect(lastPayload().plan_id).toBe("plan_GOLD_M");
  });

  it("lets a PAST_DUE customer re-buy the very plan they failed to renew", async () => {
    mocks.status = { planStatus: "PAST_DUE", plan: "PRO", pendingSubscriptionId: null, pendingSinceAt: null };
    mocks.hasPending = true;
    mocks.resolved = { razorpayPlanId: "plan_SILVER_M" };
    const res = await post({ planId: "PRO", cycle: "monthly" });
    expect(res.status).toBe(200);
    expect(lastPayload().plan_id).toBe("plan_SILVER_M");
  });

  it("still blocks while a pending checkout row is genuinely in flight", async () => {
    mocks.status = {
      planStatus: "PAST_DUE",
      plan: "GOLD",
      pendingSubscriptionId: "sub_inflight",
      pendingSinceAt: new Date().toISOString(),
    };
    mocks.hasPending = true;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.code).toBe("CHECKOUT_IN_PROGRESS");
  });
});

// An abandoned checkout never fires a webhook, so the pending row it wrote used
// to hold the guard for 24 hours (and the daily sweep was the only other way
// out) while the billing page promised it would clear itself after 30 minutes.
describe("abandoned checkout rows (F-STUCK)", () => {
  it("lets a retry through once the checkout window has passed", async () => {
    mocks.status = {
      planStatus: "NONE",
      plan: "FREE",
      pendingSubscriptionId: REAL_SUB_ID,
      pendingSinceAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    };
    mocks.hasPending = false; // the guard ignores a row past its window
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(200);
    expect(lastPayload().plan_id).toBe("plan_GOLD_M");
  });

  it("keeps the abandoned row so a late webhook can still resolve the payer", async () => {
    // planRef is null until the first activation, so the pending row is the only
    // binding the webhook has. Deleting it to free the guard would drop a payment
    // whose event lands just after the window closes.
    mocks.status = {
      planStatus: "NONE",
      plan: "FREE",
      pendingSubscriptionId: REAL_SUB_ID,
      pendingSinceAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    };
    mocks.hasPending = false;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    await post({ planId: "GOLD", cycle: "monthly" });
    expect(mocks.cleared).toHaveLength(0);
  });

  it("still allows an upgrade while a stale row is left over from an old attempt", async () => {
    // planStatus ACTIVE trips the guard; the stale row must not be mistaken for
    // an in-flight checkout and block the switch.
    mocks.status = {
      planStatus: "ACTIVE",
      plan: "PRO",
      pendingSubscriptionId: REAL_SUB_ID,
      pendingSinceAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    };
    mocks.hasPending = true;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(200);
  });

  it("retires a row with no timestamp once Razorpay says it is unpayable", async () => {
    // Nobody writes a null timestamp, so it cannot be aged locally; reconciling
    // against Razorpay is the only way out for a row in that shape.
    mocks.status = {
      planStatus: "NONE",
      plan: "FREE",
      pendingSubscriptionId: REAL_SUB_ID,
      pendingSinceAt: null,
    };
    mocks.hasPending = true; // the guard fails closed on an un-ageable row
    mocks.unpayable = true;
    mocks.resolved = { razorpayPlanId: "plan_GOLD_M" };
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(200);
    expect(mocks.cleared).toContain("u1");
  });

  it("blocks a checkout still inside the window, including an un-ageable row", async () => {
    mocks.status = {
      planStatus: "NONE",
      plan: "FREE",
      pendingSubscriptionId: REAL_SUB_ID,
      pendingSinceAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    };
    mocks.hasPending = true;
    const res = await post({ planId: "GOLD", cycle: "monthly" });
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.code).toBe("CHECKOUT_IN_PROGRESS");
    expect(mocks.cleared).toHaveLength(0);
  });
});

describe("checkout idempotency key", () => {
  // Razorpay honours the key for ~24h, so it is what actually collapses a
  // double-click into one subscription. It used a per-second stamp; the
  // pendingSubscriptionId guard that was meant to catch a second attempt is
  // written only AFTER the call returns, so two rapid clicks both cleared it
  // and each reached Razorpay under a different key  -  two subscriptions.
  const key = (i: number) => mocks.fetchCalls[i].headers["X-Razorpay-Idempotency-Key"];

  /** Freeze Date.now so the assertions are about the scheme, not test speed. */
  function withClock(at: number, fn: () => Promise<void>) {
    const real = Date.now;
    Date.now = () => at;
    return fn().finally(() => {
      Date.now = real;
    });
  }

  it("reuses one key across rapid retries of the same plan", async () => {
    await withClock(1_770_000_000_000, async () => {
      await post({ planId: "PRO", cycle: "monthly" });
      await post({ planId: "PRO", cycle: "monthly" });
    });
    expect(mocks.fetchCalls).toHaveLength(2);
    expect(key(0)).toBeTruthy();
    expect(key(0)).toBe(key(1));
  });

  it("rolls to a fresh key once the window passes, so an abandoned checkout is not pinned", async () => {
    let clock = 1_770_000_000_000;
    const real = Date.now;
    Date.now = () => clock;
    try {
      await post({ planId: "PRO", cycle: "monthly" });
      clock += 3 * 60_000; // three minutes on: a genuinely new attempt
      await post({ planId: "PRO", cycle: "monthly" });
    } finally {
      Date.now = real;
    }
    expect(key(0)).not.toBe(key(1));
  });

  it("keeps plans and cycles apart  -  one key per intent", async () => {
    await withClock(1_770_000_000_000, async () => {
      await post({ planId: "PRO", cycle: "monthly" });
      await post({ planId: "GOLD", cycle: "monthly" });
      await post({ planId: "PRO", cycle: "annual" });
    });
    const keys = [key(0), key(1), key(2)];
    expect(new Set(keys).size).toBe(3);
  });
});
