"use client";

import { useEffect } from "react";

export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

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

        setInterval(() => {
          reg.update().catch(() => {});
        }, 60 * 60 * 1000);
      } catch {}
    };

    register();
  }, []);

  return null;
}
