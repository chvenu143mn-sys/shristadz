"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function NoInternet() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    queueMicrotask(() => setIsOnline(navigator.onLine));

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed inset-0 z-critical flex flex-col items-center justify-center gap-3 bg-bg px-6 text-center"
    >
      <WifiOff size={24} strokeWidth={1.75} className="text-ink-3" aria-hidden="true" />
      <h2 className="text-headline text-ink">No internet connection</h2>
      <p className="max-w-[280px] text-body text-ink-3">
        Check your connection and try again
      </p>
      <Button
        variant="primary"
        size="md"
        onClick={() => window.location.reload()}
        aria-label="Retry connection"
        className="mt-3"
      >
        Try again
      </Button>
    </div>
  );
}
