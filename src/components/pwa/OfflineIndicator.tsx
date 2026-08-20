"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const update = () => {
      const offline = !navigator.onLine;
      setIsOffline((prev) => {
        if (!offline && prev) {
          setShowReconnected(true);
          setTimeout(() => setShowReconnected(false), 2500);
        }
        return offline;
      });
    };

    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!isOffline && !showReconnected) return null;

  if (showReconnected) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-0 z-toast flex justify-center px-4 pt-[calc(12px+env(safe-area-inset-top))]">
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 px-4 py-2 shadow-sheet">
          <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
          <span className="text-label text-ink">Back online</span>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-toast flex justify-center px-4 pt-[calc(12px+env(safe-area-inset-top))]"
    >
      <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 shadow-sheet">
        <WifiOff size={14} strokeWidth={2} className="text-ink-3" aria-hidden="true" />
        <span className="text-micro font-medium text-ink-2">Offline — some videos may be unavailable</span>
      </div>
    </div>
  );
}
