import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";

const mocks = vi.hoisted(() => {
  const id = "11111111-1111-4111-8111-111111111111";
  return {
    userId: id,
    user: { id, email: "a@b.test" } as { id: string; email: string } | null,
    reauth: true as boolean,
    reads: 0,
  };
});

vi.mock("@/lib/session", () => ({
  requireAuth: async () => {
    if (!mocks.user) throw new Error("Unauthorized");
    return mocks.user;
  },
}));

vi.mock("@/lib/reauth", () => ({
  readReauthTicket: async (id: string) => mocks.reauth && id === mocks.userId,
}));

vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "1.2.3.4",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response(null, { status: 429 }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: async () => ({ data: [], error: null }) }),
}));

const chain = {
  select: () => chain,
  eq: () => chain,
  is: () => chain,
  order: () => chain,
  limit: async () => ({ data: [] }),
  maybeSingle: async () => {
    mocks.reads++;
    return { data: null };
  },
};

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => chain }),
}));

function call(): Promise<Response> {
  return GET(new Request("http://localhost/api/me/export"));
}

beforeEach(() => {
  mocks.user = { id: mocks.userId, email: "a@b.test" };
  mocks.reauth = true;
  mocks.reads = 0;
});

describe("GET /api/me/export (SEC-019)", () => {
  it("401s without a session and reads nothing", async () => {
    mocks.user = null;
    const res = await call();
    expect(res.status).toBe(401);
    expect(mocks.reads).toBe(0);
  });

  it("403s without a recent password re-authentication", async () => {
    mocks.reauth = false;
    const res = await call();
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("REAUTH_REQUIRED");
    expect(mocks.reads).toBe(0);
  });

  it("serves the export once the caller has re-authenticated", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});