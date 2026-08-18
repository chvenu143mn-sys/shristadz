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

const product = {
  product: { id: "p1", title: "CeraVe", url: "https://a.in/x", price: "899", imageUrl: null, description: null, isAffiliate: false, videoId: "v1" },
  video: { id: "v1", title: "Review", thumbnailUrl: "https://img/t.jpg", duration: 48, viewCount: 10, likeCount: 2, commentCount: 1, category: "Beauty" },
  creator: { id: "u1", username: "priya", displayName: "Priya", image: null, isVerified: false, followerCount: 5 },
  siblings: [],
};

describe("GET /api/products/[id]", () => {
  beforeEach(() => mockRpc.mockReset());

  it("returns product payload on 200", async () => {
    mockRpc.mockResolvedValue({ data: product, error: null });
    const res = await GET(new Request("http://localhost/api/products/p1") as NextRequest, { params: Promise.resolve({ id: "p1" }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.product.title).toBe("CeraVe");
  });

  it("404s when product missing", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const res = await GET(new Request("http://localhost/api/products/nope") as NextRequest, { params: Promise.resolve({ id: "nope" }) });
    expect(res.status).toBe(404);
  });

  it("500s on rpc error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error("boom") });
    const res = await GET(new Request("http://localhost/api/products/p1") as NextRequest, { params: Promise.resolve({ id: "p1" }) });
    expect(res.status).toBe(500);
  });
});
