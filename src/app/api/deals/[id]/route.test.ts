import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { GET } from "./route";

const state = {
  dealRow: null as null | Record<string, unknown>,
  brandProfile: { data: null, error: null } as { data: unknown; error: unknown | null },
};

const dealRow = {
  id: "deal-1",
  brandId: "brand-1",
  videoId: "video-1",
  title: "20% off shoes",
  description: "Summer sale",
  url: "https://example.com/deal",
  imageUrl: "https://example.com/img.jpg",
  mrp: 100,
  salePrice: 80,
  discountPercent: 20,
  couponCode: "SAVE20",
  startsAt: "2026-10-01T00:00:00.000Z",
  endsAt: "2026-10-31T00:00:00.000Z",
  viewCount: 100,
  tapCount: 10,
  createdAt: "2026-10-01T00:00:00.000Z",
  brand: [{
    id: "brand-1",
    name: "Brand Name",
    username: "brandhandle",
    image: "https://example.com/brand.jpg",
    isVerified: true,
  }],
  products: [{ id: "p1", title: "Product", url: "https://example.com/p1", imageUrl: null, price: 80 }],
};

vi.mock("@/lib/session", () => ({
  getCurrentUser: vi.fn(async () => ({ id: "viewer-1", role: "USER" })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: vi.fn((table: string) => {
      if (table === "Deal") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn(async () => ({ data: state.dealRow, error: null })),
            })),
          })),
        };
      }
      if (table === "BrandProfile") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn(async () => state.brandProfile),
            })),
          })),
        };
      }
      return { select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: vi.fn() })) })) };
    }),
    rpc: vi.fn(async () => ({ data: null, error: null })),
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    rpc: vi.fn(async () => ({ data: null, error: null })),
  })),
}));

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ ok: true, retryAfterMs: 60000 })),
  rateLimitedResponse: (_ms: number) => new Response("rate", { status: 429 }),
  ipKey: () => "ip",
  DEALS: { limit: 50, windowMs: 3600000 },
}));

function dealRequest(path: string): NextRequest {
  return new Request(`http://localhost${path}`, { method: "GET" }) as unknown as NextRequest;
}

describe("GET /api/deals/[id] — brand verification regression", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.dealRow = dealRow;
    state.brandProfile = { data: { isBrandVerified: false }, error: null };
  });

  it("derives brand verified exclusively from BrandProfile.isBrandVerified, NOT User.isVerified", async () => {
    // Deal.brand.isVerified = true (User-level personal flag),
    // BrandProfile.isBrandVerified = false (Brand-level business flag).
    // verified MUST be false because BrandProfile is the source of truth.
    state.brandProfile = { data: { isBrandVerified: false }, error: null };

    const res = await GET(dealRequest("/api/deals/deal-1"), {
      params: Promise.resolve({ id: "deal-1" }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.deal.brand.verified).toBe(false);
  });

  it("returns verified=true when BrandProfile.isBrandVerified is true, even if User.isVerified is false", async () => {
    const brandWithUserUnverified = {
      ...dealRow,
      brand: [{ id: "brand-1", name: "Brand Name", username: "brandhandle", image: "https://example.com/brand.jpg", isVerified: false }],
    };
    state.dealRow = brandWithUserUnverified;
    state.brandProfile = { data: { isBrandVerified: true }, error: null };

    const res = await GET(dealRequest("/api/deals/deal-1"), {
      params: Promise.resolve({ id: "deal-1" }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.deal.brand.verified).toBe(true);
  });

  it("fail-closed: BrandProfile query error → verified=false, no 500", async () => {
    state.brandProfile = { data: null, error: { message: "DB error" } };

    const res = await GET(dealRequest("/api/deals/deal-1"), {
      params: Promise.resolve({ id: "deal-1" }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.deal.brand.verified).toBe(false);
  });

  it("fail-closed: no BrandProfile row → verified=false", async () => {
    state.brandProfile = { data: null, error: null };

    const res = await GET(dealRequest("/api/deals/deal-1"), {
      params: Promise.resolve({ id: "deal-1" }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.deal.brand.verified).toBe(false);
  });

  it("404s when deal does not exist", async () => {
    state.dealRow = null;

    const res = await GET(dealRequest("/api/deals/nonexistent"), {
      params: Promise.resolve({ id: "nonexistent" }),
    });

    expect(res.status).toBe(404);
  });

  it("400s on invalid deal id (too long)", async () => {
    const longId = "x".repeat(65);

    const res = await GET(dealRequest(`/api/deals/${longId}`), {
      params: Promise.resolve({ id: longId }),
    });

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("Invalid deal id");
  });
});
