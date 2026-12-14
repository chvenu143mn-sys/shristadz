import { describe, expect, it } from "vitest";
import { normalizePriceInput, parsePriceInput } from "./pricing";

describe("parsePriceInput", () => {
  it("accepts plain, comma-grouped and rupee-prefixed amounts", () => {
    expect(parsePriceInput("1299")).toBe(1299);
    expect(parsePriceInput("1,299")).toBe(1299);
    expect(parsePriceInput("₹1,999")).toBe(1999);
    expect(parsePriceInput(" 1 299 ")).toBe(1299);
    expect(parsePriceInput("1299.5")).toBe(1299.5);
  });

  it("rejects anything that is not an amount", () => {
    expect(parsePriceInput("")).toBeNull();
    expect(parsePriceInput("abc")).toBeNull();
    expect(parsePriceInput("12.345")).toBeNull();
    expect(parsePriceInput("-5")).toBeNull();
  });
});

describe("normalizePriceInput", () => {
  // The publish payload goes through POST /api/videos, whose PRICE_RE only
  // accepts a bare amount. The sheet happily accepts "1,299" and "₹1,299",
  // so the payload has to forward the parsed number or publish 400s after the
  // whole upload has already run.
  it("strips grouping, currency and whitespace for the publish payload", () => {
    expect(normalizePriceInput("1,299")).toBe("1299");
    expect(normalizePriceInput("₹1,999")).toBe("1999");
    expect(normalizePriceInput(" 1 299 ")).toBe("1299");
    expect(normalizePriceInput("1299.50")).toBe("1299.5");
    expect(normalizePriceInput("1299")).toBe("1299");
  });

  it("returns an empty string for input the server would reject anyway", () => {
    expect(normalizePriceInput("")).toBe("");
    expect(normalizePriceInput("free")).toBe("");
    expect(normalizePriceInput("12.345")).toBe("");
  });
});
