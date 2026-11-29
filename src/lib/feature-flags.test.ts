import { describe, expect, it } from "vitest";
import { FEATURE_FLAG_NAMES, isFeatureEnabled } from "./feature-flags";

describe("isFeatureEnabled", () => {
  it("defaults unknown and known flags to false", () => {
    expect(isFeatureEnabled("feed.rail", {})).toBe(false);
    expect(isFeatureEnabled("unknown", { FEATURE_FLAGS: "feed.rail=1" })).toBe(false);
  });

  it("enables only known flags explicitly set to 1/true", () => {
    expect(isFeatureEnabled("feed.rail", { FEATURE_FLAGS: "feed.rail=1" })).toBe(true);
    expect(isFeatureEnabled("feed.rail", { FEATURE_FLAGS: "feed.rail=true" })).toBe(true);
    expect(isFeatureEnabled("feed.rail", { FEATURE_FLAGS: "feed.rail=0" })).toBe(false);
  });

  it("parses comma-separated pairs and ignores whitespace", () => {
    expect(FEATURE_FLAG_NAMES).toContain("upload.tus");
    expect(isFeatureEnabled("upload.tus", { FEATURE_FLAGS: " feed.rail=0, upload.tus = 1 " })).toBe(true);
  });
});
