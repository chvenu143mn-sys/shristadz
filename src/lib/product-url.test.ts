import { describe, it, expect, vi } from "vitest";
import {
  asCommerceDisclosure,
  checkedLabel,
  destinationDomain,
  detectAffiliate,
  disclosureLabel,
  isAllowedProductUrl,
  isKnownMarketplace,
  parseStore,
} from "./product-url";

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

describe("isKnownMarketplace", () => {
  it("accepts allowlisted domains and myshopify subdomains", () => {
    expect(isKnownMarketplace("https://amazon.in/dp/B0ABC")).toBe(true);
    expect(isKnownMarketplace("https://brandstore.myshopify.com/products/x")).toBe(true);
    expect(isKnownMarketplace("https://myshopify.com")).toBe(true);
  });
  it("rejects query/fragment smuggling of the allowlist marker", () => {
    expect(isKnownMarketplace("https://evil.com/?x=.myshopify.com")).toBe(false);
    expect(isKnownMarketplace("https://evil.com/#.myshopify.com")).toBe(false);
    expect(isKnownMarketplace("https://evil.com/?next=https://brand.myshopify.com")).toBe(false);
  });
  it("rejects lookalike hosts", () => {
    expect(isKnownMarketplace("https://myshopify.com.evil.com/x")).toBe(false);
    expect(isKnownMarketplace("https://evil-myshopify.com/x")).toBe(false);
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

describe("asCommerceDisclosure", () => {
  it("accepts the three known values", () => {
    expect(asCommerceDisclosure("SELF_PURCHASED")).toBe("SELF_PURCHASED");
    expect(asCommerceDisclosure("AFFILIATE")).toBe("AFFILIATE");
    expect(asCommerceDisclosure("PAID_PARTNERSHIP")).toBe("PAID_PARTNERSHIP");
  });
  it("rejects unknown, wrong-case, and non-string input", () => {
    expect(asCommerceDisclosure("SPONSORED")).toBeNull();
    expect(asCommerceDisclosure("affiliate")).toBeNull();
    expect(asCommerceDisclosure(42)).toBeNull();
    expect(asCommerceDisclosure(null)).toBeNull();
    expect(asCommerceDisclosure(undefined)).toBeNull();
  });
});

describe("disclosureLabel", () => {
  it("returns human-friendly copy for each disclosure kind", () => {
    expect(disclosureLabel("SELF_PURCHASED")).toBe("Creator bought this themselves");
    expect(disclosureLabel("AFFILIATE")).toContain("commission");
    expect(disclosureLabel("PAID_PARTNERSHIP")).toContain("brand");
  });
});

describe("checkedLabel", () => {
  it("returns null for missing, empty, or invalid dates", () => {
    expect(checkedLabel(null)).toBeNull();
    expect(checkedLabel(undefined)).toBeNull();
    expect(checkedLabel("")).toBeNull();
    expect(checkedLabel("not-a-date")).toBeNull();
  });
  it("says today for same-day checks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-20T09:00:00"));
    expect(checkedLabel("2026-08-20T02:00:00Z")).toBe("Link checked today");
    vi.useRealTimers();
  });
  it("shows day and month for same-year checks", () => {
    expect(checkedLabel("2026-05-04T00:00:00Z")).toBe("Link checked 4 May");
  });
  it("adds the year for older checks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-20T09:00:00"));
    expect(checkedLabel("2020-05-04T00:00:00Z")).toBe("Link checked 4 May 2020");
    vi.useRealTimers();
  });
});