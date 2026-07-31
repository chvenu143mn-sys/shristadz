"use client";

import { useRef, useCallback, useEffect } from "react";
import type { VideoPost } from "@/types";
import { VideoCard } from "./VideoCard";

type VideoFeedProps = {
  items: VideoPost[];
  focusId?: string;
  onProductTap?: (videoId: string) => void;
  onCommentsTap?: (videoId: string) => void;
  onReport?: (videoId: string) => void;
};

export function VideoFeed({ items, focusId, onProductTap, onCommentsTap, onReport }: VideoFeedProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const goToIndex = useCallback(
    (index: number) => {
      const el = containerRef.current;
      if (!el) return;
      const clamped = Math.max(0, Math.min(index, items.length - 1));
      el.scrollTo({ top: clamped * el.clientHeight, behavior: "smooth" });
    },
    [items.length]
  );

  useEffect(() => {
    if (!focusId) return;
    const idx = items.findIndex((v) => v.id === focusId);
    if (idx >= 0) {
      const el = containerRef.current;
      if (el) el.scrollTo({ top: idx * el.clientHeight });
    }
  }, [focusId, items]);

  return (
    <div
      ref={containerRef}
      className="snap-container no-scrollbar h-[100dvh] overscroll-contain"
      aria-label="Video feed"
    >
      {items.map((post, i) => (
        <section
          key={post.id}
          className="snap-item relative h-[100dvh] w-full"
          aria-label={`Video ${i + 1} of ${items.length}`}
        >
          <VideoCard
            post={post}
            onNavigate={(dir) => goToIndex(i + dir)}
            onProductTap={onProductTap}
            onCommentsTap={onCommentsTap}
            onReport={onReport}
          />
        </section>
      ))}
    </div>
  );
}
