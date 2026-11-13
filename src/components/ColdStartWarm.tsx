"use client";

import { useEffect } from "react";

/**
 * After first paint, fire low-priority requests to the most-used API
 * functions so the user's first taps land on warm instances. Fire-and-forget,
 * never blocks rendering, and is entirely best-effort.
 *
 * WHY THE LIST IS SMALLER THAN IT COULD BE:
 *
 * Vercel builds ONE serverless function PER ROUTE, so each endpoint below is
 * its own lambda with its own scale-to-zero timer. BUT the page itself
 * already fetches the boot-critical endpoints (/api/feed, /api/content,
 * /api/version, /api/me) — warming duplicates of those only adds parallel
 * requests to the critical path on slow connections. The list below is
 * therefore the non-overlapping secondary surfaces only: the tabs the user
 * reaches AFTER the feed (discover, trending, products, suggestions, deals,
 * saved, alerts, notifications).
 *
 * WHY IT REPEATS:
 *
 * A one-shot warm only protects the first few minutes of a session. The
 * re-warm interval is shorter than the scale-to-zero window, so an open tab
 * keeps the lambdas it is about to use warm. It is skipped entirely while the
 * tab is hidden or offline, so a backgrounded tab costs nothing.
 */
const WARM_URLS = [
  // Discovery + commerce surfaces (all non-overlapping with page boot)
  "/api/categories",
  "/api/suggestions",
  "/api/trending",
  "/api/products",
  // Authenticated surfaces
  "/api/notifications?limit=1",
  "/api/saved?limit=1",
  "/api/alerts",
  "/api/deals?limit=1",
  // Interactive checks: username availability + search are hit on every
  // keystroke, so a cold lambda there is immediately visible to the user.
  // The username probe fails validation fast (still boots the lambda); the
  // search probe exercises the real query path.
  "/api/username/availability?username=__warm__",
  "/api/search?q=warm&type=videos&limit=1",
];

/** Re-warm interval. Kept under the scale-to-zero window so an open tab
 *  never sees a cold lambda. */
const REWARM_INTERVAL_MS = 15 * 60_000;

export function ColdStartWarm() {
  useEffect(() => {
    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      for (const url of WARM_URLS) {
        fetch(url, { cache: "no-store", credentials: "same-origin" }).catch(() => {});
      }
    };

    const schedule = () => {
      const idle = (window as { requestIdleCallback?: (cb: () => void) => number })
        .requestIdleCallback;
      if (idle) {
        idle(run);
      } else {
        setTimeout(run, 2500);
      }
    };

    const interval = setInterval(schedule, REWARM_INTERVAL_MS);
    schedule();

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return null;
}
