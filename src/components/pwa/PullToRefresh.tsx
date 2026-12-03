"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

const THRESHOLD = 72;
const MAX_PULL = 96;

const BLOCKED_ROUTES = [
  // Gesture-conflict surfaces: these own vertical touch (snap feed, video
  // swipe, upload gestures) or are non-content chrome (auth, admin, offline).
  // The domain root IS the feed (src/app/page.tsx), so it needs its own entry:
  // /^\/feed/ never matches "/", which left pull-to-refresh live on the home
  // feed and swallowing every backward swipe.
  /^\/$/,
  /^\/feed/,
  /^\/video\//,
  /^\/upload/,
  /^\/login/,
  /^\/signup/,
  /^\/forgot-password/,
  /^\/reset-password/,
  /^\/onboarding/,
  /^\/auth\//,
  /^\/admin/,
  /^\/offline/,
];

export function PullToRefresh() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const gesture = useRef({ startY: 0, active: false, dist: 0 });
  const refreshingRef = useRef(false);
  const rafRef = useRef(0);
  const pendingPullRef = useRef<number | null>(null);
  const refreshTimerRef = useRef(0);
  const enabled = !BLOCKED_ROUTES.some((re) => re.test(pathname));

  useEffect(() => {
    if (!enabled) return;
    const g = gesture.current;

    const atTop = () => (document.scrollingElement?.scrollTop ?? 0) <= 0;
    const inLockedSurface = (target: EventTarget | null) =>
      !!(target as Element | null)?.closest?.(".fn-snap, .fn-stage, .fn-root, .vp-stage, .fn-sheet, [data-no-ptr], .ui-sheet-panel, .up-sheetOverlay");

    // Coalesce touchmove handling to one state update per frame.
    const queuePull = (v: number) => {
      pendingPullRef.current = v;
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        if (pendingPullRef.current !== null) {
          setPull(pendingPullRef.current);
          pendingPullRef.current = null;
        }
      });
    };
    const cancelQueuedPull = () => {
      pendingPullRef.current = null;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || refreshingRef.current) return;
      if (!atTop() || inLockedSurface(e.target)) return;
      g.startY = e.touches[0].clientY;
      g.active = true;
      g.dist = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!g.active || refreshingRef.current) return;
      g.dist = e.touches[0].clientY - g.startY;
      if (g.dist <= 0 || !atTop()) {
        if (g.dist < -8) g.active = false;
        queuePull(0);
        return;
      }
      if (e.cancelable) e.preventDefault();
      queuePull(Math.min(g.dist * 0.45, MAX_PULL));
    };

    const onTouchEnd = () => {
      if (!g.active) return;
      g.active = false;
      // Drop any still-queued pull value first: otherwise a pending rAF
      // would repaint a stale pull distance after the gesture ended.
      cancelQueuedPull();
      const reached = g.dist * 0.45 >= THRESHOLD;
      setPull(0);
      if (!reached) return;
      refreshingRef.current = true;
      setRefreshing(true);
      try {
        router.refresh();
      } catch {
        // The 650ms timer below always clears the refreshing state, so a synchronous router.refresh failure still ends the gesture.
      }
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = window.setTimeout(() => {
        refreshingRef.current = false;
        setRefreshing(false);
      }, 650);
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      window.clearTimeout(refreshTimerRef.current);
      refreshingRef.current = false;
      setRefreshing(false);
      cancelQueuedPull();
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [enabled, router]);

  if (!enabled) return null;

  const progress = Math.min(pull / THRESHOLD, 1);
  const show = pull > 4 || refreshing;

  return (
    <div className="ptr" aria-hidden={pull <= 4}>
      <div
        className="ptr-spinner"
        style={{
          opacity: show ? 1 : 0,
          transform: `translate(-50%, ${Math.max(pull, refreshing ? THRESHOLD : 0)}px) rotate(${refreshing ? 0 : progress * 330}deg)`,
        }}
      >
        {refreshing ? (
          <Loader2 size={20} strokeWidth={2.2} className="ptr-spin" />
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: `scaleX(${progress >= 1 ? -1 : 1})` }}>
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </svg>
        )}
      </div>
    </div>
  );
}
