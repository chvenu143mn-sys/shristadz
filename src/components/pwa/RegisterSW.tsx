"use client";

import { useEffect } from "react";

export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let navigatingAway = false;

    const skipWaiting = (worker: ServiceWorker) => {
      worker.postMessage({ type: "SKIP_WAITING" });
    };

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

        if (reg.waiting && navigator.serviceWorker.controller) {
          skipWaiting(reg.waiting);
        }

        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              skipWaiting(worker);
            }
          });
        });

        // Check for a new deploy on every page load and when the user returns
        // to the tab. Keeps installs current within seconds of a deployment
        // instead of waiting for the hourly update timer.
        const checkForUpdate = () => {
          if (navigatingAway) return;
          reg.update().catch(() => {});
        };
        checkForUpdate();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") checkForUpdate();
        });

        // When the new worker takes control, reload once so the document and
        // its JS chunks come from the same deploy (mixed-version chunks 404).
        let controlling = navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (controlling === null) {
            // First-ever controller (install) — no reload needed.
            controlling = navigator.serviceWorker.controller;
            return;
          }
          if (navigatingAway) return;
          navigatingAway = true;
          window.location.reload();
        });
        if (!controlling) controlling = null;

        setInterval(() => {
          reg.update().catch(() => {});
        }, 60 * 60 * 1000);
      } catch {}
    };

    register();
  }, []);

  return null;
}
