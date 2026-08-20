import { describe, it, expect } from "vitest";
import { destinationDomain, detectAffiliate, isAllowedProductUrl, parseStore } from "./product-url";

describe("parseStore", () => {
  it("resolves known Indian marketplace profiles", () => {
    expect(parseStore("https://www.nykaa.com/x")?.ctaLabel).toBe("View on Nykaa");
    expect(parseStore("https://amazon.in/dp/B0ABC")?.ctaLabel).toBe("Open Amazon India");
  });
  it("labels unknown stores as brand store", () => {
    const s = parseStore("https://smallbrandstore.com/product");
    expect(s?.ctaLabel).toBe("Visit Brand Store");
    expect(s?.approved).toBe(false);
  });
  it("rejects non-https", () => {
    expect(parseStore("http://amazon.in/x")).toBeNull();
  });
  it("returns null on malformed input", () => {
    expect(parseStore("not a url")).toBeNull();
  });
});

describe("isAllowedProductUrl", () => {
  it("accepts approved marketplaces over https", () => {
    expect(isAllowedProductUrl("https://amazon.in/dp/B0ABC")).toBe(true);
    expect(isAllowedProductUrl("https://www.flipkart.com/item/x")).toBe(true);
    expect(isAllowedProductUrl("https://myntra.com/p/123")).toBe(true);
  });
  it("accepts myshopify storefront subdomains", () => {
    expect(isAllowedProductUrl("https://brandstore.myshopify.com/products/x")).toBe(true);
  });
  it("rejects non-https links even on approved domains", () => {
    expect(isAllowedProductUrl("http://amazon.in/dp/B0ABC")).toBe(false);
    expect(isAllowedProductUrl("ftp://amazon.in/x")).toBe(false);
  });
  it("rejects domains outside the allowlist", () => {
    expect(isAllowedProductUrl("https://evil-phish.com/deal")).toBe(false);
    expect(isAllowedProductUrl("https://example.com/product/1")).toBe(false);
  });
  it("rejects lookalike and spoof domains", () => {
    expect(isAllowedProductUrl("https://amazon.in.evil.com/deal")).toBe(false);
    expect(isAllowedProductUrl("https://amazon.in@evil.com")).toBe(false);
    expect(isAllowedProductUrl("https://amaz0n.in/dp/x")).toBe(false);
  });
  it("rejects malformed input", () => {
    expect(isAllowedProductUrl("not a url")).toBe(false);
    expect(isAllowedProductUrl("")).toBe(false);
  });
});

describe("destinationDomain", () => {
  it("returns the registered destination domain for https links", () => {
    expect(destinationDomain("https://www.amazon.in/dp/B0ABC")).toBe("amazon.in");
    expect(destinationDomain("https://brand.myshopify.com/p/x")).toBe("myshopify.com");
  });
  it("returns null for non-https links", () => {
    expect(destinationDomain("http://amazon.in/x")).toBeNull();
  });
  it("returns the real domain for spoof attempts", () => {
    expect(destinationDomain("https://amazon.in.evil.com")).toBe("evil.com");
  });
  it("returns null on malformed input", () => {
    expect(destinationDomain("not a url")).toBeNull();
  });
});

describe("detectAffiliate", () => {
  it("flags amazon tag params", () => {
    expect(detectAffiliate("https://amazon.in/dp/B0ABC?tag=shristy-21")).toBe(true);
  });
  it("flags known affiliate params", () => {
    expect(detectAffiliate("https://brand.com/x?aff_id=123")).toBe(true);
    expect(detectAffiliate("https://brand.com/x?cjevent=abc")).toBe(true);
  });
  it("does not flag clean urls", () => {
    expect(detectAffiliate("https://brand.com/product/123")).toBe(false);
    expect(detectAffiliate("https://amazon.in/dp/B0ABC")).toBe(false);
  });
  it("returns false on malformed input", () => {
    expect(detectAffiliate("not a url")).toBe(false);
  });
});