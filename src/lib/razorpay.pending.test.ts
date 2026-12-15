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

import {
  hasActiveOrPendingSubscription,
  isPendingCheckoutStale,
  isUnpayableSubscription,
  PENDING_CHECKOUT_TTL_MS,
} from "./razorpay";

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

  it("is true for a pending checkout inside the 30-minute checkout window", async () => {
    row({
      pendingSubscriptionId: "sub_L5xQRjmOL2UZdK",
      pendingSinceAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(true);
  });

  it("is false once the pending checkout window has passed", async () => {
    row({
      pendingSubscriptionId: "sub_L5xQRjmOL2UZdK",
      pendingSinceAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(false);
  });

  it("is false for a pending checkout older than a day", async () => {
    row({
      pendingSubscriptionId: "sub_L5xQRjmOL2UZdK",
      pendingSinceAt: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
    });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(false);
  });

  // A partially-written row (id set, timestamp null) reads as "pending" here so
  // the duplicate-checkout guard still applies. The checkout route reconciles a
  // row like that against Razorpay and the status route clears it.
  it("treats a pending id with no timestamp as live", async () => {
    row({ pendingSubscriptionId: "sub_L5xQRjmOL2UZdK", pendingSinceAt: null });
    await expect(hasActiveOrPendingSubscription("u1")).resolves.toBe(true);
  });
});

describe("isPendingCheckoutStale", () => {
  const now = Date.parse("2026-12-15T12:00:00.000Z");

  it("keeps a fresh checkout inside the window", () => {
    expect(
      isPendingCheckoutStale(new Date(now - 29 * 60 * 1000).toISOString(), now)
    ).toBe(false);
  });

  it("expires the checkout exactly at the window", () => {
    expect(isPendingCheckoutStale(new Date(now - PENDING_CHECKOUT_TTL_MS).toISOString(), now)).toBe(
      true
    );
  });

  it("expires a checkout from an hour ago", () => {
    expect(isPendingCheckoutStale(new Date(now - 60 * 60 * 1000).toISOString(), now)).toBe(true);
  });

  it("treats a missing timestamp as stale", () => {
    expect(isPendingCheckoutStale(null, now)).toBe(true);
    expect(isPendingCheckoutStale(undefined, now)).toBe(true);
  });

  it("treats an unparseable timestamp as stale", () => {
    expect(isPendingCheckoutStale("not-a-date", now)).toBe(true);
  });

  it("keeps the window at the 30 minutes the billing page promises", () => {
    expect(PENDING_CHECKOUT_TTL_MS).toBe(30 * 60 * 1000);
  });
});

describe("isUnpayableSubscription", () => {
  const now = Date.parse("2026-12-15T12:00:00.000Z");
  const expireBy = Math.floor(now / 1000);

  it("is true for terminal statuses", () => {
    for (const status of ["cancelled", "completed", "expired", "failed"]) {
      expect(isUnpayableSubscription({ status, expire_by: expireBy + 600 }, now)).toBe(true);
    }
  });

  it("is true for a created page whose expire_by has passed", () => {
    // Razorpay leaves an abandoned page in `created` past expire_by and emits no
    // webhook  -  the deadline is the only signal that it can no longer be paid.
    expect(isUnpayableSubscription({ status: "created", expire_by: expireBy - 1 }, now)).toBe(true);
  });

  it("is false for a created page that is still inside expire_by", () => {
    expect(isUnpayableSubscription({ status: "created", expire_by: expireBy + 600 }, now)).toBe(
      false
    );
  });

  it("is false for an authenticated subscription past expire_by", () => {
    // The mandate exists and a capture can still follow, so it is in flight.
    expect(isUnpayableSubscription({ status: "authenticated", expire_by: expireBy - 1 }, now)).toBe(
      false
    );
  });

  it("fails closed on an unknown or missing body", () => {
    expect(isUnpayableSubscription({}, now)).toBe(false);
    expect(isUnpayableSubscription(null, now)).toBe(false);
    expect(isUnpayableSubscription({ status: "created" }, now)).toBe(false);
    expect(isUnpayableSubscription({ status: "created", expire_by: "soon" }, now)).toBe(false);
  });
});