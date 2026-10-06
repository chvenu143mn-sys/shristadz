import { describe, expect, it } from "vitest";
import { validateBrandApplication, mapSubmitError } from "./applications";

const valid = {
  brandName: "Aurora Labs",
  website: "auroralabs.in",
  category: "Beauty",
  contactEmail: "founder@auroralabs.in",
  pitch: "Clean skincare made in India, tested by real customers.",
};

describe("validateBrandApplication", () => {
  it("accepts a valid payload and normalizes the website scheme", () => {
    const r = validateBrandApplication(valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.website).toBe("https://auroralabs.in");
  });
  it("rejects brandName outside 3–80", () => {
    expect(validateBrandApplication({ ...valid, brandName: "ab" }).ok).toBe(false);
    expect(validateBrandApplication({ ...valid, brandName: "x".repeat(81) }).ok).toBe(false);
  });
  it("rejects an invalid contactEmail", () => {
    expect(validateBrandApplication({ ...valid, contactEmail: "nope" }).ok).toBe(false);
  });
  it("rejects pitch over 240 and blank required fields", () => {
    expect(validateBrandApplication({ ...valid, pitch: "x".repeat(241) }).ok).toBe(false);
    expect(validateBrandApplication({ ...valid, category: "   " }).ok).toBe(false);
  });
});

describe("mapSubmitError", () => {
  it("passes the RPC's friendly messages through", () => {
    expect(mapSubmitError("A review is already in progress for your application.")).toMatch(/already in progress/);
    expect(mapSubmitError("Application limit reached — you can apply again after 2026-11-01.")).toMatch(/2026-11-01/);
    expect(mapSubmitError("Your account is not eligible to apply.")).toMatch(/not eligible/);
  });
  it("hides unknown internals", () => {
    expect(mapSubmitError('constraint "BrandApplication_pending_uniq"')).toBe(
      "We couldn't submit your application. Please try again.");
    expect(mapSubmitError(null)).toBe("We couldn't submit your application. Please try again.");
  });
});
