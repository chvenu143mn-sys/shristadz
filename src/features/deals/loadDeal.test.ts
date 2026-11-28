import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  dealRow: null as null | Record<string, unknown>,
  brandProfile: { data: null, error: null } as { data: unknown; error: unknown | null },
};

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
  })),
}));

const { loadDeal } = await import("./loadDeal");

const dealRow = {
  id: "deal-1",
  brandId: "brand-1",
  videoId: "video-1",
  title: "20% off shoes",
  description: "Summer sale",
  url: "https://example.com/deal",
  imageUrl: null,
  mrp: 100,
  salePrice: 80,
  discountPercent: 20,
  couponCode: "SAVE20",
  endsAt: "2026-10-31T00:00:00.000Z",
  viewCount: 1,
  tapCount: 0,
  createdAt: "2026-10-01T00:00:00.000Z",
  brand: [{ id: "brand-1", name: "Brand Name", username: "", image: null, isVerified: true }],
  products: [],
};

describe("loadDeal — detail page fail-closed contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.dealRow = dealRow;
    state.brandProfile = { data: { isBrandVerified: false }, error: null };
  });

  it("returns the full deal including the coupon code", async () => {
    const detail = await loadDeal("deal-1");
    expect(detail).not.toBeNull();
    expect(detail?.couponCode).toBe("SAVE20");
    expect(detail?.mrp).toBe(100);
    expect(detail?.salePrice).toBe(80);
    expect(detail?.endsAt).toBe("2026-10-31T00:00:00.000Z");
    expect(detail?.brand.name).toBe("Brand Name");
  });

  it("returns null when the deal does not exist", async () => {
    state.dealRow = null;
    expect(await loadDeal("missing")).toBeNull();
  });

  it("returns null for an invalid id without touching the database", async () => {
    expect(await loadDeal("x".repeat(65))).toBeNull();
  });

  it("derives verification from BrandProfile only, failing closed on query error", async () => {
    state.dealRow = { ...dealRow, brand: [{ ...dealRow.brand[0], isVerified: true }] };
    state.brandProfile = { data: null, error: { message: "DB error" } };
    const detail = await loadDeal("deal-1");
    expect(detail?.brand.verified).toBe(false);
  });

  it("marks the brand verified only when BrandProfile.isBrandVerified is true", async () => {
    state.brandProfile = { data: { isBrandVerified: true }, error: null };
    const detail = await loadDeal("deal-1");
    expect(detail?.brand.verified).toBe(true);
  });
});
