import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import { razorpayPlanCatalog } from "./subscriptions";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("razorpayPlanCatalog (subscriptions v2)", () => {
  it("maps the four configured plan ids to Silver/Gold with validated amounts", () => {
    vi.stubEnv("RAZORPAY_PLAN_SILVER_MONTHLY", "plan_SILVER_M");
    vi.stubEnv("RAZORPAY_PLAN_SILVER_ANNUAL", "plan_SILVER_Y");
    vi.stubEnv("RAZORPAY_PLAN_GOLD_MONTHLY", "plan_GOLD_M");
    vi.stubEnv("RAZORPAY_PLAN_GOLD_ANNUAL", "plan_GOLD_Y");

    const catalog = razorpayPlanCatalog();

    expect(catalog["plan_SILVER_M"]).toEqual({
      plan: "PRO",
      amountPaise: 39900,
      introAmountPaise: 9900,
      currency: "INR",
      cycle: "monthly",
    });
    expect(catalog["plan_GOLD_M"]).toEqual({
      plan: "GOLD",
      amountPaise: 79900,
      introAmountPaise: 39900,
      currency: "INR",
      cycle: "monthly",
    });
  });

  it("gives annual variants the yearly totals and no intro amount", () => {
    vi.stubEnv("RAZORPAY_PLAN_SILVER_ANNUAL", "plan_SILVER_Y");
    vi.stubEnv("RAZORPAY_PLAN_GOLD_ANNUAL", "plan_GOLD_Y");

    const catalog = razorpayPlanCatalog();

    expect(catalog["plan_SILVER_Y"]).toEqual({
      plan: "PRO",
      amountPaise: 399000,
      currency: "INR",
      cycle: "annual",
    });
    expect(catalog["plan_GOLD_Y"]?.amountPaise).toBe(799000);
    expect(catalog["plan_SILVER_Y"]?.introAmountPaise).toBeUndefined();
  });

  it("ignores legacy env names and has no catalog entry for invite-only Elite", () => {
    vi.stubEnv("RAZORPAY_PLAN_PRO_MONTHLY", "plan_LEGACY_PRO");
    vi.stubEnv("RAZORPAY_PLAN_ELITE_MONTHLY", "plan_ELITE_M");
    vi.stubEnv("RAZORPAY_PLAN_SILVER_MONTHLY", "plan_SILVER_M");

    const catalog = razorpayPlanCatalog();

    expect(catalog["plan_LEGACY_PRO"]).toBeUndefined();
    expect(catalog["plan_ELITE_M"]).toBeUndefined();
    expect(Object.values(catalog).some((c) => c.plan === "ELITE")).toBe(false);
    expect(catalog["plan_SILVER_M"]?.plan).toBe("PRO");
  });
});
