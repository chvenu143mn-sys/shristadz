import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { GET } from "./route";

const mockRpc = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ rpc: mockRpc }),
}));
vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
}));

const profile = {
  id: "u1",
  username: "priya",
  name: "Priya",
  image: null,
  isVerified: false,
  followerCount: 10,
  followingCount: 3,
  videoCount: 42,
};

function makeReq(url: string): NextRequest {
  const req = new Request(url) as unknown as NextRequest;
  Object.defineProperty(req, "nextUrl", { value: new URL(url), configurable: true });
  return req;
}

describe("GET /api/users/by-username/[username]", () => {
  beforeEach(() => mockRpc.mockReset());

  it("includes postCount independent of feed pagination", async () => {
    mockRpc.mockResolvedValue({ data: profile, error: null });
    const res = await GET(
      makeReq("http://localhost/api/users/by-username/priya"),
      { params: Promise.resolve({ username: "priya" }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.postCount).toBe("number");
    expect(body.postCount).toBe(42);
  });

  it("falls back to 0 when the RPC payload has no videoCount", async () => {
    const { videoCount: _dropped, ...gated } = profile;
    mockRpc.mockResolvedValue({ data: gated, error: null });
    const res = await GET(
      makeReq("http://localhost/api/users/by-username/priya"),
      { params: Promise.resolve({ username: "priya" }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.postCount).toBe("number");
    expect(body.postCount).toBe(0);
  });

  it("404s on invalid username", async () => {
    const res = await GET(
      makeReq("http://localhost/api/users/by-username/!!!"),
      { params: Promise.resolve({ username: "!!!" }) }
    );
    expect(res.status).toBe(404);
  });
});
