"use client";

import { useEffect } from "react";

/**
 * Cold-start warmer.
 *
 * On Vercel Hobby every serverless function goes cold after idle, so the very
 * first interaction after a fresh visit can pay a multi-second cold boot.
 * After first paint, fire low-priority requests to the most-used API
 * functions so the user's first taps land on warm instances. Fire-and-forget,
 * never blocks rendering, and is entirely best-effort.
 */
export function ColdStartWarm() {
  useEffect(() => {
    const run = () => {
      // Route owners: /api/version (version API), /api/content (content
      // lookup, `src/app/api/content`), /api/feed (feed data, `src/app/api/feed`).
      const warm = [
        "/api/version",
        "/api/content?keys=site.name",
        "/api/feed?limit=1",
      ];
      for (const url of warm) {
        fetch(url, { cache: "no-store", credentials: "same-origin" }).catch(() => {});
      }
    };

    const idle = (window as { requestIdleCallback?: (cb: () => void) => number })
      .requestIdleCallback;
    if (idle) {
      const id = idle(run);
      return () => (window as { cancelIdleCallback?: (id: number) => void })
        .cancelIdleCallback?.(id);
    }
    const t = setTimeout(run, 2500);
    return () => clearTimeout(t);
  }, []);

  return null;
}
