"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { FeedProvider, useFeedAuth } from "@/providers/feed-context";
import { useFeedController } from "@/features/feed/FeedController";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { FeedUI } from "@/features/feed/FeedUI";
import { FloatingTabs } from "@/features/feed/FloatingTabs";
import { AppProvider } from "@/store/app-store";
import { isAllowedProductUrl } from "@/lib/product-url";

type FeedVideoPost = Omit<FeedVideo, "viewCount" | "duration"> & {
  viewCount?: number;
  duration?: number | null;
};

function FeedContent({
  initialVideos,
  initialCursor,
  viewerId,
  targetVideoId,
  initialTab,
  productIntent,
}: {
  initialVideos: FeedVideo[];
  initialCursor?: string;
  viewerId: string | null;
  targetVideoId: string | undefined;
  initialTab: "for-you" | "following";
  productIntent?: string;
}) {
  const router = useRouter();
  const { authState } = useFeedAuth();

  // Merge any sessionStorage deep-link cache into the server-rendered feed so
  // previously deep-linked videos stay visible. Synchronous, no network.
  const mergedVideos = useMemo(() => {
    if (initialTab !== "for-you" || initialVideos.length === 0) return initialVideos;
    try {
      const cached = JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]");
      if (Array.isArray(cached) && cached.length > 0) {
        return Array.from(
          new Map([...initialVideos, ...cached].map((v: FeedVideo) => [v.id, v])).values()
        );
      }
    } catch {}
    return initialVideos;
  }, [initialVideos, initialTab]);

  const controller = useFeedController(initialTab, mergedVideos, initialCursor);

  const handleTabChange = (tab: "for-you" | "following") => {
    // Server navigation reloads the feed for the requested tab (following is
    // auth-gated server-side; anonymous users are redirected to login there).
    if (tab === "following") {
      router.replace("/feed?tab=following");
    } else {
      router.replace("/feed");
    }
  };

  useEffect(() => {
    if (!controller.state.isLoading) return;
    // Anonymous: server-rendered initialVideos are already complete (no viewer
    // personalization possible). Skip the client refetch to avoid a duplicate
    // /api/feed round-trip (~1.4s) that returns identical data.
    // viewerId is server-derived (session cookies are HttpOnly, so
    // document.cookie can no longer be used to detect a session).
    if (!viewerId) return;
    controller.loadInitialFeed();
  }, [controller, viewerId]);

  // Deep-link handling: keep the feed converged on the target video. Runs on
  // every render where the target exists but activeIndex has drifted (e.g. after
  // loadInitialFeed merges an ensureDeepLinkVideo result and resets to 0).
  useEffect(() => {
    if (!targetVideoId) return;
    const idx = controller.state.videos.findIndex((v) => v.id === targetVideoId);
    if (idx < 0) return;
    if (controller.state.activeIndex === idx) return;

    controller.setActiveIndex(idx);
    setTimeout(() => {
      const container = document.querySelector(".snap-container");
      if (container instanceof HTMLElement) {
        container.scrollTop = idx * container.clientHeight;
      }
    }, 50);
  }, [targetVideoId, controller.state.videos, controller.state.activeIndex, controller]);

  // If the deep-linked video isn't in the loaded feed, pull it in and reload so
  // it gets merged into the list, then the positioning effect above fires.
  useEffect(() => {
    if (!targetVideoId) return;
    if (controller.state.videos.some((v) => v.id === targetVideoId)) return;

    let cancelled = false;
    controller.ensureDeepLinkVideo(targetVideoId).then((found) => {
      if (cancelled || !found) return;
      controller.loadInitialFeed();
    });
    return () => {
      cancelled = true;
    };
  }, [targetVideoId, controller]);

  // Product intent: after returning from the auth gate, open the merchant link.
  // Guard: only approved-marketplace https links may leave the app; the raw
  // query param is user-controllable and must not be an open redirect.
  useEffect(() => {
    if (productIntent && authState === "AUTHENTICATED") {
      if (isAllowedProductUrl(productIntent)) {
        window.open(productIntent, "_blank", "noopener,noreferrer");
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("product");
      router.replace(url.pathname + url.search);
    }
  }, [productIntent, authState, router]);

  // Loading state - show poster immediately, not global spinner
  if (controller.state.isLoading) {
    return (
      <div className="relative h-[100dvh] bg-black -mb-[calc(64px+env(safe-area-inset-bottom)+16px)] md:mb-0">
        {mergedVideos[0]?.thumbnailUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mergedVideos[0].thumbnailUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-50"
          />
        )}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        </div>
      </div>
    );
  }

  // Error state
  if (controller.state.error) {
    return (
      <div className="flex h-[100dvh] -mb-[calc(64px+env(safe-area-inset-bottom)+16px)] md:mb-0 flex-col items-center justify-center bg-black px-6 text-center text-white">
        <p className="text-headline">Couldn&apos;t load videos</p>
        <p className="mt-2 text-body text-white/60">{controller.state.error}</p>
        <button
          type="button"
          onClick={controller.retry}
          className="mt-4 rounded-full bg-accent px-5 py-2.5 text-label font-semibold text-white hover:bg-accent/90"
        >
          Retry
        </button>
      </div>
    );
  }

  // Empty state
  if (controller.state.videos.length === 0) {
    return (
      <main className="relative h-[100dvh] overflow-hidden bg-black -mb-[calc(64px+env(safe-area-inset-bottom)+16px)] md:mb-0">
        <FloatingTabs onTabChange={handleTabChange} />
        <div className="flex h-[100dvh] flex-col items-center justify-center bg-black px-6 text-center text-white">
          <p className="text-headline">No videos yet</p>
          <p className="mt-2 max-w-[280px] text-body text-white/60">
            {initialTab === "following"
              ? "Follow some creators to see their videos here."
              : "Be the first to upload a product video."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-[100dvh] overflow-hidden bg-black -mb-[calc(64px+env(safe-area-inset-bottom)+16px)] md:mb-0">
      <FeedUI
        videos={controller.state.videos as FeedVideo[]}
        activeIndex={controller.state.activeIndex}
        onSetActiveIndex={controller.setActiveIndex}
        onLoadMore={controller.loadMore}
        onTabChange={handleTabChange}
        viewerId={viewerId}
      />
    </main>
  );
}

export function FeedClient({
  initialVideos,
  initialCursor,
  viewerId,
  targetVideoId,
  initialTab,
  productIntent,
}: {
  initialVideos: FeedVideo[];
  initialCursor?: string;
  viewerId: string | null;
  targetVideoId: string | undefined;
  initialTab: "for-you" | "following";
  productIntent?: string;
}) {
  return (
    <AppProvider>
      <FeedProvider initialUserId={viewerId}>
        {/* key remounts the controller on tab navigation so Following never shows
            stale for-you videos (server nav preserves React state otherwise) */}
        <FeedContent
          key={initialTab}
          initialVideos={initialVideos}
          initialCursor={initialCursor}
          viewerId={viewerId}
          targetVideoId={targetVideoId}
          initialTab={initialTab}
          productIntent={productIntent}
        />
      </FeedProvider>
    </AppProvider>
  );
}
