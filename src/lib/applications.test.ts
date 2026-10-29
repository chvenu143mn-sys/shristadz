import { describe, expect, it } from "vitest";
import {
  CREATOR_APPLICATION_LIMITS,
  validateBrandApplication,
  validateCreatorDisplayName,
  mapSubmitError,
} from "./applications";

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

describe("validateCreatorDisplayName", () => {
  const [min, max] = CREATOR_APPLICATION_LIMITS.displayName;

  it("accepts and trims a name inside the bounds", () => {
    const r = validateCreatorDisplayName("  Asha Rao  ");
    expect(r).toEqual({ ok: true, value: "Asha Rao" });
    expect(validateCreatorDisplayName("a".repeat(min)).ok).toBe(true);
    expect(validateCreatorDisplayName("a".repeat(max)).ok).toBe(true);
  });

  it("rejects below the minimum", () => {
    expect(validateCreatorDisplayName("a".repeat(min - 1))).toEqual({
      ok: false,
      error: "Display name must be at least 2 characters.",
    });
    expect(validateCreatorDisplayName("   ")).toEqual({
      ok: false,
      error: "Display name must be at least 2 characters.",
    });
    expect(validateCreatorDisplayName("").ok).toBe(false);
    expect(validateCreatorDisplayName(undefined).ok).toBe(false);
    expect(validateCreatorDisplayName(null).ok).toBe(false);
  });

  it("rejects above the maximum", () => {
    expect(validateCreatorDisplayName("a".repeat(max + 1))).toEqual({
      ok: false,
      error: "Display name must be 50 characters or less.",
    });
  });

  it("rejects non-string input rather than coercing it", () => {
    expect(validateCreatorDisplayName(12345).ok).toBe(false);
    expect(validateCreatorDisplayName({ length: 20 }).ok).toBe(false);
  });
});

describe("mapSubmitError", () => {
  it("passes the RPC's friendly messages through", () => {
    expect(mapSubmitError("A review is already in progress for your application.")).toMatch(/already in progress/);
    expect(mapSubmitError("Application limit reached  -  you can apply again after 2026-11-01.")).toMatch(/2026-11-01/);
    expect(mapSubmitError("Your account is not eligible to apply.")).toMatch(/not eligible/);
    expect(mapSubmitError("A brand with that name already exists. Please choose a different one.")).toMatch(/already exists/);
    expect(mapSubmitError("Unauthorized")).toBe("Unauthorized");
  });

  it("passes through server-side validation messages that match client validation", () => {
    expect(mapSubmitError("Brand name must be 3–80 characters.")).toMatch(/Brand name must/);
    expect(mapSubmitError("Enter a valid website (e.g. yourbrand.com).")).toMatch(/Enter a valid website/);
    expect(mapSubmitError("Choose a category.")).toBe("Choose a category.");
    expect(mapSubmitError("Enter a valid contact email.")).toMatch(/Enter a valid contact email/);
    expect(mapSubmitError("Pitch must be 10–240 characters.")).toMatch(/Pitch must/);
  });

  it("hides unknown internals", () => {
    expect(mapSubmitError('constraint "BrandApplication_pending_uniq"')).toBe(
      "We couldn't submit your application. Please try again.");
    expect(mapSubmitError(null)).toBe("We couldn't submit your application. Please try again.");
  });
});
