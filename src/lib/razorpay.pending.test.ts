import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  row: null as null | {
    plan: string;
    planStatus: string;
    planRef: string | null;
    pendingSubscriptionId: string | null;
    pendingPlanId: string | null;
    pendingSinceAt: string | null;
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mocks.row, error: null }),
        }),
      }),
    }),
  }),
}));

import { hasActiveOrPendingSubscription } from "./razorpay";

function row(over: Partial<NonNullable<typeof mocks.row>> = {}) {
  mocks.row = {
    plan: "FREE",
    planStatus: "NONE",
    planRef: null,
    pendingSubscriptionId: null,
    pendingPlanId: null,
    pendingSinceAt: null,
    ...over,
  };
}

beforeEach(() => {
  row();
});

describe("hasActiveOrPendingSubscription", () => {
  it("is false for a clean free user", async () => {
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(false);
  });

  it("is true while ACTIVE", async () => {
    row({ planStatus: "ACTIVE", plan: "PRO" });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(true);
  });

  it("is true while PAST_DUE", async () => {
    row({ planStatus: "PAST_DUE", plan: "PRO" });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(true);
  });

  it("is true for a pending checkout inside the 24h staleness window", async () => {
    row({
      pendingSubscriptionId: "sub_L5xQRjmOL2UZdK",
      pendingSinceAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(true);
  });

  it("is false for a pending checkout older than the staleness window", async () => {
    row({
      pendingSubscriptionId: "sub_L5xQRjmOL2UZdK",
      pendingSinceAt: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
    });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(false);
  });

  // A partially-written row (id set, timestamp null) used to read as "no
  // pending", silently bypassing the duplicate-checkout guard. Fail closed.
  it("treats a pending id with no timestamp as live", async () => {
    row({ pendingSubscriptionId: "sub_L5xQRjmOL2UZdK", pendingSinceAt: null });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(true);
  });
});