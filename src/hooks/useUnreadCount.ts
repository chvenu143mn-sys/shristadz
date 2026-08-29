"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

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

  return { count, loading, refetch: fetchCount };
}
