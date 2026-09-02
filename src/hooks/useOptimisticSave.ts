"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";

export function useOptimisticSave(
  videoId: string,
  initialSaved: boolean,
  initialCount: number
) {
  const [saved, setSaved] = useState(initialSaved);
  const [saveCount, setSaveCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const versionRef = useRef(0);
  const router = useRouter();
  const { toast } = useToast();

  const [previous, setPrevious] = useState({ saved: initialSaved, count: initialCount });
  if (previous.saved !== initialSaved || previous.count !== initialCount) {
    setPrevious({ saved: initialSaved, count: initialCount });
    setSaved((cur) => (cur === previous.saved ? initialSaved : cur));
    setSaveCount((cur) => (cur === previous.count ? initialCount : cur));
  }

  const toggle = useCallback(async () => {
    if (busy) return;
    const nextSaved = !saved;
    const version = ++versionRef.current;
    setSaved(nextSaved);
    setSaveCount((c) => c + (nextSaved ? 1 : -1));
    setBusy(true);
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: nextSaved ? "add" : "remove" }),
      });
      if (res.status === 401) {
        if (versionRef.current === version) {
          setSaved(!nextSaved);
          setSaveCount((c) => c + (nextSaved ? -1 : 1));
        }
        const current = window.location.pathname + window.location.search;
        router.push(`/login?redirect=${encodeURIComponent(current)}`);
        return;
      }
      if (!res.ok) throw new Error("request failed");
    } catch {
      if (versionRef.current === version) {
        setSaved(!nextSaved);
        setSaveCount((c) => c + (nextSaved ? -1 : 1));
        toast("Failed to update save");
      }
    } finally {
      if (versionRef.current === version) setBusy(false);
    }
  }, [busy, saved, videoId, router, toast]);

  return { saved, saveCount, toggle, busy };
}
