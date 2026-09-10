"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import { isAppBusy } from "@/lib/app-busy";

const UPDATED_FLAG = "getnayi:app-updated";

/**
 * Pure reload decision — the entire safety contract in one testable place.
 * Reload into the new version ONLY when the user cannot feel it:
 * the tab is hidden AND no busy work (e.g. an upload) is running.
 */
export function shouldApplyUpdateNow(isHidden: boolean, busy: boolean): boolean {
  return isHidden && !busy;
}

/**
 * Silent app updater — no banner, no buttons, no friction.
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
    } catch {}
  }, [toast]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const reloadIntoUpdate = () => {
      try {
        sessionStorage.setItem(UPDATED_FLAG, "1");
      } catch {}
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
        const onVis = () => {
          if (document.visibilityState === "hidden") {
            if (pendingRef.current) tryApply();
          } else {
            checkForUpdate();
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
          if (pendingRef.current) tryApply();
        }, 60 * 60 * 1000);

        return () => {
          window.clearInterval(hourly);
          document.removeEventListener("visibilitychange", onVis);
          navigator.serviceWorker.removeEventListener("controllerchange", onController);
        };
      } catch {}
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
