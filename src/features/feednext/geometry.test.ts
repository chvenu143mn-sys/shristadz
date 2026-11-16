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
      hasRail: false,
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
      hasRail: false,
      hasProduct: true,
      chromeHeight: 64,
      dockHeight: 148,
    });

    expect(withOverflowingDock.dockBottom).toBe(base.dockBottom);
    expect(withOverflowingDock.dockTop).toBe(base.dockTop);
    expect(withOverflowingDock.contentBlockMaxBottom).toBe(base.contentBlockMaxBottom);
    expect(withOverflowingDock.contentInsetBottom).toBe(64 + FEED_CONSTANTS.dockGap + FEED_CONSTANTS.dockHeight);
  });

  it("suppresses the dock when the container rail is present (M17)", () => {
    const withRail = deriveFeedGeometry({
      width: 440,
      height: 844,
      safeTop: 0,
      safeBottom: 0,
      isDesktop: true,
      isTablet: false,
      hasRail: true,
      hasProduct: true,
      chromeHeight: null,
    });
    const noRail = deriveFeedGeometry({
      width: 440,
      height: 844,
      safeTop: 0,
      safeBottom: 0,
      isDesktop: false,
      isTablet: true,
      hasRail: false,
      hasProduct: true,
      chromeHeight: null,
    });

    // With the rail, products live in the side panel — no dock reservation.
    expect(withRail.dockBottom).toBeNull();
    expect(withRail.dockTop).toBeNull();
    // Without the rail (tablet < 952px), the dock is reserved.
    expect(noRail.dockBottom).not.toBeNull();
    expect(noRail.dockTop).not.toBeNull();
  });
});
