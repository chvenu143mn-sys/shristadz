import { describe, it, expect } from "vitest";
import { productDetailFromRpc } from "./productDetail";

const raw = {
  product: { id: "p1", title: "CeraVe Cleanser", url: "https://amazon.in/dp/B0ABC?utm_source=x", price: "899", imageUrl: "https://img/p.jpg", description: "Gentle cleanser", isAffiliate: true, videoId: "v1" },
  video: { id: "v1", title: "Review", thumbnailUrl: "https://img/t.jpg", duration: 48, viewCount: 10, likeCount: 2, commentCount: 1, category: "Beauty" },
  creator: { id: "u1", username: "priya", displayName: "Priya", image: null, isVerified: false, followerCount: 5 },
  siblings: [{ id: "p2", title: "Moisturizer", url: "https://amazon.in/dp/B0DEF", price: "499", imageUrl: null, isAffiliate: false, videoId: "v1" }],
};

describe("productDetailFromRpc", () => {
  it("maps product + video + creator + siblings", () => {
    const d = productDetailFromRpc(raw)!;
    expect(d.product.title).toBe("CeraVe Cleanser");
    expect(d.product.isAffiliate).toBe(true);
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
