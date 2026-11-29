import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  allowance: null as unknown,
  verdictCount: 0 as number | null,
  verdictThrows: false,
  resolvedWith: [] as Array<{ userId: string; limit: number }>,
}));

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => mocks.user,
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitForCaller: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
}));

vi.mock("@/lib/entitlements", () => ({
  getSubscription: async () => ({ id: "sub" }),
  entitlementsFor: () => ({ videoLimit: 4 }),
  resolveUploadAllowance: async (userId: string, limit: number) => {
    mocks.resolvedWith.push({ userId, limit });
    return mocks.allowance;
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table !== "CreatorModerationVerdict") throw new Error(`unexpected table ${table}`);
      return {
        select: () => ({
          eq: async () => {
            if (mocks.verdictThrows) throw new Error("boom");
            return { count: mocks.verdictCount };
          },
        }),
      };
    },
  }),
}));

function get() {
  return GET(new Request("http://localhost/api/me/creator-status"));
}

const ALLOWANCE = {
  reason: null,
  holdEndsAt: null,
  monthly: { used: 2, limit: 4, remaining: 2 },
  daily: { used: 2, limit: 20, remaining: 18 },
  liveStrikes: 0,
  autoPublishEligible: false,
  approvalsSinceStrike: 4,
  hold: null,
};

beforeEach(() => {
  mocks.user = { id: "u1" };
  mocks.allowance = ALLOWANCE;
  mocks.verdictCount = 4;
  mocks.verdictThrows = false;
  mocks.resolvedWith = [];
});

describe("GET /api/me/creator-status", () => {
  it("401s without a session", async () => {
    mocks.user = null;
    expect((await get()).status).toBe(401);
  });

  it("reads the allowance with the plan limit", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(mocks.resolvedWith).toEqual([{ userId: "u1", limit: 4 }]);
  });

  it("answers 200 with allowance null when the RPC had no opinion", async () => {
    mocks.allowance = null;

    const res = await get();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.allowance).toBeNull();
    expect(body.copy.progress).toBeNull();
    expect(body.thresholds).toEqual({ approvals: 10, strikeWindowDays: 90, strikesBeforeHold: 3 });
  });

  it("carries the approval streak into the progress copy", async () => {
    const body = await (await get()).json();
    expect(body.copy.progress).toBe("4 of 10 consecutive approvals since your last strike.");
    expect(body.verdictCount).toBe(4);
  });

  it("degrades the verdict count without failing the request", async () => {
    mocks.verdictThrows = true;

    const res = await get();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.verdictCount).toBeNull();
  });
});
