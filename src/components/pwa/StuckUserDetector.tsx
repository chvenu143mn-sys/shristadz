"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { RefreshCw, X } from "lucide-react";
import { trackStuckUser } from "@/services/analytics";

/**
 * StuckUserDetector — idle-stuck overlay.
 *
 * If the user sits idle on a non-feed/non-playback surface for `IDLE_MS`,
 * something may be wrong (a hung interaction, an invisible error, a pending
 * fetch). We surface a small, non-modal card offering a reload or feedback.
 *
 * Excluded surfaces: feed (`/`, `/feed*`) and playback (`/video/*`) — those
 * are intentionally long-idle sessions (watching/listening), so we never
 * interrupt them.
 *
 * Behavior contract (docs/uiux-spec/03-main-interactions.md §1.3 #5):
 * - alertdialog, non-modal, NO autofocus
 * - Reload page → window.location.reload() (reports `stuck:reload`)
 * - Send feedback → mailto:support@getnayi.com?subject=Feedback — stuck on <path>
 * - X / Esc dismisses
 */

const IDLE_MS = 90_000;
const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "touchstart", "scroll", "wheel", "click"] as const;

function isExcludedSurface(pathname: string): boolean {
  if (pathname === "/") return true;
  if (pathname.startsWith("/feed")) return true;
  if (pathname.startsWith("/video/")) return true;
  return false;
}

export function useStuckDetection(idleMs: number = IDLE_MS) {
  const pathname = usePathname() ?? "";
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const arm = () => {
    clearTimer();
    timerRef.current = setTimeout(() => {
      // Re-check exclusion + visibility at fire time, not at arm time.
      if (!isExcludedSurface(pathname) && document.visibilityState === "visible") {
        visibleRef.current = true;
        setVisible(true);
      }
    }, idleMs);
  };

  useEffect(() => {
    if (isExcludedSurface(pathname)) {
      clearTimer();
      visibleRef.current = false;
      // Defer the state reset out of the effect body (avoid a synchronous
      // setState, which would cascade a render).
      const reset = setTimeout(() => setVisible(false), 0);
      return () => clearTimeout(reset);
    }

    const onActivity = () => {
      // Activity dismisses any currently-visible card and re-arms.
      visibleRef.current = false;
      setVisible(false);
      arm();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden" || isExcludedSurface(pathname)) {
        clearTimer();
        visibleRef.current = false;
        setVisible(false);
      } else {
        arm();
      }
    };

    ACTIVITY_EVENTS.forEach((event) => window.addEventListener(event, onActivity, { passive: true }));
    document.addEventListener("visibilitychange", onVisibility);
    arm();

    return () => {
      clearTimer();
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, onActivity));
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const dismiss = () => {
    visibleRef.current = false;
    setVisible(false);
    // Re-arm after a dismiss so a still-stuck tab can ask again later.
    arm();
  };

  return { visible, pathname, dismiss };
}

export function StuckUserDetector() {
  const { visible, pathname, dismiss } = useStuckDetection();

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [visible, dismiss]);

  if (!visible) return null;

  const reload = () => {
    trackStuckUser("stuck:reload", pathname);
    window.location.reload();
  };

  const feedbackSubject = encodeURIComponent(`Feedback — stuck on ${pathname}`);
  const feedbackHref = `mailto:support@getnayi.com?subject=${feedbackSubject}`;

  return (
    <div
      role="alertdialog"
      aria-labelledby="gn-stuck-title"
      aria-describedby="gn-stuck-body"
      className="fixed right-4 bottom-24 z-toast w-[min(360px,calc(100vw-32px))] rounded-rlg border border-line-strong bg-surface-2 p-4 shadow-sheet md:bottom-4"
    >
      <div className="flex items-start justify-between gap-3">
        <p id="gn-stuck-title" className="text-label font-semibold text-ink">
          Seem stuck?
        </p>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={dismiss}
          className="rounded-full p-1 text-ink-3 hover:text-ink"
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <p id="gn-stuck-body" className="mt-2 text-body text-ink-3">
        Nothing has happened for a while on <span className="text-ink-2">{pathname}</span>. Want to reload, or tell us
        what went wrong?
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={feedbackHref}
          className="inline-flex items-center gap-1.5 rounded-rmd border border-line px-3 py-2 text-label font-medium text-ink hover:bg-surface"
        >
          Send feedback
        </a>
        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center gap-1.5 rounded-rmd bg-accent-cta px-3 py-2 text-label font-semibold text-accent-ink hover:bg-accent-press"
        >
          <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
          Reload page
        </button>
      </div>
    </div>
  );
}
