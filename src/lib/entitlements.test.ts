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
      const builder: Record<string, unknown> = {};
      builder.select = () => builder;
      builder.eq = () => builder;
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
  reserveVideoUpload,
  hasCreatorCapability,
  isApprovedCreator,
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

describe("reserveVideoUpload", () => {
  it("passes the server-side limit into the atomic RPC and reports the result", async () => {
    // getRemainingVideoQuota -> getSubscription (plan) then counter row.
    maybeSingleMock
      .mockResolvedValueOnce({ data: { plan: "PRO", planStatus: "ACTIVE" }, error: null })
      .mockResolvedValueOnce({ data: { used: 3 }, error: null });
    rpcMock.mockResolvedValue({ data: true, error: null });

    const ok = await reserveVideoUpload("u1");
    expect(ok).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("reserve_video_upload", {
      p_user_id: "u1",
      p_limit: 20,
    });
  });

  it("uses FREE limits for a non-entitled status so the client cannot inflate them", async () => {
    maybeSingleMock
      .mockResolvedValueOnce({ data: { plan: "PRO", planStatus: "EXPIRED" }, error: null })
      .mockResolvedValueOnce({ data: { used: 4 }, error: null });
    rpcMock.mockResolvedValue({ data: false, error: null });

    const ok = await reserveVideoUpload("u1");
    expect(ok).toBe(false);
    expect(rpcMock).toHaveBeenCalledWith("reserve_video_upload", {
      p_user_id: "u1",
      p_limit: 4,
    });
  });

  it("treats a missing counter row as zero used", async () => {
    maybeSingleMock
      .mockResolvedValueOnce({ data: { plan: "FREE", planStatus: "NONE" }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    rpcMock.mockResolvedValue({ data: true, error: null });

    await reserveVideoUpload("u1");
    expect(rpcMock).toHaveBeenCalledWith("reserve_video_upload", {
      p_user_id: "u1",
      p_limit: 4,
    });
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
