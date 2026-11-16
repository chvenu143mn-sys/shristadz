"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";
import { trackEvent } from "@/services/analytics";
import { useFeedAuth } from "@/providers/feed-context";
import { useFeedController, type FeedTab } from "@/features/feed/FeedController";
import type { FeedVideo } from "@/types/feed";
import { getSoundPref, setSoundPref } from "@/features/feed/soundPref";
import { isAllowedProductUrl } from "@/lib/product-url";
import { openExternalUrl } from "@/lib/external-link";
import { useLiveTable, useOnLive, useThrottledLive } from "@/lib/realtime";
import { deriveFeedGeometry, useFeedStage } from "../../geometry";
import { sendFeedEvents, useFeedInteractions, type FeedIntent } from "../../interactions";
import { seedFollowStore } from "@/lib/follow-store";

type UseFeedRuntimeOptions = {
  initialVideos: FeedVideo[];
  initialCursor?: string;
  viewerId: string | null;
  targetVideoId?: string;
  initialTab: FeedTab;
  productIntent?: string;
  onRequireAuth: (intent: FeedIntent, videoId?: string) => void;
};

export function useFeedRuntime({
  initialVideos,
  initialCursor,
  viewerId,
  targetVideoId,
  initialTab,
  productIntent,
  onRequireAuth,
}: UseFeedRuntimeOptions) {
  const router = useRouter();
  const { authState, userId } = useFeedAuth();
  const stage = useFeedStage();

  const [cachedVideos, setCachedVideos] = useState<FeedVideo[]>([]);

  useEffect(() => {
    if (initialTab !== "for-you" || initialVideos.length === 0) return;
    try {
      const cached = JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]");
      if (Array.isArray(cached) && cached.length > 0) {
        setCachedVideos((cached as FeedVideo[]).filter((v) => v?.creator));
      }
    } catch {
      // The cached feed is only a paint optimisation  -  the real fetch runs regardless.
    }
  }, [initialVideos, initialTab]);

  const mergedVideos = useMemo(() => {
    if (cachedVideos.length === 0) return initialVideos;
    // Fresh server rows are spread LAST so their personalized values
    // (isLiked/isSaved/isFollowing) win over the stale cached snapshot.
    return Array.from(
      new Map([...cachedVideos, ...initialVideos].map((v: FeedVideo) => [v.id, v])).values()
    );
  }, [cachedVideos, initialVideos]);

  const controller = useFeedController(initialTab, mergedVideos, initialCursor);
  const { isLoading, isPaginating, error, hasMore } = controller.state;
  // The controller re-merges the raw sessionStorage snapshot on every load, so a
  // row cached before a creator purge can still land here. FeedVideo.creator is
  // non-nullable and every consumer (FeedSnap -> getCreatorState) dereferences it
  // unguarded, which unmounts the whole feed  -  drop such rows instead.
  const videos = useMemo(() => controller.state.videos.filter((v) => v?.creator), [controller.state.videos]);
  const { loadInitialFeed, loadMore, retry, ensureDeepLinkVideo } = controller;

  const videosRef = useRef(videos);
  videosRef.current = videos;

  const [liveIndex, setLiveIndex] = useState(() => {
    if (!targetVideoId) return 0;
    const idx = mergedVideos.findIndex((v) => v.id === targetVideoId);
    return idx >= 0 ? idx : 0;
  });
  const [soundOn, setSoundOn] = useState(false);
  const snapRef = useRef<HTMLDivElement | null>(null);
  const viewedRef = useRef<Set<string>>(new Set());

  // Geometry anchors against the STAGE (full viewport) height with the
  // MEASURED persistent-nav height (chromeHeight). Slides fill the stage;
  // the video extends beneath the opaque nav (TikTok-style) and every
  // overlay (dock/creator/rail) is positioned above the real nav edge.
  // No CSS insets, no snap-height substitutions  -  one source of truth.

  const interactions = useFeedInteractions({
    authState,
    onRequireAuth,
  });

  useEffect(() => {
    seedFollowStore(
      videos.map((v) => ({
        creatorId: v.creator.id,
        following: v.creator.isFollowing,
        followerCount: v.creator.followerCount,
      }))
    );
  }, [videos]);

  const geomInput = useMemo(
    () => ({
      width: stage.width,
      height: stage.height,
      safeTop: stage.safeTop,
      safeBottom: stage.safeBottom,
      isDesktop: stage.isDesktop,
      isTablet: stage.isTablet,
      hasRail: stage.hasRail,
      chromeHeight: stage.chromeHeight,
    }),
    [stage.width, stage.height, stage.safeTop, stage.safeBottom, stage.isDesktop, stage.isTablet, stage.hasRail, stage.chromeHeight]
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
    // The server already rendered this tab's videos (initialVideos from
    // loadFeed in feed/page.tsx), so there is nothing to fetch yet - the SSR
    // rows ARE the fresh, personalized ones. Refetching here would repeat the
    // entire /api/feed round trip on every first paint for zero new data (the
    // old code did exactly that for every authenticated visitor).
    if (mergedVideos.length > 0) {
      initialLoadRef.current = true;
      return;
    }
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
        openExternalUrl(productIntent);
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("product");
      router.replace(url.pathname + url.search);
    }
  }, [productIntent, authState, router]);

  const showEndCard = !hasMore && !isLoading && !error && videos.length > 0;

  useEffect(() => {
    const root = snapRef.current;
    if (!root || videos.length === 0) return;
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
  }, [videos]);

  const restoreRef = useRef<false | "restoring" | "restored">(false);
  useEffect(() => {
    if (liveIndex >= videos.length) return;
    const video = videos[liveIndex];
    if (!video) return;
    if (!viewedRef.current.has(video.id)) {
      viewedRef.current.add(video.id);
      sendFeedEvents([{ type: "view", targetId: video.id }]);
    }
    if (restoreRef.current === "restored") {
      try {
        sessionStorage.setItem("getnayi:feed-position", JSON.stringify({ videoId: video.id, at: Date.now() }));
      } catch {
        // The position hint is restored best-effort; a quota error does not affect playback.
      }
    }
    if (liveIndex >= videos.length - 3) loadMore();
  }, [liveIndex, videos, loadMore]);

  useEffect(() => {
    if (targetVideoId || videos.length === 0 || restoreRef.current === "restored") return;
    try {
      const saved = JSON.parse(sessionStorage.getItem("getnayi:feed-position") ?? "null");
      if (!saved?.videoId || Date.now() - saved.at > 30 * 60 * 1000) {
        restoreRef.current = "restored";
        return;
      }
      const idx = videos.findIndex((v) => v.id === saved.videoId);
      if (idx > 0) {
        restoreRef.current = "restoring";
        setLiveIndex(idx);
        requestAnimationFrame(() => {
          scrollToIndex(idx);
          restoreRef.current = "restored";
        });
      } else {
        restoreRef.current = "restored";
      }
    } catch {
      restoreRef.current = "restored";
    }
    // run once when the feed list first becomes available
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videos.length > 0]);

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

  const chromeGeom = geomNoProduct;

  // ---- Live freshness: creator publishes, moderation, reconnect gaps ----
  const { toast } = useToast();
  const [newCount, setNewCount] = useState(0);
  const liveIndexRef = useRef(liveIndex);
  liveIndexRef.current = liveIndex;

  // How many videos on the server are newer than our current head?
  const checkFresh = useCallback(async () => {
    if (typeof window === "undefined" || document.visibilityState !== "visible") return;
    try {
      const params = new URLSearchParams({ viewerRequired: "1" });
      if (initialTab === "following") params.set("tab", "following");
      const res = await fetch(`/api/feed?${params}`);
      if (!res.ok) return;
      const data = await res.json();
      const fresh: FeedVideo[] = data.videos ?? data.items ?? [];
      if (!Array.isArray(fresh) || fresh.length === 0) return;
      const seen = new Set(videosRef.current.map((v) => v.id));
      const unseen = fresh.filter((v) => !seen.has(v.id)).length;
      if (unseen > 0) setNewCount((prev) => Math.max(prev, unseen));
    } catch {
      // New-posts polling is best-effort: a failed poll just delays the pill until the next tick.
    }
  }, [initialTab]);

  const throttledCheck = useThrottledLive(checkFresh, 20_000);

  // Reconnect gaps close when the app returns to a live state.
  useOnLive(() => throttledCheck());

  // Moderation/admin change affecting a listed video: drop it from the
  // local snapshot + cache, refresh, and restore the viewer's position.
  const pendingRemovals = useRef<Set<string>>(new Set());
  const restoreAfterRefresh = useRef<string | null>(null);

  const flushRemovals = useCallback(async () => {
    if (pendingRemovals.current.size === 0) return;
    const ids = Array.from(pendingRemovals.current);
    pendingRemovals.current.clear();
    const listed = new Set(videosRef.current.map((v) => v.id));
    if (!ids.some((id) => listed.has(id))) return;
    try {
      const cached = JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]");
      if (Array.isArray(cached)) {
        const kept = cached.filter((v: FeedVideo) => !ids.includes(v.id));
        sessionStorage.setItem("getnayi:feed-cache", JSON.stringify(kept));
      }
    } catch {
      // Trimming hidden videos from the cache is bookkeeping  -  a stale entry costs one extra render, not correctness.
    }
    restoreAfterRefresh.current = videosRef.current[liveIndexRef.current]?.id ?? null;
    toast("Feed updated");
    await loadInitialFeed();
  }, [loadInitialFeed, toast]);

  const throttledFlush = useThrottledLive(() => void flushRemovals(), 10_000);

  // Narrow subscriptions rather than one `event: "*"` sweep: Video rows are
  // rewritten on every counter bump, so an unfiltered channel pushed every
  // view/like/save on the platform here only for the handler to discard it.
  // DELETEs keep no filter so a hard delete of a published video still lands.
  useLiveTable({
    table: "Video",
    event: "INSERT",
    filter: "status=eq.PUBLISHED",
    onEvent: ({ new: row }) => {
      if (String(row.status ?? "") === "PUBLISHED") throttledCheck();
    },
  });

  useLiveTable({
    table: "Video",
    event: "DELETE",
    onEvent: ({ old: oldRow }) => {
      const id = String(oldRow.id ?? "");
      if (!id) return;
      pendingRemovals.current.add(id);
      throttledFlush();
    },
  });

  useLiveTable({
    table: "Video",
    event: "UPDATE",
    filter: "status=neq.PUBLISHED",
    onEvent: ({ new: row }) => {
      const status = String(row.status ?? "");
      if (!status || status === "PUBLISHED") return;
      const id = String(row.id ?? "");
      if (!id) return;
      pendingRemovals.current.add(id);
      throttledFlush();
    },
  });

  useEffect(() => {
    if (!restoreAfterRefresh.current) return;
    const id = restoreAfterRefresh.current;
    restoreAfterRefresh.current = null;
    const idx = videos.findIndex((v) => v.id === id);
    const to = idx >= 0 ? idx : 0;
    setLiveIndex(to);
    scrollToIndex(to);
  }, [videos, scrollToIndex]);

  const refreshForNew = useCallback(async () => {
    setNewCount(0);
    setLiveIndex(0);
    scrollToIndex(0);
    await loadInitialFeed();
  }, [loadInitialFeed, scrollToIndex]);

  return {
    videos,
    isLoading,
    isPaginating,
    error,
    hasMore,
    retry,
    mergedVideos,
    liveIndex,
    soundOn,
    snapRef,
    interactions,
    geomWithProduct,
    geomNoProduct,
    chromeGeom,
    showEndCard,
    stage,
    authState,
    userId,
    viewerId,
    initialTab,
    router,
    scrollToIndex,
    handleTabChange,
    toggleSound,
    handleAutoplayBlocked,
    handleWatchAgain,
    newCount,
    refreshForNew,
  };
}
