"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/lib/ui/Toast";
import { isAppBusy } from "@/lib/app-busy";

const UPDATED_FLAG = "getnayi:app-updated";

/**
 * Pure reload decision  -  the entire safety contract in one testable place.
 * Reload into the new version ONLY when the user cannot feel it:
 * the tab is hidden AND no busy work (e.g. an upload) is running.
 */
export function shouldApplyUpdateNow(isHidden: boolean, busy: boolean): boolean {
  return isHidden && !busy;
}

/**
 * Silent app updater  -  no banner, no buttons, no friction.
 *
 * A new deploy downloads in the background and activates immediately.
 * The tab reloads into it only at a moment the user cannot feel:
 * the tab is hidden AND no busy work (e.g. an upload) is running.
 * If either condition fails, the update waits for the next trigger
 * (tab hidden again, next visibility change, hourly check).
 * On return the user sees one short note saying what happened.
 */
export function AppUpdater() {
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const pendingRef = useRef(false);
  const { toast } = useToast();

  useEffect(() => {
    try {
      if (sessionStorage.getItem(UPDATED_FLAG) === "1") {
        sessionStorage.removeItem(UPDATED_FLAG);
        toast("App updated to the latest version");
      }
    } catch {
      // The updated toast is one-shot decoration; without storage we skip it instead of crashing the updater.
    }
  }, [toast]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const reloadIntoUpdate = () => {
      try {
        sessionStorage.setItem(UPDATED_FLAG, "1");
      } catch {
        // The flag only coordinates the post-reload toast  -  the reload on the next line runs either way.
      }
      window.location.reload();
    };

    // Only ever reload when the user cannot feel it.
    const tryApply = () => {
      if (shouldApplyUpdateNow(document.hidden, isAppBusy())) {
        pendingRef.current = false;
        reloadIntoUpdate();
      } else {
        pendingRef.current = true;
      }
    };

    // Deploy-driven updates: compare the live build id against the last one
    // this profile saw. sw.js bytes only change when CACHE_VERSION is bumped,
    // so controllerchange never fires for app-only deploys  -  without this,
    // live tabs (especially iOS PWAs) keep the old bundle indefinitely.
    const BUILD_KEY = "getnayi:build";
    const checkBuild = async () => {
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { build?: string };
        const build = data.build;
        if (!build || build === "dev") return;
        let seen: string | null = null;
        try {
          seen = localStorage.getItem(BUILD_KEY);
        } catch {
          // An unreadable baseline is treated as no baseline, which the seen === null branch below already handles.
        }
        if (seen === null) {
          try {
            localStorage.setItem(BUILD_KEY, build);
          } catch {
            // Writing the first-seen baseline is best-effort; failing it means the next tick re-baselines without reloading.
          }
          return; // first sighting sets the baseline  -  never reload on first visit
        }
        if (seen === build) return;
        try {
          localStorage.setItem(BUILD_KEY, build);
        } catch {
          // Persisting the new build id is best-effort  -  the update below is applied regardless.
        }
        regRef.current?.update().catch(() => {});
        if (regRef.current?.waiting) {
          regRef.current.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        pendingRef.current = true;
        tryApply();
      } catch {
        // The build probe is advisory: a failed version check simply waits for the next hourly tick.
      }
    };

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        regRef.current = reg;

        if (reg.waiting && navigator.serviceWorker.controller) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }

        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              worker.postMessage({ type: "SKIP_WAITING" });
            }
          });
        });

        const checkForUpdate = () => {
          reg.update().catch(() => {});
        };
        checkForUpdate();
        void checkBuild();
        const onVis = () => {
          if (document.visibilityState === "hidden") {
            if (pendingRef.current) tryApply();
          } else {
            checkForUpdate();
            void checkBuild();
            // If a new SW took control while the tab was visible, prompt the user.
            if (pendingRef.current && reg.waiting) {
              void reg.waiting.postMessage({ type: "SKIP_WAITING" });
            }
          }
        };
        document.addEventListener("visibilitychange", onVis);

        let controlling = navigator.serviceWorker.controller;
        const onController = () => {
          if (controlling === null) {
            controlling = navigator.serviceWorker.controller;
            return;
          }
          tryApply();
        };
        navigator.serviceWorker.addEventListener("controllerchange", onController);
        if (!controlling) controlling = null;

        const hourly = window.setInterval(() => {
          reg.update().catch(() => {});
          void checkBuild();
          if (pendingRef.current) tryApply();
        }, 60 * 60 * 1000);

        return () => {
          window.clearInterval(hourly);
          document.removeEventListener("visibilitychange", onVis);
          navigator.serviceWorker.removeEventListener("controllerchange", onController);
        };
      } catch {
        // Registration fails outright in unsupported or insecure contexts  -  the app keeps working as a plain web page.
      }
      return undefined;
    };

    let cleanup: (() => void) | undefined;
    void register().then((c) => {
      cleanup = c;
    });
    return () => cleanup?.();
  }, []);

  return null;
}
