/**
 * The server-side purchasing gate (BUG-001/BUG-002, 2026-11-01 billing QA).
 *
 * The billing PAGE already refuses to show Buy to anyone `canSeeBilling` does
 * not admit, but `/api/billing/checkout` and the two activation paths never
 * asked the same question  -  so an unapproved account could pay, be charged,
 * and still be unable to upload (`gateVideoUpload` blocks on approval first).
 * This pins the predicate both routes now share.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  approvalRequired: true,
  capability: false,
  roleRow: null as null | { role: string },
  roleError: null as null | { message: string },
  brandRow: null as null | Record<string, unknown>,
  brandError: null as null | { message: string },
  capabilityError: null as null | { message: string },
  userReads: 0,
  brandReads: 0,
}));

vi.mock("@/lib/entitlements", () => ({
  creatorApprovalRequired: async () => mocks.approvalRequired,
  hasCreatorCapability: async () => {
    if (mocks.capabilityError) throw mocks.capabilityError;
    return mocks.capability;
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = () => chain;
      chain.order = () => chain;
      chain.limit = () => chain;
      chain.maybeSingle = async () => {
        if (table === "User") {
          mocks.userReads += 1;
          return { data: mocks.roleRow, error: mocks.roleError };
        }
        mocks.brandReads += 1;
        return { data: mocks.brandRow, error: mocks.brandError };
      };
      return chain;
    },
  }),
}));

import { gateBillingPurchase, BILLING_APPROVAL_DENIED } from "./billing-gate";

beforeEach(() => {
  mocks.approvalRequired = true;
  mocks.capability = false;
  mocks.roleRow = { role: "USER" };
  mocks.roleError = null;
  mocks.brandRow = null;
  mocks.brandError = null;
  mocks.capabilityError = null;
  mocks.userReads = 0;
  mocks.brandReads = 0;
});

describe("gateBillingPurchase", () => {
  it("lets everyone through while the approval gate is OFF", async () => {
    mocks.approvalRequired = false;
    mocks.roleRow = null;

    expect(await gateBillingPurchase("u1")).toEqual({ ok: true });
    // Config off means no lookups at all: the gate must not add reads to a
    // checkout that is not gated.
    expect(mocks.userReads).toBe(0);
    expect(mocks.brandReads).toBe(0);
  });

  it("lets an approved creator through", async () => {
    mocks.roleRow = { role: "CREATOR" };
    mocks.capability = true;

    expect(await gateBillingPurchase("u1")).toEqual({ ok: true });
  });

  it("denies an unapproved account with the documented refusal", async () => {
    const result = await gateBillingPurchase("u1");

    expect(result).toEqual({ ok: false, ...BILLING_APPROVAL_DENIED });
    expect(result.ok === false && result.code).toBe("CREATOR_APPROVAL_REQUIRED");
  });

  it("lets a BRAND through (spec A10 treats brand accounts as operating)", async () => {
    mocks.roleRow = { role: "BRAND" };
    mocks.capability = false;

    expect(await gateBillingPurchase("u1")).toEqual({ ok: true });
    // The role short-circuit means no application lookup is ever issued.
    expect(mocks.brandReads).toBe(0);
  });

  it("lets a non-brand holding an APPROVED brand application through", async () => {
    mocks.roleRow = { role: "USER" };
    mocks.capability = false;
    mocks.brandRow = { status: "APPROVED" };

    expect(await gateBillingPurchase("u1")).toEqual({ ok: true });
  });

  it("denies a pending application, not just a missing one", async () => {
    mocks.brandRow = { status: "PENDING" };

    expect(await gateBillingPurchase("u1")).toEqual({ ok: false, ...BILLING_APPROVAL_DENIED });
  });

  it("trusts a role hint instead of re-reading the role", async () => {
    mocks.roleRow = null;
    mocks.capability = true;

    expect(await gateBillingPurchase("u1", "CREATOR")).toEqual({ ok: true });
    expect(mocks.userReads).toBe(0);
  });

  // Fail CLOSED on a capability read error: the whole point of the gate is that
  // an unapproved account never reaches a paid plan, and the checkout route can
  // simply be retried. The read error is logged loudly so it cannot pass
  // silently.
  it("denies (and logs) when the capability read fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.capabilityError = { message: "db down" };

    expect(await gateBillingPurchase("u1")).toEqual({ ok: false, ...BILLING_APPROVAL_DENIED });
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("denies (and logs) when the role read fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.roleError = { message: "db down" };
    mocks.roleRow = null;

    expect(await gateBillingPurchase("u1")).toEqual({ ok: false, ...BILLING_APPROVAL_DENIED });
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
