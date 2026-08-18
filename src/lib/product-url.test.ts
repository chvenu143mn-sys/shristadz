import { describe, it, expect } from "vitest";
import { detectAffiliate } from "./product-url";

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