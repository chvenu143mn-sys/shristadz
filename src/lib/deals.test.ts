import { describe, it, expect } from "vitest";
import { validateDealInput, dealStatusTransitionOk, DEAL_TRANSITIONS, mapDealCard } from "./deals";

const valid = {
  title: "Wireless earbuds at 40% off",
  url: "https://www.amazon.in/dp/B0TEST123",
  description: "Limited time only",
  imageUrl: "https://cdn.getnayi.com/deal.jpg",
  mrp: 4999,
  salePrice: 2999,
  couponCode: "GET40",
  startsAt: "2026-10-05T00:00:00.000Z",
  endsAt: "2026-10-20T00:00:00.000Z",
  categoryId: "cat-1",
  videoId: null,
};

describe("validateDealInput", () => {
  it("accepts a valid deal and normalizes fields", () => {
    const r = validateDealInput(valid);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.title).toBe("Wireless earbuds at 40% off");
    expect(r.value.mrp).toBe(4999);
    expect(r.value.salePrice).toBe(2999);
    expect(r.value.endsAt).toBe("2026-10-20T00:00:00.000Z");
  });

  it("drops any client-supplied status field (server forces PENDING_REVIEW)", () => {
    const r = validateDealInput({ ...valid, status: "ACTIVE", role: "ADMIN" });
    expect(r.ok).toBe(true);
    expect(Object.keys((r as { value: object }).value)).not.toContain("status");
  });

  it("rejects non-marketplace http urls", () => {
    expect(validateDealInput({ ...valid, url: "http://evil.example/deal" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, url: "https://evil.example/deal" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, url: "https://shop.example.com" }).ok).toBe(false);
  });

  it("accepts an approved marketplace url", () => {
    expect(validateDealInput({ ...valid, url: "https://www.flipkart.com/p/itm/abc" }).ok).toBe(true);
  });

  it("rejects title outside 3-80 chars", () => {
    expect(validateDealInput({ ...valid, title: "ab" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, title: "x".repeat(81) }).ok).toBe(false);
  });

  it("rejects salePrice >= mrp when both present", () => {
    expect(validateDealInput({ ...valid, salePrice: 4999 }).ok).toBe(false);
    expect(validateDealInput({ ...valid, salePrice: 5999 }).ok).toBe(false);
    expect(validateDealInput({ ...valid, mrp: null, salePrice: 2999 }).ok).toBe(true);
  });

  it("rejects endsAt not after startsAt", () => {
    expect(
      validateDealInput({ ...valid, endsAt: "2026-10-04T00:00:00.000Z" }).ok
    ).toBe(false);
  });

  it("caps endsAt at 365 days out", () => {
    expect(
      validateDealInput({ ...valid, endsAt: "2028-01-01T00:00:00.000Z" }).ok
    ).toBe(false);
  });

  it("rejects coupon codes outside [A-Za-z0-9_-]{1,32}", () => {
    expect(validateDealInput({ ...valid, couponCode: "BAD CODE!" }).ok).toBe(false);
    expect(validateDealInput({ ...valid, couponCode: null }).ok).toBe(true);
  });

  it("requires title and url", () => {
    expect(validateDealInput({}).ok).toBe(false);
    expect(validateDealInput({ ...valid, url: undefined }).ok).toBe(false);
  });
});

describe("mapDealCard", () => {
  it("maps flat RPC rows (brand_name...) to the nested brand shape the client renders", () => {
    const row = {
      id: "d1",
      title: "Deal title",
      description: null,
      url: "https://www.amazon.in/dp/X",
      imageUrl: null,
      mrp: 999,
      salePrice: 599,
      discountPercent: 40,
      couponCode: "X",
      endsAt: "2026-10-07T00:00:00Z",
      viewCount: 0,
      tapCount: 1,
      createdAt: "2026-10-04T00:00:00Z",
      brandId: "u1",
      brand_name: "Acme",
      brand_username: "acme",
      brand_image: "https://cdn.getnayi.com/a.png",
      brand_verified: true,
    };
    const card = mapDealCard(row);
    expect(card.brand).toEqual({
      id: "u1",
      name: "Acme",
      username: "acme",
      image: "https://cdn.getnayi.com/a.png",
      verified: true,
    });
    expect(card.discountPercent).toBe(40);
    expect(card.title).toBe("Deal title");
  });

  it("survives missing brand fields without throwing", () => {
    const card = mapDealCard({ id: "d2", title: "T", url: "https://www.amazon.in/dp/Y" });
    expect(card.brand.name).toBe("Brand");
    expect(card.brand.verified).toBe(false);
    expect(card.mrp).toBeNull();
  });

  it("maps brand_verified=false to unverified (BrandProfile.isBrandVerified is the source)", () => {
    const card = mapDealCard({
      id: "d3",
      title: "Deal",
      url: "https://www.amazon.in/dp/Z",
      brand_name: "Acme",
      brand_username: "acme",
      brand_verified: false,
    });
    expect(card.brand.verified).toBe(false);
  });
});

describe("status transitions", () => {
  it("matches the spec state machine", () => {
    expect(dealStatusTransitionOk("DRAFT", "PENDING_REVIEW")).toBe(true);
    expect(dealStatusTransitionOk("DRAFT", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("DRAFT", "ACTIVE")).toBe(false);
    expect(dealStatusTransitionOk("PENDING_REVIEW", "ACTIVE")).toBe(true);
    expect(dealStatusTransitionOk("PENDING_REVIEW", "DRAFT")).toBe(true);
    expect(dealStatusTransitionOk("PENDING_REVIEW", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("ACTIVE", "EXPIRED")).toBe(true);
    expect(dealStatusTransitionOk("ACTIVE", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("ACTIVE", "DRAFT")).toBe(false);
    expect(dealStatusTransitionOk("EXPIRED", "ACTIVE")).toBe(true);
    expect(dealStatusTransitionOk("EXPIRED", "ARCHIVED")).toBe(true);
    expect(dealStatusTransitionOk("ARCHIVED", "ACTIVE")).toBe(false);
    expect(dealStatusTransitionOk("ARCHIVED", "DRAFT")).toBe(false);
  });

  it("has no transition out of ARCHIVED", () => {
    expect(DEAL_TRANSITIONS.ARCHIVED).toHaveLength(0);
  });
});
