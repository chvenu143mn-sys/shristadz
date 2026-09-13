"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";

export function useOptimisticLike(
  videoId: string,
  initialLiked: boolean,
  initialCount: number
) {
  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const versionRef = useRef(0);
  const router = useRouter();
  const { toast } = useToast();

  const prevRef = useRef({ liked: initialLiked, count: initialCount });
  useEffect(() => {
    if (prevRef.current.liked !== initialLiked || prevRef.current.count !== initialCount) {
      const wasLiked = prevRef.current.liked;
      const wasCount = prevRef.current.count;
      prevRef.current = { liked: initialLiked, count: initialCount };
      setLiked((cur) => (cur === wasLiked ? initialLiked : cur));
      setLikeCount((cur) => (cur === wasCount ? initialCount : cur));
    }
  }, [initialLiked, initialCount]);

  const toggle = useCallback(async () => {
    if (busy) return;
    const nextLiked = !liked;
    const version = ++versionRef.current;
    setLiked(nextLiked);
    setLikeCount((c) => c + (nextLiked ? 1 : -1));
    setBusy(true);
    try {
      const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: nextLiked ? "add" : "remove" }),
      });
      if (res.status === 401) {
        if (versionRef.current === version) {
          setLiked(!nextLiked);
          setLikeCount((c) => c + (nextLiked ? -1 : 1));
        }
        const current = window.location.pathname + window.location.search;
        router.push(`/login?redirect=${encodeURIComponent(current)}`);
        return;
      }
      if (!res.ok) throw new Error("request failed");
    } catch {
      if (versionRef.current === version) {
        setLiked(!nextLiked);
        setLikeCount((c) => c + (nextLiked ? -1 : 1));
        toast("Failed to update like", "error");
      }
    } finally {
      if (versionRef.current === version) setBusy(false);
    }
  }, [busy, liked, videoId, router, toast]);

  return { liked, likeCount, toggle, busy };
}
