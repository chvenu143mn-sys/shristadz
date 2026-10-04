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

function makeReq(url: string): NextRequest {
  const req = new Request(url) as unknown as NextRequest;
  Object.defineProperty(req, "nextUrl", { value: new URL(url), configurable: true });
  return req;
}

const creator = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "priya",
  name: "Priya",
  image: null,
  isVerified: false,
  followerCount: 10,
  followingCount: 3,
  videoCount: 42,
};

const video = (id: string) => ({ id, title: `Video ${id}` });

describe("GET /api/creators/[id]", () => {
  beforeEach(() => mockRpc.mockReset());

  it("includes postCount independent of feed pagination", async () => {
    mockRpc
      .mockResolvedValueOnce({ data: creator, error: null })
      .mockResolvedValueOnce({ data: { videos: [video("v1"), video("v2"), video("v3")] }, error: null });
    const res = await GET(
      makeReq(`http://localhost/api/creators/${creator.id}`),
      { params: Promise.resolve({ id: creator.id }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.postCount).toBe("number");
    expect(body.postCount).toBe(42);
    expect(body.videos).toHaveLength(3);
  });

  it("falls back to the page length when the RPC payload has no videoCount", async () => {
    const { videoCount: _dropped, ...gated } = creator;
    mockRpc
      .mockResolvedValueOnce({ data: gated, error: null })
      .mockResolvedValueOnce({ data: { videos: [video("v1"), video("v2")] }, error: null });
    const res = await GET(
      makeReq(`http://localhost/api/creators/${creator.id}`),
      { params: Promise.resolve({ id: creator.id }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.postCount).toBe("number");
    expect(body.postCount).toBe(2);
  });
});
