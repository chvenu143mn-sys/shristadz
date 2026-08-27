"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FeedProvider, useFeedAuth } from "@/providers/feed-context";
import { useFeedController, type FeedTab } from "@/features/feed/FeedController";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { getSoundPref, setSoundPref } from "@/features/feed/soundPref";
import { isAllowedProductUrl } from "@/lib/product-url";
import { deriveFeedGeometry, FEED_CONSTANTS, useFeedStage } from "./geometry";
import { sendFeedEvents, useFeedInteractions, type FeedIntent } from "./interactions";
import { VideoSlide } from "./components/VideoSlide";
import { TopBar } from "./components/TopBar";
import { BottomNav } from "./components/BottomNav";
import { ProductSheet } from "./components/ProductSheet";
import { CommentsSheet } from "./components/CommentsSheet";
import { AuthSheet } from "./components/AuthSheet";
import { EndCard } from "./components/EndCard";
import { FeedEmptyState, FeedErrorState, FeedLoadingState } from "./components/FeedStates";

type SheetState =
  | { kind: "comments"; videoId: string }
  | { kind: "product"; videoId: string; productId?: string }
  | { kind: "auth"; intent: FeedIntent; videoId?: string }
  | null;

type FeedContentProps = {
  initialVideos: FeedVideo[];
  initialCursor?: string;
  viewerId: string | null;
  targetVideoId?: string;
  initialTab: FeedTab;
  productIntent?: string;
};

function FeedContent({
  initialVideos,
  initialCursor,
  viewerId,
  targetVideoId,
  initialTab,
  productIntent,
}: FeedContentProps) {
  const router = useRouter();
  const { authState, userId } = useFeedAuth();
  const stage = useFeedStage();

  const mergedVideos = useMemo(() => {
    if (initialTab !== "for-you" || initialVideos.length === 0 || typeof window === "undefined") {
      return initialVideos;
    }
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
  const { videos, isLoading, error, hasMore } = controller.state;
  const { loadInitialFeed, loadMore, retry, setActiveIndex, ensureDeepLinkVideo } = controller;

  const [liveIndex, setLiveIndex] = useState(() => {
    if (!targetVideoId) return 0;
    const idx = mergedVideos.findIndex((v) => v.id === targetVideoId);
    return idx >= 0 ? idx : 0;
  });
  const [soundOn, setSoundOn] = useState(false);
  const [sheet, setSheet] = useState<SheetState>(null);
  const snapRef = useRef<HTMLDivElement | null>(null);
  const viewedRef = useRef<Set<string>>(new Set());

  const interactions = useFeedInteractions({
    authState,
    onRequireAuth: useCallback(
      (intent: FeedIntent, videoId?: string) => setSheet({ kind: "auth", intent, videoId }),
      []
    ),
  });

  const geomInput = useMemo(
    () => ({
      width: stage.width,
      height: stage.height,
      safeTop: stage.safeTop,
      safeBottom: stage.safeBottom,
      isDesktop: stage.isDesktop,
    }),
    [stage.width, stage.height, stage.safeTop, stage.safeBottom, stage.isDesktop]
  );
  const geomWithProduct = useMemo(
    () => deriveFeedGeometry({ ...geomInput, hasProduct: true }),
    [geomInput]
  );
  const geomNoProduct = useMemo(
    () => deriveFeedGeometry({ ...geomInput, hasProduct: false }),
    [geomInput]
  );

  useEffect(() => {
    setSoundOn(getSoundPref());
  }, []);

  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (!isLoading || initialLoadRef.current) return;
    if (userId) {
      initialLoadRef.current = true;
      loadInitialFeed();
      return;
    }
    if (authState === "ANONYMOUS" && mergedVideos.length === 0) {
      initialLoadRef.current = true;
      loadInitialFeed();
    }
  }, [isLoading, userId, authState, mergedVideos.length, loadInitialFeed]);

  const scrollToIndex = useCallback((index: number) => {
    const el = snapRef.current;
    if (!el) return;
    el.scrollTop = index * el.clientHeight;
  }, []);

  useLayoutEffect(() => {
    if (!targetVideoId) return;
    const idx = videos.findIndex((v) => v.id === targetVideoId);
    if (idx < 0 || idx === liveIndex) return;
    setLiveIndex(idx);
    scrollToIndex(idx);
  }, [targetVideoId, videos, liveIndex, scrollToIndex]);

  useEffect(() => {
    if (!targetVideoId) return;
    if (videos.some((v) => v.id === targetVideoId)) return;
    let cancelled = false;
    ensureDeepLinkVideo(targetVideoId).then((found) => {
      if (cancelled || !found) return;
      loadInitialFeed();
    });
    return () => {
      cancelled = true;
    };
  }, [targetVideoId, videos, ensureDeepLinkVideo, loadInitialFeed]);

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

  const showEndCard = !hasMore && !isLoading && !error && videos.length > 0;
  const slideCount = videos.length + (showEndCard ? 1 : 0);

  useEffect(() => {
    const root = snapRef.current;
    if (!root || slideCount === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          if (Number.isFinite(index)) setLiveIndex(index);
        }
      },
      { root, threshold: 0.6 }
    );
    root.querySelectorAll("[data-index]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [slideCount]);

  useEffect(() => {
    if (liveIndex >= videos.length) return;
    const video = videos[liveIndex];
    if (!video) return;
    if (controller.state.activeIndex !== liveIndex) setActiveIndex(liveIndex);
    if (!viewedRef.current.has(video.id)) {
      viewedRef.current.add(video.id);
      sendFeedEvents([{ type: "view", targetId: video.id }]);
    }
    if (liveIndex >= videos.length - 3) loadMore();
  }, [liveIndex, videos, controller.state.activeIndex, setActiveIndex, loadMore]);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);

  const handleTabChange = useCallback(
    (tab: FeedTab) => {
      if (tab === "following") {
        router.replace("/feed?tab=following");
      } else {
        router.replace("/feed");
      }
    },
    [router]
  );

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundPref(next);
      return next;
    });
  }, []);

  const handleAutoplayBlocked = useCallback(() => {
    setSoundOn(false);
    setSoundPref(false);
  }, []);

  const handleWatchAgain = useCallback(() => {
    viewedRef.current.clear();
    setLiveIndex(0);
    scrollToIndex(0);
  }, [scrollToIndex]);

  const closeSheet = useCallback(() => setSheet(null), []);

  const sheetVideo =
    sheet && sheet.kind !== "auth" ? videos.find((v) => v.id === sheet.videoId) : undefined;

  const chromeGeom = geomNoProduct;

  return (
    <div className="fn-root">
      <div className="fn-stage" ref={stage.stageRef}>
        {error ? (
          <FeedErrorState message={error} onRetry={retry} />
        ) : isLoading ? (
          <FeedLoadingState poster={mergedVideos[0]?.thumbnailUrl} />
        ) : videos.length === 0 ? (
          <FeedEmptyState tab={initialTab} />
        ) : (
          <div className="fn-snap" ref={snapRef} inert={sheet ? true : undefined}>
            {videos.map((video, index) => (
              <VideoSlide
                key={video.id}
                video={video}
                index={index}
                active={index === liveIndex}
                geometry={video.products.length > 0 ? geomWithProduct : geomNoProduct}
                soundOn={soundOn}
                viewerId={userId ?? viewerId}
                videoState={interactions.getVideoState(video)}
                creatorState={interactions.getCreatorState(video)}
                onLike={() => interactions.toggleLike(video)}
                onSave={() => interactions.toggleSave(video)}
                onShare={() => interactions.shareVideo(video)}
                onToggleFollow={() => interactions.toggleFollow(video)}
                onOpenComments={() => setSheet({ kind: "comments", videoId: video.id })}
                onOpenProduct={() => setSheet({ kind: "product", videoId: video.id })}
                onAutoplayBlocked={handleAutoplayBlocked}
              />
            ))}
            {showEndCard && (
              <section className="fn-slide" data-index={videos.length} aria-label="End of feed">
                <EndCard onRefresh={handleWatchAgain} />
              </section>
            )}
          </div>
        )}
        <TopBar
          tab={initialTab}
          onTabChange={handleTabChange}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          style={{ top: chromeGeom.topBarTop, height: FEED_CONSTANTS.topBarHeight }}
        />
        <BottomNav safeBottom={stage.safeBottom} />
        {sheet?.kind === "auth" && (
          <AuthSheet intent={sheet.intent} videoId={sheet.videoId} onClose={closeSheet} />
        )}
        {sheet?.kind === "comments" && sheetVideo && (
          <CommentsSheet
            videoId={sheet.videoId}
            commentCount={interactions.getVideoState(sheetVideo).commentCount}
            authState={authState}
            onClose={closeSheet}
            onCommented={interactions.registerComment}
            onRequireAuth={() =>
              setSheet({ kind: "auth", intent: "comment", videoId: sheet.videoId })
            }
          />
        )}
        {sheet?.kind === "product" && sheetVideo && (
          <ProductSheet video={sheetVideo} initialProductId={sheet.productId} onClose={closeSheet} />
        )}
      </div>
    </div>
  );
}

export function FeedNextClient(props: FeedContentProps) {
  return (
    <FeedProvider initialUserId={props.viewerId}>
      <FeedContent key={props.initialTab} {...props} />
    </FeedProvider>
  );
}
