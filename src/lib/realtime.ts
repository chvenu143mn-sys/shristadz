"use client";

import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

let client: ReturnType<typeof createClient> | null = null;

function realtimeClient() {
  if (!client) client = createClient();
  return client;
}

type LiveEvent = "INSERT" | "UPDATE" | "DELETE" | "*";

type UseLiveTableOptions = {
  table: string;
  event?: LiveEvent;
  /** postgres_changes filter, e.g. `userId=eq.123`. Omit for all rows. */
  filter?: string;
  onEvent: (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => void;
  enabled?: boolean;
};

/**
 * Subscribes to a table's live changes. The Supabase client reconnects on
 * its own; the channel is torn down on unmount. Handlers should be cheap  - 
 * they typically just trigger a refetch, never render remote rows directly.
 */
export function useLiveTable({ table, event = "*", filter, onEvent, enabled = true }: UseLiveTableOptions) {
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    let channel: RealtimeChannel | null = null;
    let cancelled = false;
    try {
      const config: Record<string, string> = { event, schema: "public", table };
      if (filter) config.filter = filter;
      channel = realtimeClient()
        .channel(`live:${table}:${event}:${filter ?? "all"}`)
        .on(
          "postgres_changes" as never,
          config as never,
          (payload: { eventType?: string; new?: unknown; old?: unknown }) => {
            if (cancelled) return;
            cbRef.current({
              eventType: String(payload.eventType ?? event),
              new: (payload.new ?? {}) as Record<string, unknown>,
              old: (payload.old ?? {}) as Record<string, unknown>,
            });
          }
        )
        .subscribe();
    } catch {
      channel = null;
    }
    return () => {
      cancelled = true;
      if (channel) {
        try {
          void realtimeClient().removeChannel(channel);
        } catch {
          // The teardown closure already set cancelled = true; an unsubscribe failure must not throw out of effect cleanup.
        }
      }
    };
  }, [table, event, filter, enabled]);
}

type IdleHandler = () => void;

/**
 * Runs `cb` whenever the app returns to a live state: tab becomes visible
 * or the network reconnects. This is the fallback net under realtime  - 
 * it closes reconnect gaps and covers surfaces without a subscription.
 */
export function useOnLive(handler: IdleHandler) {
  const cbRef = useRef(handler);
  cbRef.current = handler;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const fire = () => {
      if (document.visibilityState === "visible") cbRef.current();
    };
    const onVis = () => {
      if (document.visibilityState === "visible") cbRef.current();
    };
    window.addEventListener("online", fire);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("online", fire);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
}

/** Runs `cb` at most once per `minGapMs`, trailing-edge. */
export function useThrottledLive(handler: IdleHandler, minGapMs: number) {
  const cbRef = useRef(handler);
  cbRef.current = handler;
  const lastRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return () => {
    const now = Date.now();
    const wait = minGapMs - (now - lastRef.current);
    if (wait <= 0) {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      lastRef.current = now;
      cbRef.current();
    } else if (!timerRef.current) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        lastRef.current = Date.now();
        cbRef.current();
      }, wait);
    }
  };
}
