import { describe, it, expect } from "vitest";
import { DEAL_STATUSES, dealTransitionOk, isAllowedProductUrl, isInSet, USER_ROLES } from "./validate";

describe("deal statuses", () => {
  it("accepts the five statuses case-insensitively via isInSet", () => {
    expect(isInSet("pending_review", DEAL_STATUSES)).toBe(true);
    expect(isInSet("ACTIVE", DEAL_STATUSES)).toBe(true);
    expect(isInSet("LIVE", DEAL_STATUSES)).toBe(false);
  });

  it("enforces the spec state machine", () => {
    expect(dealTransitionOk("DRAFT", "ACTIVE")).toBe(false);
    expect(dealTransitionOk("PENDING_REVIEW", "ACTIVE")).toBe(true);
    expect(dealTransitionOk("ACTIVE", "EXPIRED")).toBe(true);
    expect(dealTransitionOk("EXPIRED", "ACTIVE")).toBe(true);
    expect(dealTransitionOk("ARCHIVED", "ACTIVE")).toBe(false);
    expect(dealTransitionOk("UNKNOWN", "ACTIVE")).toBe(false);
  });

  it("keeps role vocabulary intact", () => {
    expect(isInSet("brand", USER_ROLES)).toBe(true);
  });
});

describe("isAllowedProductUrl (admin write-path mirror of src/lib/product-url)", () => {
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
    expect(isAllowedProductUrl("https://notamazon.in/dp/x")).toBe(false);
  });

  it("rejects malformed input", () => {
    expect(isAllowedProductUrl("not a url")).toBe(false);
    expect(isAllowedProductUrl("")).toBe(false);
  });
});
