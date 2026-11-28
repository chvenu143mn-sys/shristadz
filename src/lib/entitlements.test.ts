import { describe, it, expect, vi, beforeEach } from "vitest";

const rpcMock = vi.fn();
const maybeSingleMock = vi.fn();
const approvedRowsMock = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      // Chainable: getSubscription uses .eq().maybeSingle() and
      // getRemainingVideoQuota uses .eq().eq().eq().maybeSingle().
      // .order() is a no-op chainable so gateVideoUpload's courtesy
      // application lookup (select → eq → order → limit → maybeSingle)
      // can run through the same mock.
      const builder: Record<string, unknown> = {};
      builder.select = () => builder;
      builder.eq = () => builder;
      builder.order = () => builder;
      builder.maybeSingle = maybeSingleMock;
      builder.limit = approvedRowsMock;
      return builder;
    },
    rpc: rpcMock,
  }),
}));

import {
  currentPeriod,
  entitlementsFor,
  isPlanId,
  planEntitlements,
  resolveUploadAllowance,
  hasCreatorCapability,
  isApprovedCreator,
  gateVideoUpload,
  type PlanStatus,
  type Subscription,
} from "./entitlements";

beforeEach(() => {
  rpcMock.mockReset();
  maybeSingleMock.mockReset();
  approvedRowsMock.mockReset();
});

const sub = (plan: Subscription["plan"], status: PlanStatus): Subscription => ({
  plan,
  status,
  startedAt: null,
  renewsAt: null,
  providerRef: null,
});

describe("plan configuration", () => {
  it("exposes FREE as the fallback for an unknown plan", () => {
    expect(planEntitlements("FREE").videoLimit).toBe(4);
    expect(planEntitlements("PRO").videoLimit).toBe(20);
    expect(planEntitlements("GOLD").videoLimit).toBe(60);
    expect(planEntitlements("ELITE").videoLimit).toBe(100);
  });

  it("accepts only real plan ids", () => {
    expect(isPlanId("FREE")).toBe(true);
    expect(isPlanId("PRO")).toBe(true);
    expect(isPlanId("GOLD")).toBe(true);
    expect(isPlanId("ELITE")).toBe(true);
    expect(isPlanId("free")).toBe(false);
    expect(isPlanId("SUPER")).toBe(false);
    expect(isPlanId(null)).toBe(false);
    expect(isPlanId({ plan: "PRO" })).toBe(false);
  });
});

describe("entitlementsFor", () => {
  it("grants paid entitlements only while the status is ACTIVE", () => {
    const pro = entitlementsFor(sub("PRO", "ACTIVE"));
    expect(pro.videoLimit).toBe(20);
    expect(pro.analytics).toBe(true);
    expect(pro.maxResolution).toBe("1080p");
    expect(pro.verifiedBadge).toBe(true);
  });

  it("downgrades a PRO plan whose status is not entitled", () => {
    // This is the core anti-bypass rule: plan alone never grants access.
    for (const status of [
      "NONE",
      "PAST_DUE",
      "CANCELLED",
      "EXPIRED",
      "REFUNDED",
      "CHARGEBACK",
    ] as PlanStatus[]) {
      const e = entitlementsFor(sub("PRO", status));
      expect(e.videoLimit).toBe(4);
      expect(e.analytics).toBe(false);
      expect(e.maxResolution).toBe("720p");
    }
  });

  it("keeps FREE at free limits regardless of status", () => {
    expect(entitlementsFor(sub("FREE", "ACTIVE")).videoLimit).toBe(4);
    expect(entitlementsFor(sub("FREE", "EXPIRED")).videoLimit).toBe(4);
  });

  it("never lets a charged-back user keep analytics", () => {
    expect(entitlementsFor(sub("ELITE", "CHARGEBACK")).analytics).toBe(false);
  });
});

describe("currentPeriod", () => {
  it("formats the UTC month key used by the SQL counter", () => {
    expect(currentPeriod(new Date("2026-09-16T23:59:59Z"))).toBe("2026-09");
    expect(currentPeriod(new Date("2026-01-01T00:00:00Z"))).toBe("2026-01");
  });
});

describe("resolveUploadAllowance", () => {
  it("passes the server-side limits into the read-only RPC and normalises the reply", async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        reason: null,
        holdEndsAt: null,
        monthly: { used: 3, limit: 20, remaining: 17 },
        daily: { used: 1, limit: 20, remaining: 19 },
        liveStrikes: 0,
        autoPublishEligible: false,
        approvalsSinceStrike: 0,
        hold: null,
      },
      error: null,
    });

    const allowance = await resolveUploadAllowance("u1", 20);
    expect(allowance).not.toBeNull();
    expect(allowance?.monthly).toEqual({ used: 3, limit: 20, remaining: 17 });
    expect(allowance?.daily).toEqual({ used: 1, limit: 20, remaining: 19 });
    expect(rpcMock).toHaveBeenCalledWith("resolve_upload_allowance", {
      p_user_id: "u1",
      p_plan_limit: 20,
      p_daily_limit: expect.any(Number),
    });
  });

  it("returns null on a failed RPC so a pre-check never fails closed", async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(resolveUploadAllowance("u1", 4)).resolves.toBeNull();
  });
});

describe("isApprovedCreator", () => {
  it("accepts CREATOR and ADMIN, rejects USER and BRAND", async () => {
    const roles: Record<string, boolean> = {
      CREATOR: true,
      ADMIN: true,
      USER: false,
      BRAND: false,
      SUSPENDED: false,
    };
    for (const [role, expected] of Object.entries(roles)) {
      maybeSingleMock.mockResolvedValueOnce({ data: { role }, error: null });
      if (role === "BRAND") approvedRowsMock.mockResolvedValueOnce({ data: [], error: null });
      await expect(isApprovedCreator("u1")).resolves.toBe(expected);
    }
  });
});

describe("hasCreatorCapability", () => {
  it("grants capability to BRAND with ANY approved creator application (spec §6)", async () => {
    maybeSingleMock.mockResolvedValue({ data: { role: "BRAND" }, error: null });
    approvedRowsMock.mockResolvedValue({ data: [{ id: "c1" }], error: null });
    await expect(hasCreatorCapability("u1")).resolves.toBe(true);
    await expect(isApprovedCreator("u1")).resolves.toBe(true);   // same predicate
  });

  it("keeps pure BRAND without an approved application at false", async () => {
    maybeSingleMock.mockResolvedValueOnce({ data: { role: "BRAND" }, error: null });
    approvedRowsMock.mockResolvedValueOnce({ data: [], error: null });
    await expect(isApprovedCreator("u1")).resolves.toBe(false);
  });

  it("never queries applications for non-BRAND roles (role short-circuit)", async () => {
    maybeSingleMock.mockResolvedValueOnce({ data: { role: "CREATOR" }, error: null });
    await expect(hasCreatorCapability("u1")).resolves.toBe(true);
    expect(approvedRowsMock).not.toHaveBeenCalled();
  });

  it("uses a role hint without re-reading the role", async () => {
    await expect(hasCreatorCapability("u1", "USER")).resolves.toBe(false);
    expect(maybeSingleMock).not.toHaveBeenCalled();
  });
});

describe("gateVideoUpload  -  publish pin for converted BRAND (spec §17 test 7)", () => {
  // DB-layer pin (ratified deviation): the brief's literal "mock isApprovedCreator"
  // is impossible  -  it is a same-module internal call that vitest cannot intercept.
  // The honest equivalent mocks the supabase client query that isApprovedCreator
  // reads (role + approved CreatorApplication) and asserts gateVideoUpload's
  // full publish path resolves ok for an approved creator.
  it("resolves ok for BRAND + approved creator application when approval gate is ON", async () => {
    // gateVideoUpload call sequence when the gate is ON and the user IS approved:
    //  1. AppSetting read (creator_approval_required)
    //  2. User.role read (hasCreatorCapability)
    //  3. CreatorApplication approved-rows limit(1)  [capability = true]
    //  4. getSubscription (plan)  -  the single plan read for the whole gate
    //  5. UsageCounter read (remaining)
    maybeSingleMock
      .mockResolvedValueOnce({ data: { value: true }, error: null }) // (1) gate ON
      .mockResolvedValueOnce({ data: { role: "BRAND" }, error: null }) // (2) role
      .mockResolvedValueOnce({ data: { plan: "PRO", planStatus: "ACTIVE" }, error: null }) // (4) subscription
      .mockResolvedValueOnce({ data: { used: 3 }, error: null }); // (5) counter
    approvedRowsMock.mockResolvedValueOnce({ data: [{ id: "c1" }], error: null }); // (3) approved

    const result = await gateVideoUpload("u-approved-brand");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.remaining).toBe(17); // PRO limit 20 − used 3
    expect(maybeSingleMock).toHaveBeenCalledTimes(4); // no duplicated plan read
    // The gate is read-only now: `create_upload_session` owns the reservation.
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("denies a pure BRAND (no approved application) with CREATOR_APPROVAL_REQUIRED", async () => {
    //  1. AppSetting read → gate ON
    //  2. User.role read → BRAND
    //  3. CreatorApplication approved-rows → empty → capability FALSE
    //  4. Courtesy status lookup → no row → default denial (never reserves)
    maybeSingleMock
      .mockResolvedValueOnce({ data: { value: true }, error: null })
      .mockResolvedValueOnce({ data: { role: "BRAND" }, error: null })
      .mockResolvedValueOnce({ data: null, error: null }); // courtesy: no application row
    approvedRowsMock.mockResolvedValueOnce({ data: [], error: null });

    const result = await gateVideoUpload("u-pure-brand");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("CREATOR_APPROVAL_REQUIRED");
    expect(rpcMock).not.toHaveBeenCalled(); // the gate never reserves
  });

  it("skips the capability check entirely when the approval gate is OFF", async () => {
    // AppSetting absent/false → creatorApprovalRequiredInternal = false →
    // gateVideoUpload goes straight to the quota read. The reservation lives
    // in create_upload_session, so this gate issues no RPC at all.
    maybeSingleMock
      .mockResolvedValueOnce({ data: null, error: null }) // (1) gate OFF
      .mockResolvedValueOnce({ data: { plan: "FREE", planStatus: "ACTIVE" }, error: null }) // subscription
      .mockResolvedValueOnce({ data: null, error: null }); // counter → 0 used

    const result = await gateVideoUpload("u-anyone");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.remaining).toBe(4); // FREE limit − 0 used
    expect(approvedRowsMock).not.toHaveBeenCalled(); // capability never consulted
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("refuses at remaining <= 0 and still reserves nothing", async () => {
    maybeSingleMock
      .mockResolvedValueOnce({ data: null, error: null }) // gate OFF
      .mockResolvedValueOnce({ data: { plan: "FREE", planStatus: "ACTIVE" }, error: null })
      .mockResolvedValueOnce({ data: { used: 4 }, error: null }); // FREE limit reached

    const result = await gateVideoUpload("u-full");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("UPLOAD_LIMIT_REACHED");
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("does not re-read the User row when a subscription is passed in", async () => {
    maybeSingleMock
      .mockResolvedValueOnce({ data: null, error: null }) // gate OFF
      .mockResolvedValueOnce({ data: { used: 40 }, error: null }); // counter

    const result = await gateVideoUpload("u-gold", sub("GOLD", "ACTIVE"));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.remaining).toBe(20); // GOLD 60 − 40
    expect(maybeSingleMock).toHaveBeenCalledTimes(2);
  });

  it("treats AppSetting string variants as gate ON (text column, not boolean)", async () => {
    // AppSetting.value is text. Seed writes 'true'. Must accept case/whitespace
    // variants, otherwise 'TRUE' silently disables the gate.
    for (const variant of ["true", "TRUE", " True ", "true\n"]) {
      maybeSingleMock.mockReset();
      approvedRowsMock.mockReset();
      rpcMock.mockReset();
      maybeSingleMock
        .mockResolvedValueOnce({ data: { value: variant }, error: null })
        .mockResolvedValueOnce({ data: { role: "BRAND" }, error: null })
        .mockResolvedValueOnce({ data: null, error: null });
      approvedRowsMock.mockResolvedValueOnce({ data: [], error: null });

      const result = await gateVideoUpload("u-pure-brand");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("CREATOR_APPROVAL_REQUIRED");
    }
  });
});
