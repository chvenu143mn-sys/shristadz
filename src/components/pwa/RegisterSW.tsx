"use client";

import { useEffect, useState } from "react";

export function RegisterSW() {
  const [updateReady, setUpdateReady] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

        if (reg.waiting) {
          setWaitingWorker(reg.waiting);
          setUpdateReady(true);
        }

        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              setWaitingWorker(worker);
              setUpdateReady(true);
            }
          });
        });

        let refreshingOnUpdate = false;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (refreshingOnUpdate) return;
          refreshingOnUpdate = true;
        });

        setInterval(() => {
          reg.update().catch(() => {});
        }, 60 * 60 * 1000);
      } catch {}
    };

    register();
  }, []);

  if (!updateReady) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-toast flex justify-center px-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-line bg-surface-2 px-4 py-3 shadow-sheet">
        <span className="h-2 w-2 animate-pulse rounded-full bg-success" aria-hidden="true" />
        <span className="text-label text-ink">Update available</span>
        <button
          type="button"
          onClick={() => {
            if (waitingWorker) waitingWorker.postMessage({ type: "SKIP_WAITING" });
            setUpdateReady(false);
          }}
          className="ml-1 inline-flex h-7 items-center justify-center rounded-full bg-accent px-3 text-micro font-semibold text-accent-ink"
        >
          Refresh
        </button>
        <button
          type="button"
          aria-label="Dismiss update"
          onClick={() => setUpdateReady(false)}
          className="ml-1 flex h-7 w-7 items-center justify-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
