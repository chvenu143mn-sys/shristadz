"use client";

import { useCallback, useRef, useState } from "react";
import type { FeedVideo } from "./FeedDataSource";
import { useFeedDataSource } from "./FeedDataSource";

export type FeedTab = "for-you" | "following";

type FeedState = {
  videos: FeedVideo[];
  activeIndex: number;
  isLoading: boolean;
  isPaginating: boolean;
  error: string | null;
  hasMore: boolean;
  tab: FeedTab;
};

export function useFeedController(
  initialTab: FeedTab = "for-you",
  initialVideos: FeedVideo[] = [],
  initialCursor?: string
) {
  const { fetchFeed, ensureVideoInFeed } = useFeedDataSource();
  const [state, setState] = useState<FeedState>({
    videos: initialVideos,
    activeIndex: 0,
    isLoading: initialVideos.length === 0,
    isPaginating: false,
    error: null,
    hasMore: !!initialCursor,
    tab: initialTab,
  });

  const cursorRef = useRef<string | undefined>(initialCursor);
  const stateRef = useRef(state);
  stateRef.current = state;

  const buildParams = useCallback((tab: FeedTab, cursor?: string) => {
    const params = new URLSearchParams({ viewerRequired: "1" });
    if (tab === "following") params.set("tab", "following");
    if (cursor) params.set("cursor", cursor);
    return params;
  }, []);

  const loadInitialFeed = useCallback(async () => {
    const tab = stateRef.current.tab;
    try {
      const result = await fetchFeed(buildParams(tab));

      cursorRef.current = result.nextCursor;

      let merged = result.videos;
      if (tab === "for-you") {
        try {
          const cached = JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]");
          if (Array.isArray(cached) && cached.length > 0) {
            // Fresh API rows are spread LAST so their personalized values
            // (isLiked/isSaved/isFollowing) win over the stale cached snapshot.
            merged = Array.from(
              new Map([...cached, ...result.videos].map((v: FeedVideo) => [v.id, v])).values()
            );
          }
        } catch {}
      }

      setState({
        videos: merged,
        activeIndex: 0,
        isLoading: false,
        isPaginating: false,
        error: null,
        hasMore: !!result.nextCursor,
        tab,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        isPaginating: false,
        error: err instanceof Error ? err.message : "Failed to load feed",
      }));
    }
  }, [fetchFeed, buildParams]);

  const loadMore = useCallback(async () => {
    if (stateRef.current.isLoading || stateRef.current.isPaginating || !stateRef.current.hasMore) return;
    const cursor = cursorRef.current;
    if (!cursor) return;
    const tab = stateRef.current.tab;

    // isPaginating must NEVER gate the <FeedSnap> render branch — only
    // isLoading does. Otherwise every append unmounts the snap container,
    // stops the playing video and ejects the viewer to a full-screen loader.
    setState((prev) => ({ ...prev, isPaginating: true }));

    try {
      const result = await fetchFeed(buildParams(tab, cursor));
      cursorRef.current = result.nextCursor;

      setState((prev) => {
        const seen = new Set(prev.videos.map((v) => v.id));
        const fresh = result.videos.filter((v) => !seen.has(v.id));
        return {
          ...prev,
          videos: [...prev.videos, ...fresh],
          isPaginating: false,
          hasMore: !!result.nextCursor,
        };
      });
    } catch {
      setState((prev) => ({ ...prev, isPaginating: false }));
    }
  }, [fetchFeed, buildParams]);

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, isLoading: true, isPaginating: false, error: null }));
    loadInitialFeed();
  }, [loadInitialFeed]);

  const setActiveIndex = useCallback((index: number) => {
    setState((prev) => {
      const next = Math.max(0, Math.min(index, prev.videos.length - 1));
      if (prev.activeIndex === next) return prev;
      return { ...prev, activeIndex: next };
    });
  }, []);

  return {
    state,
    loadInitialFeed,
    loadMore,
    retry,
    setActiveIndex,
    ensureDeepLinkVideo: ensureVideoInFeed,
  };
}
