"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useConsent } from "@/providers/consent-context";
import { identifyUser, trackPageView } from "@/services/analytics";

const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

// Manual pageviews + identity. Both flow through the consent gate inside
// services/analytics, so nothing is captured before an explicit grant.
// Pathname ONLY  -  query strings can carry verification tokens, never send them.
export function AnalyticsTracker() {
  const { states } = useConsent();
  const pathname = usePathname();
  const granted = states.ANALYTICS === "granted";
  const lastTracked = useRef<string | null>(null);
  const identified = useRef(false);

  useEffect(() => {
    if (!analyticsEnabled || !granted) {
      // Reset so a later grant re-fires the current view as its first pageview.
      lastTracked.current = null;
      return;
    }
    if (lastTracked.current === pathname) return;
    lastTracked.current = pathname;
    trackPageView(pathname);
  }, [granted, pathname]);

  useEffect(() => {
    if (!analyticsEnabled || !granted || identified.current) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/me");
        if (!res.ok) return;
        const me: { id?: string; username?: string } | null = await res.json().catch(() => null);
        if (cancelled || !me?.id) return; // guest → 200 null, no identify
        identified.current = true;
        identifyUser(me.id, me.username ? { username: me.username } : undefined);
      } catch {
        // Offline / transient  -  next navigation retries (identified stays false).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [granted]);

  return null;
}
