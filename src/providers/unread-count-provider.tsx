"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { hasSessionCookie } from "@/lib/flow/client-role";
import { useLiveTable, useOnLive, useThrottledLive } from "@/lib/realtime";

export type UnreadCountValue = { count: number };
type Subscribe = () => () => void;

export const UnreadCountContext = createContext<UnreadCountValue | null>(null);
export const UnreadCountSubscribeContext = createContext<Subscribe | null>(null);

let client: ReturnType<typeof createClient> | null = null;

export function UnreadCountProvider({ children }: { children: React.ReactNode }) {
  const [count, setCount] = useState(0);
  const [active, setActive] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const subscriberCount = useRef(0);

  const fetchCount = useCallback(async () => {
    if (!hasSessionCookie()) return;
    try {
      const res = await fetch("/api/notifications/unread", { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) return;
      const body = (await res.json()) as { count?: unknown };
      setCount(typeof body.count === "number" ? body.count : 0);
    } catch {
      // Badge sync is best-effort: a failed poll keeps the last known count instead of erroring the provider.
    }
  }, []);

  const subscribe = useCallback<Subscribe>(() => {
    subscriberCount.current += 1;
    if (subscriberCount.current === 1) setActive(true);
    return () => {
      subscriberCount.current -= 1;
      if (subscriberCount.current <= 0) {
        subscriberCount.current = 0;
        setActive(false);
      }
    };
  }, []);

  useEffect(() => {
    if (!active || !hasSessionCookie()) return;
    let cancelled = false;
    if (!client) client = createClient();
    client.auth
      .getUser()
      .then(({ data }) => {
        if (!cancelled) setUserId(data.user?.id ?? null);
      })
      .catch(() => {});
    const initial = window.setTimeout(() => {
      if (!cancelled) void fetchCount();
    }, 0);
    const interval = setInterval(() => {
      if (!cancelled) void fetchCount();
    }, 60_000);
    return () => {
      cancelled = true;
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [active, fetchCount]);

  const throttledFetch = useThrottledLive(fetchCount, 10_000);

  useLiveTable({
    table: "Notification",
    event: "INSERT",
    filter: userId ? `userId=eq.${userId}` : undefined,
    enabled: active && userId !== null,
    onEvent: () => throttledFetch(),
  });

  useOnLive(() => {
    if (active) throttledFetch();
  });

  useEffect(() => {
    if (!active) return;
    const onRead = () => {
      void fetchCount();
    };
    window.addEventListener("gn:notifications-read", onRead);
    return () => window.removeEventListener("gn:notifications-read", onRead);
  }, [active, fetchCount]);

  const value = useMemo(() => ({ count }), [count]);

  return (
    <UnreadCountSubscribeContext.Provider value={subscribe}>
      <UnreadCountContext.Provider value={value}>{children}</UnreadCountContext.Provider>
    </UnreadCountSubscribeContext.Provider>
  );
}
