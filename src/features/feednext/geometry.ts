import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export const FEED_CONSTANTS = {
  safeAreaTop: 44,
  safeAreaBottom: 20,
  navHeightContent: 56,
  dockHeight: 84,
  dockGap: 10,
  railGapToDock: 14,
  topBarHeight: 40,
  productImage: 56,
  hitMin: 44,
  textOuterInset: 14,
  dockOuterInset: 12,
  railRightInset: 12,
  contentGapToDock: 12,
  contentGapToNav: 10,
  topBarGap: 10,
  desktopMaxWidth: 440,
} as const;

export type FeedGeometryInput = {
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  hasProduct: boolean;
  isDesktop: boolean;
};

export type FeedGeometry = {
  width: number;
  height: number;
  isDesktop: boolean;
  safeTop: number;
  safeBottom: number;
  topBarTop: number;
  topBarBottom: number;
  navContainerHeight: number;
  navTop: number;
  navContentTop: number;
  navContentBottom: number;
  homeTop: number;
  homeBottom: number;
  dockTop: number | null;
  dockBottom: number | null;
  dockWidth: number;
  contentBlockMaxBottom: number;
  railAvailableTop: number;
  railAvailableBottom: number;
  railAvailableHeight: number;
  contentInsetBottom: number;
};

export function deriveFeedGeometry(input: FeedGeometryInput): FeedGeometry {
  const c = FEED_CONSTANTS;
  const width = Math.max(input.width, 320);
  const height = Math.max(input.height, 480);
  const navContainerHeight = c.navHeightContent + input.safeBottom;
  const navTop = Math.max(0, height - navContainerHeight);
  const hasProduct = input.isDesktop ? false : input.hasProduct;
  const dockBottom = hasProduct ? Math.max(0, navTop - c.dockGap) : null;
  const dockTop = dockBottom === null ? null : Math.max(0, dockBottom - c.dockHeight);
  const contentBlockMaxBottom =
    dockTop === null ? Math.max(0, navTop - c.contentGapToNav) : Math.max(0, dockTop - c.contentGapToDock);
  const railAvailableTop = input.safeTop + c.topBarHeight + c.topBarGap;
  const railAvailableBottom =
    dockTop === null ? Math.max(railAvailableTop, navTop - c.contentGapToNav) : Math.max(railAvailableTop, dockTop - c.railGapToDock);
  const railAvailableHeight = Math.max(0, railAvailableBottom - railAvailableTop);
  const contentInsetBottom = input.isDesktop
    ? 24
    : hasProduct
      ? input.safeBottom + c.navHeightContent + c.dockGap + c.dockHeight
      : input.safeBottom + c.navHeightContent + c.contentGapToNav;

  return {
    width,
    height,
    isDesktop: input.isDesktop,
    safeTop: input.safeTop,
    safeBottom: input.safeBottom,
    topBarTop: input.safeTop,
    topBarBottom: input.safeTop + c.topBarHeight,
    navContainerHeight,
    navTop,
    navContentTop: navTop,
    navContentBottom: navTop + c.navHeightContent,
    homeTop: navTop + c.navHeightContent,
    homeBottom: height,
    dockTop,
    dockBottom,
    dockWidth: Math.max(0, width - c.dockOuterInset * 2),
    contentBlockMaxBottom,
    railAvailableTop,
    railAvailableBottom,
    railAvailableHeight,
    contentInsetBottom,
  };
}

const serverViewport = { width: 390, height: 844 };
let clientViewport = serverViewport;

function subscribeViewport(callback: () => void) {
  const onResize = () => callback();
  window.addEventListener("resize", onResize);
  window.visualViewport?.addEventListener("resize", onResize);
  return () => {
    window.removeEventListener("resize", onResize);
    window.visualViewport?.removeEventListener("resize", onResize);
  };
}

function getViewportSnapshot() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (clientViewport.width !== width || clientViewport.height !== height) {
    clientViewport = { width, height };
  }
  return clientViewport;
}

export function useViewportSize() {
  return useSyncExternalStore(subscribeViewport, getViewportSnapshot, () => serverViewport);
}

function measureSafeInsets() {
  const el = document.createElement("div");
  el.style.position = "fixed";
  el.style.top = "0";
  el.style.left = "0";
  el.style.width = "0";
  el.style.height = "0";
  el.style.visibility = "hidden";
  el.style.pointerEvents = "none";
  el.style.paddingTop = "env(safe-area-inset-top)";
  el.style.paddingBottom = "env(safe-area-inset-bottom)";
  document.body.appendChild(el);
  const computed = getComputedStyle(el);
  const top = parseFloat(computed.paddingTop) || 0;
  const bottom = parseFloat(computed.paddingBottom) || 0;
  el.remove();
  return { top, bottom };
}

export function useSafeInsets() {
  const [insets, setInsets] = useState<{ top: number; bottom: number }>({
    top: FEED_CONSTANTS.safeAreaTop,
    bottom: FEED_CONSTANTS.safeAreaBottom,
  });

  useEffect(() => {
    const update = () => {
      const measured = measureSafeInsets();
      const top = Math.max(FEED_CONSTANTS.safeAreaTop, measured.top);
      const bottom = Math.max(FEED_CONSTANTS.safeAreaBottom, measured.bottom);
      setInsets((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return insets;
}

export type FeedStageMeasure = {
  stageRef: React.RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  isDesktop: boolean;
  viewportWidth: number;
};

export function useFeedStage(): FeedStageMeasure {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const viewport = useViewportSize();
  const safe = useSafeInsets();
  const [size, setSize] = useState({ width: 390, height: 844 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (!width || !height) return;
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return {
    stageRef,
    width: size.width,
    height: size.height,
    safeTop: safe.top,
    safeBottom: safe.bottom,
    isDesktop: viewport.width >= 1024,
    viewportWidth: viewport.width,
  };
}
