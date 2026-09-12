import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export const FEED_CONSTANTS = {
  safeAreaTop: 8,
  safeAreaBottom: 16,
  navHeightContent: 48,
  // Real rendered dock box (dots row 12 + gap 6 + product card 78), pinned by
  // .fn-dock's fixed `height: 96px` in feednext.css so the box can never grow
  // past the reserved space. CHANGE BOTH TOGETHER.
  dockHeight: 96,
  dockGap: 6,
  railGapToDock: 8,
  topBarHeight: 36,
  productImage: 56,
  hitMin: 44,
  textOuterInset: 12,
  dockOuterInset: 10,
  railRightInset: 0,
  railWidth: 44,
  railGapToContent: 8,
  contentGapToDock: 6,
  contentGapToNav: 6,
  topBarGap: 4,
  desktopMaxWidth: 440,
} as const;

/**
 * Device-adaptive spacing. The same overlay skeleton (topbar / rail /
 * creator / dock) scales its gaps per device class instead of one set of
 * hardcoded numbers â€” mirrors how Instagram spaces its feed chrome:
 * tight on phone, roomier on tablet, fixed stage on tablet+desktop.
 */
export type FeedSpacing = {
  safeAreaTop: number;
  safeAreaBottom: number;
  navHeightContent: number;
  dockHeight: number;
  dockGap: number;
  railGapToDock: number;
  topBarHeight: number;
  productImage: number;
  hitMin: number;
  textOuterInset: number;
  dockOuterInset: number;
  railRightInset: number;
  railWidth: number;
  railGapToContent: number;
  contentGapToDock: number;
  contentGapToNav: number;
  topBarGap: number;
  desktopMaxWidth: number;
};

export function spacingFor(isDesktop: boolean, isTablet: boolean): FeedSpacing {
  if (isDesktop) {
    return {
      ...FEED_CONSTANTS,
      topBarHeight: 44,
      topBarGap: 8,
      textOuterInset: 16,
      dockOuterInset: 14,
      railRightInset: 0,
      railGapToContent: 14,
      contentGapToDock: 12,
      contentGapToNav: 12,
    };
  }
  if (isTablet) {
    return {
      ...FEED_CONSTANTS,
      topBarHeight: 44,
      topBarGap: 8,
      dockGap: 10,
      railGapToDock: 12,
      textOuterInset: 16,
      dockOuterInset: 14,
      railRightInset: 0,
      railGapToContent: 14,
      contentGapToDock: 10,
      contentGapToNav: 10,
    };
  }
  return {
    ...FEED_CONSTANTS,
    topBarHeight: 44,
  };
}

export type FeedGeometryInput = {
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  hasProduct: boolean;
  isDesktop: boolean;
  isTablet: boolean;
  /** Real measured height of the persistent bottom nav (incl. safe area).
   *  When present it replaces the 48+safe guess so the dock sits exactly
   *  above the actual nav — no hardcoded CSS insets. */
  chromeHeight?: number | null;
  /** Real measured height of the in-video product dock (dots + card). The
   *  dock's own content can wrap taller than the constant, so geometry must
   *  reserve the measured box or creator content overlaps it. */
  dockHeight?: number | null;
};

export type FeedGeometry = {
  width: number;
  height: number;
  isDesktop: boolean;
  isTablet: boolean;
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
  railWidth: number;
  contentRightInset: number;
  spacing: FeedSpacing;
};

export function deriveFeedGeometry(input: FeedGeometryInput): FeedGeometry {
  const c = spacingFor(input.isDesktop, input.isTablet);
  const width = Math.max(input.width, 320);
  const height = Math.max(input.height, 480);
  // Bottom-chrome model: phones have the persistent bottom nav (measured);
  // tablet + desktop have the SideNav and NO bottom chrome — overlays breathe
  // at a fixed 16px edge inset instead.
  // Product dock model: the in-video dock exists on PHONES and TABLET
  // (tablet's 232px SideNav + 440px stage leave no room for a side product
  // rail). Desktop keeps products in the side panel — dock suppressed.
  const noBottomNav = input.isDesktop || input.isTablet;
  const bottomInset = 16;
  const navContainerHeight = noBottomNav
    ? 0
    : input.chromeHeight && input.chromeHeight > 0
      ? input.chromeHeight
      : c.navHeightContent + input.safeBottom;
  const navTop = Math.max(0, height - navContainerHeight);
  const anchorTop = noBottomNav
    ? Math.max(0, height - bottomInset)
    : navTop;
  const hasProduct = input.isDesktop ? false : input.hasProduct;
  const dockHeight =
    input.dockHeight && input.dockHeight > 0
      ? Math.min(input.dockHeight, 160)
      : c.dockHeight;
  const dockBottom = hasProduct ? Math.max(0, anchorTop - c.dockGap) : null;
  const dockTop = dockBottom === null ? null : Math.max(0, dockBottom - dockHeight);
  const contentBlockMaxBottom =
    dockTop === null
      ? Math.max(0, anchorTop - c.contentGapToNav)
      : Math.max(0, dockTop - c.contentGapToDock);
  const railAvailableTop = input.safeTop + c.topBarHeight + c.topBarGap;
  const railAvailableBottom =
    dockTop === null
      ? Math.max(railAvailableTop, anchorTop - c.contentGapToNav)
      : Math.max(railAvailableTop, dockTop - c.railGapToDock);
  const railAvailableHeight = Math.max(0, railAvailableBottom - railAvailableTop);
  const contentInsetBottom = noBottomNav
    ? hasProduct
      ? bottomInset + c.dockGap + dockHeight
      : bottomInset + c.contentGapToNav
    : hasProduct
      ? navContainerHeight + c.dockGap + dockHeight
      : navContainerHeight + c.contentGapToNav;

  return {
    width,
    height,
    isDesktop: input.isDesktop,
    isTablet: input.isTablet,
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
    railWidth: c.railWidth,
    contentRightInset: c.railWidth + c.railRightInset + c.railGapToContent,
    spacing: c,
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
  isTablet: boolean;
  viewportWidth: number;
  chromeHeight: number | null;
  dockHeight: number | null;
};

/** Reads the persistent bottom chrome's published height (data-chrome-bottom). */
function readChromeHeight(): number | null {
  const raw = document.documentElement.dataset.chromeBottom;
  const h = raw ? Number(raw) : NaN;
  return Number.isFinite(h) && h > 0 ? h : null;
}

export function useFeedStage(): FeedStageMeasure {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const viewport = useViewportSize();
  const safe = useSafeInsets();
  const [size, setSize] = useState({ width: 390, height: 844 });
  const [chromeHeight, setChromeHeight] = useState<number | null>(null);
  const [dockHeight, setDockHeight] = useState<number | null>(null);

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

  useEffect(() => {
    const update = () => {
      const h = readChromeHeight();
      setChromeHeight((prev) => (prev === h ? prev : h));
    };
    update();
    const t = setTimeout(update, 400);
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-chrome-bottom"] });
    return () => {
      clearTimeout(t);
      mo.disconnect();
    };
  }, []);

  // Measure the in-video product dock so geometry reserves its real box.
  // The dock can wrap taller than the constant (coupon / long store names),
  // and an unmeasured dock sat under the creator text. The dock mounts with
  // the first hydrated slide, so we watch the stage subtree for it.
  useEffect(() => {
    let ro: ResizeObserver | null = null;
    let current: Element | null = null;

    const attach = () => {
      const el = document.querySelector(".fn-dock");
      if (el === current) return;
      ro?.disconnect();
      current = el;
      if (!el) {
        setDockHeight((prev) => (prev === null ? prev : null));
        return;
      }
      const measure = () => {
        const h = Math.round(el.getBoundingClientRect().height);
        setDockHeight((prev) => (prev === h ? prev : h));
      };
      measure();
      ro = new ResizeObserver(measure);
      ro.observe(el);
    };

    attach();
    const mo = new MutationObserver(attach);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      ro?.disconnect();
    };
  }, []);

  return {
    stageRef,
    width: size.width,
    height: size.height,
    safeTop: safe.top,
    safeBottom: safe.bottom,
    isDesktop: viewport.width >= 1024,
    isTablet: viewport.width >= 768 && viewport.width < 1024,
    viewportWidth: viewport.width,
    chromeHeight,
    dockHeight,
  };
}
