"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLiveTable, useOnLive, useThrottledLive } from "@/lib/realtime";

let client: ReturnType<typeof createClient> | null = null;

function hasSessionCookie() {
  return document.cookie.split(";").some((c) => {
    const name = c.trim().split("=")[0];
    return name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(name);
  });
}

export function useUnreadCount() {
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const fetchCount = useCallback(async () => {
    if (!hasSessionCookie()) return;
    try {
      if (!client) client = createClient();
      const { data } = await client.rpc("get_unread_notification_count");
      setCount(data ?? 0);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  const throttledFetch = useThrottledLive(fetchCount, 10_000);

  useEffect(() => {
    let cancelled = false;
    if (!hasSessionCookie()) {
      queueMicrotask(() => {
        if (!cancelled) setLoading(false);
      });
      return () => {
        cancelled = true;
      };
    }
    if (!client) client = createClient();
    client.auth
      .getUser()
      .then(({ data }) => {
        if (!cancelled) setUserId(data.user?.id ?? null);
      })
      .catch(() => {});
    const initial = window.setTimeout(() => {
      if (!cancelled) fetchCount();
    }, 0);
    const interval = setInterval(() => {
      if (!cancelled) fetchCount();
    }, 60_000);
    return () => {
      cancelled = true;
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [fetchCount]);

  // A new notification for this user lands instantly instead of waiting
  // for the next minute tick.
  useLiveTable({
    table: "Notification",
    event: "INSERT",
    filter: userId ? `userId=eq.${userId}` : undefined,
    enabled: userId !== null,
    onEvent: () => throttledFetch(),
  });

  // Reconnect gaps close when the app returns to a live state.
  useOnLive(throttledFetch);

  // The activity page broadcasts this after successfully marking items
  // read, so the nav + home-screen badges clear instantly instead of
  // going stale until the next minute tick.
  useEffect(() => {
    const onRead = () => {
      void fetchCount();
    };
    window.addEventListener("gn:notifications-read", onRead);
    return () => window.removeEventListener("gn:notifications-read", onRead);
  }, [fetchCount]);

  return { count, loading, refetch: fetchCount };
}
