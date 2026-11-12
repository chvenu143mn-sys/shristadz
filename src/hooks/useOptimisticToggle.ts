"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";

/**
 * Optimistic like/save toggle shared by the video surfaces. Behavior contract:
 * version-ref rollback (only the latest toggle wins), 401 → login redirect,
 * and a busy flag that guards re-entry.
 */
export function useOptimisticToggle(
  videoId: string,
  endpoint: "like" | "save",
  { add, remove, label }: { add: string; remove: string; label: string },
  initial: { on: boolean; count: number }
) {
  const [on, setOn] = useState(initial.on);
  const [count, setCount] = useState(initial.count);
  const [busy, setBusy] = useState(false);
  const versionRef = useRef(0);
  const router = useRouter();
  const { toast } = useToast();

  const prevRef = useRef({ on: initial.on, count: initial.count });
  useEffect(() => {
    if (prevRef.current.on !== initial.on || prevRef.current.count !== initial.count) {
      const wasOn = prevRef.current.on;
      const wasCount = prevRef.current.count;
      prevRef.current = { on: initial.on, count: initial.count };
      setOn((cur) => (cur === wasOn ? initial.on : cur));
      setCount((cur) => (cur === wasCount ? initial.count : cur));
    }
  }, [initial.on, initial.count]);

  const toggle = useCallback(async () => {
    if (busy) return;
    const next = !on;
    const version = ++versionRef.current;
    setOn(next);
    setCount((c) => c + (next ? 1 : -1));
    setBusy(true);
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: next ? add : remove }),
      });
      if (res.status === 401) {
        if (versionRef.current === version) {
          setOn(!next);
          setCount((c) => c + (next ? -1 : 1));
        }
        const current = window.location.pathname + window.location.search;
        router.push(`/login?redirect=${encodeURIComponent(current)}`);
        return;
      }
      if (!res.ok) throw new Error("request failed");
    } catch {
      if (versionRef.current === version) {
        setOn(!next);
        setCount((c) => c + (next ? -1 : 1));
        toast(label, "error");
      }
    } finally {
      if (versionRef.current === version) setBusy(false);
    }
  }, [busy, on, videoId, endpoint, add, remove, label, router, toast]);

  return { on, count, toggle, busy };
}
