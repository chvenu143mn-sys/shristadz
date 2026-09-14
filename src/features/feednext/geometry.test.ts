import { describe, expect, it } from "vitest";
import { deriveFeedGeometry, FEED_CONSTANTS } from "./geometry";

describe("deriveFeedGeometry", () => {
  it("keeps the mobile product dock reservation fixed even if dock content measures taller", () => {
    const base = deriveFeedGeometry({
      width: 390,
      height: 844,
      safeTop: 0,
      safeBottom: 0,
      isDesktop: false,
      isTablet: false,
      hasProduct: true,
      chromeHeight: 64,
    });

    const withOverflowingDock = deriveFeedGeometry({
      width: 390,
      height: 844,
      safeTop: 0,
      safeBottom: 0,
      isDesktop: false,
      isTablet: false,
      hasProduct: true,
      chromeHeight: 64,
      dockHeight: 148,
    });

    expect(withOverflowingDock.dockBottom).toBe(base.dockBottom);
    expect(withOverflowingDock.dockTop).toBe(base.dockTop);
    expect(withOverflowingDock.contentBlockMaxBottom).toBe(base.contentBlockMaxBottom);
    expect(withOverflowingDock.contentInsetBottom).toBe(64 + FEED_CONSTANTS.dockGap + FEED_CONSTANTS.dockHeight);
  });
});
