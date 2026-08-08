"use client";

import { useCallback, useEffect, useRef } from "react";
import { enqueueEvent } from "@/lib/batch-events";

const BUCKETS = [50, 95] as const;

export function useBatchViews(videoId: string | null) {
  const firedRef = useRef<Set<number>>(new Set());
  const lastVideoRef = useRef<string | null>(null);

  useEffect(() => {
    if (!videoId) return;
    if (lastVideoRef.current !== videoId) {
      lastVideoRef.current = videoId;
      firedRef.current = new Set();
      enqueueEvent({ type: "view", targetId: videoId, at: Date.now() });
    }
  }, [videoId]);

  const reportProgress = useCallback(
    (pct: number) => {
      const id = lastVideoRef.current;
      if (!id) return;
      for (const bucket of BUCKETS) {
        if (pct >= bucket && !firedRef.current.has(bucket)) {
          firedRef.current.add(bucket);
          enqueueEvent({
            type: "progress",
            targetId: id,
            meta: { pct: bucket },
            at: Date.now(),
          });
        }
      }
    },
    []
  );

  return { reportProgress };
}
