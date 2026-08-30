"use client";

import { useEffect } from "react";
import { useUnreadCount } from "@/hooks";

export function AppBadge() {
  const { count } = useUnreadCount();

  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (n?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (typeof nav.setAppBadge !== "function") return;
    if (count > 0) {
      nav.setAppBadge(Math.min(count, 99)).catch(() => {});
    } else if (typeof nav.clearAppBadge === "function") {
      nav.clearAppBadge().catch(() => {});
    }
  }, [count]);

  return null;
}
