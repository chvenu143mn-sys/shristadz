import { describe, it, expect } from "vitest";
import { productDetailFromRpc } from "./productDetail";

const raw = {
  product: { id: "p1", title: "CeraVe Cleanser", url: "https://amazon.in/dp/B0ABC?utm_source=x", price: "899", mrp: "1099", discountPercent: "18", couponCode: "SAVE100", couponLabel: "Extra ₹100 off", imageUrl: "https://img/p.jpg", realImageUrl: "https://img/real.jpg", description: "Gentle cleanser", isAffiliate: true, videoId: "v1" },
  video: { id: "v1", title: "Review", thumbnailUrl: "https://img/t.jpg", duration: 48, viewCount: 10, likeCount: 2, commentCount: 1, category: "Beauty" },
  creator: { id: "u1", username: "priya", displayName: "Priya", image: null, isVerified: false, followerCount: 5 },
  siblings: [{ id: "p2", title: "Moisturizer", url: "https://amazon.in/dp/B0DEF", price: "499", mrp: null, discountPercent: null, couponCode: null, imageUrl: null, realImageUrl: null, description: null, isAffiliate: false, videoId: "v1" }],
};

describe("productDetailFromRpc", () => {
  it("maps product + video + creator + siblings", () => {
    const d = productDetailFromRpc(raw)!;
    expect(d.product.title).toBe("CeraVe Cleanser");
    expect(d.product.isAffiliate).toBe(true);
    expect(d.product.mrp).toBe("1099");
    expect(d.product.discountPercent).toBe("18");
    expect(d.product.couponCode).toBe("SAVE100");
    expect(d.product.clickCount).toBe(0);
    expect(d.product.realImageUrl).toBe("https://img/real.jpg");
    expect(d.video!.category).toBe("Beauty");
    expect(d.creator!.username).toBe("priya");
    expect(d.siblings).toHaveLength(1);
    expect(d.siblings[0].id).toBe("p2");
  });

  it("returns null for empty payload", () => {
    expect(productDetailFromRpc(null)).toBeNull();
  });

  it("stringifies numeric price from Postgres", () => {
    const d = productDetailFromRpc({ ...raw, product: { ...raw.product, price: 899 } })!;
    expect(d.product.price).toBe("899");
  });

  it("sanitizes affiliate url", () => {
    const d = productDetailFromRpc(raw)!;
    expect(d.product.url).toBe("https://amazon.in/dp/B0ABC");
  });

  it("derives store info for cta labels", () => {
    const d = productDetailFromRpc(raw)!;
    expect(d.product.store?.ctaLabel).toBe("Open Amazon India");
    expect(d.product.store?.approved).toBe(true);
  });

  it("maps verdict and link-trust fields", () => {
    const d = productDetailFromRpc({
      ...raw,
      product: {
        ...raw.product,
        goodFor: "Dry skin",
        skipIf: "Sensitive to fragrance",
        storeName: "Nykaa",
        urlCheckedAt: "2026-08-08T10:00:00.000Z",
      },
    })!;
    expect(d.product.goodFor).toBe("Dry skin");
    expect(d.product.skipIf).toBe("Sensitive to fragrance");
    expect(d.product.storeName).toBe("Nykaa");
    expect(d.product.urlCheckedAt).toBe("2026-08-08T10:00:00.000Z");
  });

  it("normalizes missing verdict fields to null", () => {
    const d = productDetailFromRpc(raw)!;
    expect(d.product.goodFor).toBeNull();
    expect(d.product.skipIf).toBeNull();
    expect(d.product.storeName).toBeNull();
    expect(d.product.urlCheckedAt).toBeNull();
    expect(d.video!.disclosure).toBeNull();
  });

  it("maps and validates video disclosure", () => {
    const d = productDetailFromRpc({
      ...raw,
      video: { ...raw.video, disclosure: "PAID_PARTNERSHIP" },
    })!;
    expect(d.video!.disclosure).toBe("PAID_PARTNERSHIP");

    const bogus = productDetailFromRpc({
      ...raw,
      video: { ...raw.video, disclosure: "SPONSORED" },
    })!;
    expect(bogus.video!.disclosure).toBeNull();
  });

  it("detects affiliate from url params when flag is false", () => {
    const d = productDetailFromRpc({
      ...raw,
      product: { ...raw.product, isAffiliate: false, url: "https://brand.com/x?tag=shristy-21" },
    })!;
    expect(d.product.isAffiliate).toBe(true);
  });

  it("marks unapproved stores", () => {
    const d = productDetailFromRpc({
      ...raw,
      product: { ...raw.product, url: "https://smallbrandstore.com/p" },
    })!;
    expect(d.product.store?.approved).toBe(false);
    expect(d.product.store?.ctaLabel).toBe("Visit Brand Store");
  });
});
