"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

  useEffect(() => {
    setSaved((cur) => (cur === initialSaved ? cur : initialSaved));
    setSaveCount((cur) => (cur === initialCount ? cur : initialCount));
  }, [initialSaved, initialCount]);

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
        router.push("/login");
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
