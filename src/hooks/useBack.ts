"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

/**
 * Back navigation that never exits the app: on deep links (history.length <= 1)
 * falls back to /feed instead of leaving the site. Use on every detail page.
 */
export function useBack(fallback = "/feed") {
  const router = useRouter();
  return useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallback);
    }
  }, [router, fallback]);
}
