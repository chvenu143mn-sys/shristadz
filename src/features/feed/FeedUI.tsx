"use client";

import { useEffect, useRef, useCallback } from "react";
import type { FeedVideo } from "./FeedDataSource";
import { useActiveVideoController } from "./ActiveVideoController";
import { VideoPlayer } from "./VideoPlayer";
import { FloatingTabs } from "./FloatingTabs";
import { ActionRail } from "./ActionRail";
import { ContentDock } from "./ContentDock";
import { ProductDock } from "./ProductDock";
import { cn } from "@/utils/cn";

const ACTIVE_WINDOW = 1;

type FeedUIProps = {
  videos: FeedVideo[];
  activeIndex: number;
  onSetActiveIndex: (index: number) => void;
  onLoadMore?: () => void;
  onTabChange?: (tab: "for-you" | "following") => void;
};

export function FeedUI({
  videos,
  activeIndex,
  onSetActiveIndex,
  onLoadMore,
  onTabChange,
}: FeedUIProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { activateVideo, deactivateVideo } = useActiveVideoController();

  // Track scroll position for active index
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
        const clamped = Math.max(0, Math.min(idx, videos.length - 1));
        onSetActiveIndex(clamped);
      });
    };

    onScroll();
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      root.removeEventListener("scroll", onScroll);
    };
  }, [videos.length, onSetActiveIndex]);

  // Infinite scroll: fire onLoadMore when the sentinel enters the viewport
  useEffect(() => {
    if (!onLoadMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onLoadMore();
        }
      },
      { root: containerRef.current, rootMargin: "600px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [onLoadMore, videos.length]);

  // Activate/deactivate videos when index changes
  useEffect(() => {
    activateVideo(videos[activeIndex]?.id ?? "");
    return () => deactivateVideo(videos[activeIndex]?.id ?? "");
  }, [activeIndex, activateVideo, deactivateVideo, videos]);

  // View beacon: fire once per video when it becomes active
  const reportedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const video = videos[activeIndex];
    if (!video || reportedRef.current.has(video.id)) return;
    reportedRef.current.add(video.id);

    try {
      fetch("/api/events/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: [{ type: "view", targetId: video.id, at: Date.now() }] }),
        keepalive: true,
      }).catch(() => {});
    } catch {}
  }, [activeIndex, videos]);

  if (videos.length === 0) {
    return <div className="flex h-[100dvh] items-center justify-center text-white">No videos</div>;
  }

  return (
    <>
      <FloatingTabs onTabChange={onTabChange} />

      <div
        ref={containerRef}
        className="snap-container no-scrollbar h-[100dvh] overscroll-contain"
        data-testid="feed-scroll-container"
      >
        {videos.map((video, i) => {
          const isActive = i === activeIndex;
          const inWindow = Math.abs(i - activeIndex) <= ACTIVE_WINDOW;

          return (
            <section
              key={video.id}
              className="relative h-[100dvh] w-full snap-item flex"
            >
              <VideoCard video={video} isActive={isActive} inWindow={inWindow} />

              <div className="absolute right-3 z-chrome flex flex-col items-center gap-6"
                   style={{ bottom: "calc(140px + env(safe-area-inset-bottom))" }}>
                <ActionRail
                  videoId={video.id}
                  liked={video.isLiked}
                  saved={video.isSaved}
                  likeCount={video.likeCount}
                  saveCount={video.saveCount}
                  commentCount={video.commentCount}
                  shareCount={0}
                />
              </div>

              <ContentDock
                creator={{
                  id: video.creator.id,
                  username: video.creator.username,
                  displayName: video.creator.displayName ?? video.creator.name,
                  avatarUrl: video.creator.image ?? "",
                  verified: video.creator.isVerified,
                }}
                caption={video.description}
                category={video.category ?? undefined}
              />

              {video.products[0] && (
                <ProductDock
                  product={{
                    title: video.products[0].title,
                    price: parseFloat(video.products[0].price) || 0,
                    imageUrl: video.products[0].imageUrl,
                    url: video.products[0].url,
                  }}
                />
              )}
            </section>
          );
        })}

        {onLoadMore && (
          <div
            ref={sentinelRef}
            className="h-1 w-full"
            data-testid="feed-load-more-sentinel"
            aria-hidden
          />
        )}
      </div>
    </>
  );
}

function VideoCard({
  video,
  isActive,
  inWindow,
}: {
  video: FeedVideo;
  isActive: boolean;
  inWindow: boolean;
}) {
  const src = video.videoUrl.includes(".m3u8") ? video.videoUrl : null;
  const posterSrc = video.thumbnailUrl || null;

  return (
    <article
      className="video-card relative h-full w-full overflow-hidden bg-black"
      data-testid="video-card"
      data-video-id={video.id}
      data-active={isActive ? "true" : "false"}
    >
      {/* Poster shows whenever the player is not mounted (out-of-window or native */}
      {posterSrc && (!inWindow || !src) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={posterSrc}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* Only mount the player for the active window; others show the poster */}
      {inWindow && (
        <VideoPlayer
          videoId={video.id}
          src={src}
          posterSrc={src ? null : posterSrc}
          active={isActive}
          onReady={() => {}}
          onError={(err) => console.error("[Feed] Player error:", err)}
        />
      )}

      {!isActive && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/20" aria-hidden />
      )}
    </article>
  );
}
