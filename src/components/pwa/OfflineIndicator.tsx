"use client";

import { useEffect, useRef, useState } from "react";
import { Gauge, WifiOff } from "lucide-react";
import { useConstrainedNetwork } from "@/lib/network-quality";

const SLOW_HINT_MS = 6000;

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(false);
  const [showReconnected, setShowReconnected] = useState(false);
  const wasOffline = useRef(false);

  // A constrained connection (Save-Data, 2G, <0.3 Mbps) is announced once per
  // session and then gets out of the way: images are already served smaller, so
  // a permanent pill would only cover content on the connection that can least
  // afford it.
  const constrained = useConstrainedNetwork();
  const [slowHintElapsed, setSlowHintElapsed] = useState(false);

  useEffect(() => {
    if (!constrained || slowHintElapsed) return;
    const timer = setTimeout(() => setSlowHintElapsed(true), SLOW_HINT_MS);
    return () => clearTimeout(timer);
  }, [constrained, slowHintElapsed]);

  useEffect(() => {
    const goOffline = () => {
      wasOffline.current = true;
      setIsOffline(true);
    };

    const goOnline = () => {
      setIsOffline(false);
      if (wasOffline.current) {
        wasOffline.current = false;
        setShowReconnected(true);
        setTimeout(() => setShowReconnected(false), 2500);
      }
    };

    const confirmTimer = setTimeout(() => {
      if (!navigator.onLine) goOffline();
    }, 1500);

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      clearTimeout(confirmTimer);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (showReconnected && !isOffline) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-0 z-toast flex justify-center px-4 pt-[calc(12px+env(safe-area-inset-top))]">
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 px-4 py-2 shadow-sheet">
          <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
          <span className="text-label text-ink">Back online</span>
        </div>
      </div>
    );
  }

  if (!isOffline && constrained && !slowHintElapsed) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-0 z-toast flex justify-center px-4 pt-[calc(12px+env(safe-area-inset-top))]"
      >
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 shadow-sheet">
          <Gauge size={14} strokeWidth={2} className="text-ink-3" aria-hidden="true" />
          <span className="text-micro font-medium text-ink-2">
            Slow connection - loading smaller images
          </span>
        </div>
      </div>
    );
  }

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-toast flex justify-center px-4 pt-[calc(12px+env(safe-area-inset-top))]"
    >
      <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 shadow-sheet">
        <WifiOff size={14} strokeWidth={2} className="text-ink-3" aria-hidden="true" />
        <span className="text-micro font-medium text-ink-2">Offline  -  some videos may be unavailable</span>
      </div>
    </div>
  );
}
