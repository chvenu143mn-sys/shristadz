"use client";

import { useRef, useCallback, useEffect, useState } from "react";
import type { VideoPost } from "@/types";
import { VideoCard } from "./VideoCard";
import { useBatchViews } from "@/hooks/useBatchViews";

const ACTIVE_WINDOW = 2;

type VideoFeedProps = {
  items: VideoPost[];
  focusId?: string;
  viewerId?: string | null;
  onProductTap?: (videoId: string) => void;
  onCommentsTap?: (videoId: string) => void;
  onReport?: (videoId: string) => void;
};

export function VideoFeed({ items, focusId, viewerId, onProductTap, onCommentsTap, onReport }: VideoFeedProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ratiosRef = useRef<Map<number, number>>(new Map());
  const [activeIndex, setActiveIndex] = useState(0);
  const activeId = items[activeIndex]?.id ?? null;
  useBatchViews(activeId);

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
      setActiveIndex(idx);
      const el = containerRef.current;
      if (el) el.scrollTo({ top: idx * el.clientHeight });
    }
  }, [focusId, items]);

  useEffect(() => {
    if (items.length === 0 && activeIndex !== 0) {
      setActiveIndex(0);
    } else if (activeIndex > items.length - 1) {
      setActiveIndex(items.length - 1);
    }
  }, [items.length, activeIndex]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    ratiosRef.current.clear();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const raw = (entry.target as HTMLElement).dataset.index;
          if (raw === undefined) continue;
          const index = Number(raw);
          if (Number.isNaN(index)) continue;
          ratiosRef.current.set(index, entry.intersectionRatio);
        }
        let bestIdx = -1;
        let bestRatio = 0;
        ratiosRef.current.forEach((ratio, idx) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0 && bestRatio >= 0.6) {
          setActiveIndex(bestIdx);
        }
      },
      { root, threshold: [0, 0.6, 1] }
    );
    const sections = root.querySelectorAll("[data-index]");
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [items.length]);

  return (
    <div className="flex h-[100dvh] justify-center md:items-center md:bg-black">
      <div
        ref={containerRef}
        className="snap-container no-scrollbar h-[100dvh] overscroll-contain md:h-[92vh] md:w-[calc(92vh*9/16)] md:max-w-full md:rounded-2xl md:overflow-hidden"
        aria-label="Video feed"
      >
      {items.map((post, i) => {
        if (i < activeIndex - ACTIVE_WINDOW || i > activeIndex + ACTIVE_WINDOW) {
          return (
            <section
              key={post.id}
              data-index={i}
              className="snap-item h-[100dvh] w-full md:h-[92vh]"
              aria-hidden
            />
          );
        }
        return (
          <section
            key={post.id}
            data-index={i}
            className="snap-item relative h-[100dvh] w-full md:h-[92vh]"
            aria-label={`Video ${i + 1} of ${items.length}`}
          >
            <VideoCard
              post={post}
              viewerId={viewerId}
              active={i === activeIndex}
              onNavigate={(dir) => goToIndex(i + dir)}
              onProductTap={onProductTap}
              onCommentsTap={onCommentsTap}
              onReport={onReport}
            />
          </section>
        );
      })}
      </div>
    </div>
  );
}
