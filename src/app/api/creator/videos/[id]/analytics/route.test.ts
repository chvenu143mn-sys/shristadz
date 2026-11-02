import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => ({
  analyticsAllowed: false,
  rpcCalled: 0,
  rpcResult: { data: null as unknown, error: null as unknown },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    rpc: async () => {
      mocks.rpcCalled += 1;
      return mocks.rpcResult;
    },
  }),
}));

vi.mock("@/lib/entitlements", () => ({
  canViewAnalytics: async () => mocks.analyticsAllowed,
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
}));

function get() {
  return GET(new Request("http://localhost/api/creator/videos/v1/analytics") as never, {
    params: Promise.resolve({ id: "v1" }),
  });
}

beforeEach(() => {
  mocks.analyticsAllowed = false;
  mocks.rpcCalled = 0;
  mocks.rpcResult = { data: null, error: null };
});

describe("GET /api/creator/videos/[id]/analytics  -  entitlement", () => {
  it("403s a free user and never runs the analytics query", async () => {
    const res = await get();
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("PLAN_REQUIRED");
    expect(mocks.rpcCalled).toBe(0);
  });

  it("returns analytics for an entitled user", async () => {
    mocks.analyticsAllowed = true;
    mocks.rpcResult = { data: { views: 10 }, error: null };
    const res = await get();
    expect(res.status).toBe(200);
    expect((await res.json()).analytics).toEqual({ views: 10 });
    expect(mocks.rpcCalled).toBe(1);
  });

  it("404s an entitled user asking for a video they do not own", async () => {
    // Ownership is enforced inside get_video_analytics (creatorId = auth.uid()).
    mocks.analyticsAllowed = true;
    mocks.rpcResult = { data: null, error: null };
    const res = await get();
    expect(res.status).toBe(404);
  });
});
