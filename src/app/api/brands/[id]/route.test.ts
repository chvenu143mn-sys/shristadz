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

const brand = {
  id: "22222222-2222-4222-8222-222222222222",
  username: "cerave",
  name: "CeraVe",
  image: null,
  isVerified: true,
  followerCount: 100,
  followingCount: 0,
  videoCount: 17,
};

const video = (id: string) => ({ id, title: `Video ${id}`, products: [] });

describe("GET /api/brands/[id]", () => {
  beforeEach(() => mockRpc.mockReset());

  it("includes postCount independent of feed pagination", async () => {
    mockRpc
      .mockResolvedValueOnce({ data: brand, error: null })
      .mockResolvedValueOnce({ data: { videos: [video("v1"), video("v2"), video("v3")] }, error: null });
    const res = await GET(
      makeReq(`http://localhost/api/brands/${brand.id}`),
      { params: Promise.resolve({ id: brand.id }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.postCount).toBe("number");
    expect(body.postCount).toBe(17);
    expect(body.videos).toHaveLength(3);
  });

  it("falls back to the page length when the RPC payload has no videoCount", async () => {
    const { videoCount: _dropped, ...gated } = brand;
    mockRpc
      .mockResolvedValueOnce({ data: gated, error: null })
      .mockResolvedValueOnce({ data: { videos: [video("v1")] }, error: null });
    const res = await GET(
      makeReq(`http://localhost/api/brands/${brand.id}`),
      { params: Promise.resolve({ id: brand.id }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.postCount).toBe("number");
    expect(body.postCount).toBe(1);
  });
});
