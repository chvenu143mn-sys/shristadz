import { describe, expect, it } from "vitest";
import { buildNotificationRoute, isSafeInternalRoute } from "./routes";

describe("isSafeInternalRoute", () => {
  it("accepts allowlisted internal routes", () => {
    expect(isSafeInternalRoute("/video/abc")).toBe(true);
    expect(isSafeInternalRoute("/u/venu")).toBe(true);
    expect(isSafeInternalRoute("/activity")).toBe(true);
    expect(isSafeInternalRoute("/feed?product=p1")).toBe(true);
  });

  it("rejects a lookalike that only shares a string prefix", () => {
    // The whole point of boundary matching.
    expect(isSafeInternalRoute("/video-evil")).toBe(false);
    expect(isSafeInternalRoute("/feedX")).toBe(false);
  });

  it("rejects off-origin and scheme smuggling", () => {
    expect(isSafeInternalRoute("//evil.com/video/1")).toBe(false);
    expect(isSafeInternalRoute("https://evil.com/video/1")).toBe(false);
    expect(isSafeInternalRoute("javascript:alert(1)")).toBe(false);
    expect(isSafeInternalRoute("/\\evil.com")).toBe(false);
  });

  it("rejects traversal and junk", () => {
    expect(isSafeInternalRoute("/video/../../etc")).toBe(false);
    expect(isSafeInternalRoute("")).toBe(false);
    expect(isSafeInternalRoute(null)).toBe(false);
    expect(isSafeInternalRoute(123)).toBe(false);
  });
});

describe("buildNotificationRoute", () => {
  it("routes social types to their target", () => {
    expect(buildNotificationRoute("LIKE", { videoId: "v1" })).toBe("/video/v1");
    expect(buildNotificationRoute("FOLLOW", { actorUsername: "venu" })).toBe("/u/venu");
    expect(buildNotificationRoute("PRICE_DROP", { productId: "p1" })).toBe("/product/p1");
  });

  it("handles the legacy lowercase types", () => {
    expect(buildNotificationRoute("legal", { slug: "privacy" })).toBe("/legal/privacy");
    expect(buildNotificationRoute("broadcast", { destination: "/video/v9" })).toBe("/video/v9");
  });

  it("falls back when an identifier is missing", () => {
    expect(buildNotificationRoute("LIKE", {})).toBe("/activity");
    expect(buildNotificationRoute("LIKE", null)).toBe("/activity");
  });

  it("refuses an unsafe broadcast destination", () => {
    expect(buildNotificationRoute("broadcast", { destination: "https://evil.com" })).toBe("/activity");
    expect(buildNotificationRoute("broadcast", { destination: "/video-evil" })).toBe("/activity");
  });

  it("rejects identifiers that are not a single safe segment", () => {
    expect(buildNotificationRoute("LIKE", { videoId: "../../etc" })).toBe("/activity");
    expect(buildNotificationRoute("FOLLOW", { actorUsername: "a/b" })).toBe("/activity");
  });
});
