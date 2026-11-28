import { describe, expect, it } from "vitest";
import {
  DAILY_UPLOAD_LIMIT,
  PLAN_VIDEO_LIMITS,
  UPLOAD_BLOCK_MESSAGES,
  UPLOAD_BLOCK_STATUS,
  parseAllowance,
  parseUploadSession,
  planVideoLimit,
  type UploadAllowance,
} from "./upload-policy";

function validAllowance(): UploadAllowance {
  return {
    reason: "UPLOAD_HOLD",
    holdEndsAt: "2027-01-01T00:00:00.000Z",
    monthly: { used: 1, limit: 4, remaining: 3 },
    daily: { used: 1, limit: DAILY_UPLOAD_LIMIT, remaining: DAILY_UPLOAD_LIMIT - 1 },
    liveStrikes: 3,
    autoPublishEligible: false,
    approvalsSinceStrike: 0,
    hold: {
      startsAt: "2026-12-01T00:00:00.000Z",
      endsAt: "2027-01-01T00:00:00.000Z",
      source: "STRIKE_THRESHOLD",
      reason: "Automatic upload hold",
    },
  };
}

describe("planVideoLimit", () => {
  it("maps every plan and falls back to FREE", () => {
    expect(planVideoLimit("GOLD")).toBe(PLAN_VIDEO_LIMITS.GOLD);
    expect(planVideoLimit(null)).toBe(PLAN_VIDEO_LIMITS.FREE);
    expect(planVideoLimit("NOPE")).toBe(PLAN_VIDEO_LIMITS.FREE);
  });
});

describe("parseAllowance", () => {
  it("accepts the shape the RPC returns", () => {
    expect(parseAllowance(validAllowance())).toEqual(validAllowance());
  });

  it("accepts a null hold", () => {
    const value = { ...validAllowance(), reason: null, holdEndsAt: null, hold: null };
    expect(parseAllowance(value)).toEqual(value);
  });

  it("rejects a payload with no monthly block", () => {
    const value = validAllowance() as unknown as Record<string, unknown>;
    delete value.monthly;
    expect(parseAllowance(value)).toBeNull();
  });

  it("rejects a numeric string", () => {
    const value = validAllowance();
    value.monthly = { used: 1, limit: 4, remaining: "3" as unknown as number };
    expect(parseAllowance(value)).toBeNull();
  });

  it("rejects an unknown reason", () => {
    expect(parseAllowance({ ...validAllowance(), reason: "BANNED" })).toBeNull();
  });

  it("rejects a UPLOAD_HOLD with no date to render", () => {
    expect(parseAllowance({ ...validAllowance(), holdEndsAt: null })).toBeNull();
  });
});

describe("parseUploadSession", () => {
  it("treats a missing ok as not parseable", () => {
    expect(parseUploadSession({ reason: "DAILY_LIMIT_REACHED" })).toBeNull();
  });

  it("keeps a known block reason", () => {
    expect(parseUploadSession({ ok: false, reason: "PLAN_QUOTA_EXHAUSTED" })).toEqual({
      ok: false,
      reason: "PLAN_QUOTA_EXHAUSTED",
    });
  });

  it("rejects an unknown reason instead of reading it as allowed", () => {
    expect(parseUploadSession({ ok: false, reason: "WHATEVER" })).toBeNull();
  });
});

describe("block vocabulary", () => {
  it("maps both hard blocks to 403 and both limits to 429", () => {
    expect(UPLOAD_BLOCK_STATUS).toEqual({
      ACCOUNT_SUSPENDED: 403,
      UPLOAD_HOLD: 403,
      PLAN_QUOTA_EXHAUSTED: 429,
      DAILY_LIMIT_REACHED: 429,
    });
  });

  it("has copy for every code", () => {
    for (const code of Object.keys(UPLOAD_BLOCK_STATUS) as Array<keyof typeof UPLOAD_BLOCK_STATUS>) {
      expect(UPLOAD_BLOCK_MESSAGES[code](validAllowance()).length).toBeGreaterThan(0);
    }
  });
});
