import { describe, it, expect } from "vitest";
import { validateCreatorApplicationFields } from "./applications";

describe("validateCreatorApplicationFields — presence-aware patch", () => {
  it("omits optional keys that were not supplied", () => {
    const r = validateCreatorApplicationFields({ displayName: "AB" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.displayName).toBe("AB");
    expect("tagline" in r.value).toBe(false);
    expect("audienceSize" in r.value).toBe(false);
    expect("contentLanguages" in r.value).toBe(false);
    expect("equipment" in r.value).toBe(false);
  });

  it("normalizes blank strings to null (explicit clear)", () => {
    const r = validateCreatorApplicationFields({ displayName: "AB", tagline: "", motivation: "  " });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tagline).toBeNull();
    expect(r.value.motivation).toBeNull();
  });

  it("keeps explicit null lists as null", () => {
    const r = validateCreatorApplicationFields({ displayName: "AB", contentLanguages: null, portfolioUrls: null });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.contentLanguages).toBeNull();
    expect(r.value.portfolioUrls).toBeNull();
  });

  it("keeps supplied empty lists as []", () => {
    const r = validateCreatorApplicationFields({ displayName: "AB", contentLanguages: [] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.contentLanguages).toEqual([]);
  });

  it("still validates controlled values", () => {
    expect(validateCreatorApplicationFields({ displayName: "AB", audienceSize: "1billion" }).ok).toBe(false);
    expect(validateCreatorApplicationFields({ displayName: "AB", contentFormats: ["meme"] }).ok).toBe(false);
    expect(validateCreatorApplicationFields({ displayName: "AB", publishFrequency: "hourly" }).ok).toBe(false);
  });

  it("still requires a display name", () => {
    expect(validateCreatorApplicationFields({}).ok).toBe(false);
    expect(validateCreatorApplicationFields({ displayName: "AB" }).ok).toBe(true);
  });
});
