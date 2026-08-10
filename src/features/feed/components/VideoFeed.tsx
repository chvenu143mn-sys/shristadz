"use client";

import { useRef, useCallback, useEffect, useState } from "react";
import type { VideoPost } from "@/types";
import { VideoCard } from "./VideoCard";
import { useBatchViews } from "@/hooks/useBatchViews";

const ACTIVE_WINDOW = 1;
const LOAD_MORE_THRESHOLD = 3;
const POSITION_KEY_PREFIX = "getnayi:feed-pos:";

type VideoFeedProps = {
  items: VideoPost[];
  focusId?: string;
  viewerId?: string | null;
  hasMore?: boolean;
  loadingMore?: boolean;
  categoryKey?: string;
  onLoadMore?: () => void;
  onProductTap?: (videoId: string) => void;
  onCommentsTap?: (videoId: string) => void;
  onReport?: (videoId: string) => void;
};

export function VideoFeed({
  items,
  focusId,
  viewerId,
  hasMore,
  loadingMore,
  categoryKey = "all",
  onLoadMore,
  onProductTap,
  onCommentsTap,
  onReport,
}: VideoFeedProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hasRestored, setHasRestored] = useState(false);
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

  // Restore last feed position for this tab (best-effort, guarded by hasRestored)
  useEffect(() => {
    if (hasRestored || items.length === 0) return;
    setHasRestored(true);
    let videoId: string | null = null;
    try {
      videoId = sessionStorage.getItem(`${POSITION_KEY_PREFIX}${categoryKey}`);
    } catch {
      videoId = null;
    }
    if (!videoId) return;
    const idx = items.findIndex((v) => v.id === videoId);
    if (idx > 0) {
      setActiveIndex(idx);
      const el = containerRef.current;
      if (el) el.scrollTo({ top: idx * el.clientHeight });
    }
  }, [hasRestored, items, categoryKey]);

  // Persist current position (fire-and-forget, best-effort)
  useEffect(() => {
    if (items.length === 0) return;
    const id = items[activeIndex]?.id;
    if (!id) return;
    try {
      sessionStorage.setItem(`${POSITION_KEY_PREFIX}${categoryKey}`, id);
    } catch {
      // storage full / private mode – ignore
    }
  }, [activeIndex, items, categoryKey]);

  useEffect(() => {
    if (items.length === 0 && activeIndex !== 0) {
      setActiveIndex(0);
    } else if (activeIndex > items.length - 1) {
      setActiveIndex(items.length - 1);
    }
  }, [items.length, activeIndex]);

  // Reset to the top when the feed is swapped entirely (tab/category change).
  const lastFirstId = useRef<string | null>(null);
  useEffect(() => {
    const firstId = items[0]?.id ?? null;
    if (lastFirstId.current !== null && lastFirstId.current !== firstId) {
      setActiveIndex(0);
      const el = containerRef.current;
      if (el) el.scrollTo({ top: 0 });
    }
    lastFirstId.current = firstId;
  }, [items]);

  // Race-safe active index: derive from scroll position each frame; ignore
  // stale IntersectionObserver callbacks entirely (removed them – scroll is
  // the single source of truth and cannot flip-flop between callbacks).
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    let raf = 0;
    let lastIdx = -1;

    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const height = root.clientHeight;
        if (height <= 0) return;
        const idx = Math.round(root.scrollTop / height);
        if (idx === lastIdx) return;
        lastIdx = idx;
        setActiveIndex(Math.max(0, Math.min(idx, items.length - 1)));
      });
    };

    onScroll();
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      root.removeEventListener("scroll", onScroll);
    };
  }, [items.length]);

  // Infinite scroll: prefetch next page when we're within LOAD_MORE_THRESHOLD
  // of the end (70–80% rule).
  useEffect(() => {
    if (!onLoadMore) return;
    if (hasMore && !loadingMore && items.length - activeIndex <= LOAD_MORE_THRESHOLD) {
      onLoadMore();
    }
  }, [activeIndex, items.length, hasMore, loadingMore, onLoadMore]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        goToIndex(activeIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        goToIndex(activeIndex - 1);
      }
    },
    [activeIndex, goToIndex]
  );

  return (
    <div className="flex h-[100dvh] justify-center md:items-center md:bg-black">
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="snap-container no-scrollbar h-[100dvh] overscroll-contain md:h-[92vh] md:w-[calc(92vh*9/16)] md:max-w-full md:rounded-rlg md:overflow-hidden focus-visible:outline-none"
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
              preload={i === activeIndex + 1}
              onNavigate={(dir) => goToIndex(i + dir)}
              onProductTap={onProductTap}
              onCommentsTap={onCommentsTap}
              onReport={onReport}
            />
          </section>
        );
      })}
      {loadingMore && (
        <section className="snap-item flex h-[100dvh] w-full items-center justify-center md:h-[92vh]" aria-label="Loading more videos">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white" />
        </section>
      )}
      </div>
    </div>
  );
}
