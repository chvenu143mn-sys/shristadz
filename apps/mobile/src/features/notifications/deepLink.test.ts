import { describe, expect, it } from "vitest";
import { resolveNotificationRoute } from "./deepLink";

describe("resolveNotificationRoute", () => {
  it("maps exact routes", () => {
    expect(resolveNotificationRoute("/activity")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("/settings")).toEqual({ route: "/settings", screen: "Settings" });
    expect(resolveNotificationRoute("/feed")).toEqual({ route: "/feed", screen: "Feed" });
  });

  it("maps prefixed routes with an id", () => {
    expect(resolveNotificationRoute("/video/abc123")).toEqual({
      route: "/video/",
      screen: "Video",
      params: { id: "abc123" },
    });
    expect(resolveNotificationRoute("/product/xyz")).toEqual({
      route: "/product/",
      screen: "Product",
      params: { id: "xyz" },
    });
    expect(resolveNotificationRoute("/u/user1")).toEqual({
      route: "/u/",
      screen: "Profile",
      params: { username: "user1" },
    });
    expect(resolveNotificationRoute("/legal/privacy")).toEqual({
      route: "/legal/",
      screen: "Legal",
      params: { slug: "privacy" },
    });
  });

  it("rejects lookalike prefixes (boundary match)", () => {
    // Mirrors the server test: /video-evil must NOT match the /video/ prefix
    expect(resolveNotificationRoute("/video-evil")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("/video")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("/product-extra")).toEqual({ route: "/activity", screen: "Activity" });
  });

  it("falls back for unknown routes", () => {
    expect(resolveNotificationRoute("/nonexistent")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("/video/")).toEqual({ route: "/activity", screen: "Activity" });
  });

  it("rejects absolute URLs, protocol-relative, backslash, traversal and junk", () => {
    expect(resolveNotificationRoute("https://evil.com/x")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("//evil.com/video/abc")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("/video/..%2f..")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("/video/../")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("/video\\escape")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("")).toEqual({ route: "/activity", screen: "Activity" });
    expect(resolveNotificationRoute("http://x/activity")).toEqual({ route: "/activity", screen: "Activity" });
  });
});
