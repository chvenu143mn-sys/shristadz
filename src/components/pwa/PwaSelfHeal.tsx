"use client";

import { useEffect } from "react";

/**
 * PWA self-heal: if the app boots with HTML from a stale deploy, its hashed
 * chunk requests 404 and the page errors (white screen). This listener
 * catches that failure, wipes the service worker caches + unregisters the
 * SW, and reloads exactly once  -  rescuing the user without a manual hard
 * refresh. The sessionStorage flag prevents a reload loop.
 *
 * Failure signature: dynamic import / script load errors for /_next/static
 * chunks (ChunkLoadError, 404 module scripts).
 */
export function PwaSelfHeal() {
  useEffect(() => {
    const HEAL_FLAG = "getnayi:selfheal";

    const heal = () => {
      if (sessionStorage.getItem(HEAL_FLAG)) return;
      sessionStorage.setItem(HEAL_FLAG, "1");
      (async () => {
        try {
          if ("caches" in window) {
            const keys = await caches.keys();
            await Promise.all(keys.filter((k) => k.startsWith("getnayi-")).map((k) => caches.delete(k)));
          }
          if ("serviceWorker" in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
          }
        } catch {
          // Cleanup is best-effort  -  the reload on the next line must run even when only some caches or registrations cleared.
        }
        window.location.reload();
      })();
    };

    const onError = (e: ErrorEvent) => {
      const src = (e && e.target && (e.target as HTMLScriptElement).src) || "";
      if (src.includes("/_next/static/") || (e && e.message && /ChunkLoadError|Loading chunk|dynamically imported module|error when dynamically importing/i.test(e.message))) {
        heal();
      }
    };
    const onUnhandled = (e: PromiseRejectionEvent) => {
      const msg = (e as PromiseRejectionEvent)?.reason?.message || (e as PromiseRejectionEvent).reason || "";
      if (/ChunkLoadError|Loading chunk|dynamically imported module|error when dynamically importing|Failed to fetch dynamically imported module/i.test(String(msg))) {
        heal();
      }
    };

    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onUnhandled);

    // The heal flag is intentionally STICKY for the tab's lifetime: clearing it
    // after a few seconds let a persisting stale-chunk pair re-heal every ~8s
    // (reload loop = "freezing"). One heal per tab is enough  -  later deploys
    // are picked up by AppUpdater's build-id check, which reloads on hide.

    return () => {
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onUnhandled);
    };
  }, []);

  return null;
}
