"use client";

import { useCallback, useRef, useState } from "react";
import type { FeedVideo } from "./FeedDataSource";
import { useFeedDataSource } from "./FeedDataSource";

export type FeedTab = "for-you" | "following";

type FeedState = {
  videos: FeedVideo[];
  activeIndex: number;
  isLoading: boolean;
  error: string | null;
  hasMore: boolean;
  tab: FeedTab;
};

export function useFeedController(
  initialTab: FeedTab = "for-you",
  initialVideos: FeedVideo[] = [],
  initialCursor?: string
) {
  const dataSource = useFeedDataSource();
  const [state, setState] = useState<FeedState>({
    videos: initialVideos,
    activeIndex: 0,
    isLoading: initialVideos.length === 0,
    error: null,
    hasMore: !!initialCursor,
    tab: initialTab,
  });

  const cursorRef = useRef<string | undefined>(initialCursor);

  const buildParams = useCallback((tab: FeedTab, cursor?: string) => {
    const params = new URLSearchParams({ viewerRequired: "1" });
    if (tab === "following") params.set("tab", "following");
    if (cursor) params.set("cursor", cursor);
    return params;
  }, []);

  const loadInitialFeed = useCallback(async () => {
    try {
      const result = await dataSource.fetchFeed(buildParams(state.tab));

      cursorRef.current = result.nextCursor;

      let merged = result.videos;
      if (state.tab === "for-you") {
        try {
          const cached = JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]");
          if (Array.isArray(cached) && cached.length > 0) {
            merged = Array.from(
              new Map([...result.videos, ...cached].map((v: FeedVideo) => [v.id, v])).values()
            );
          }
        } catch {}
      }

      setState({
        videos: merged,
        activeIndex: 0,
        isLoading: false,
        error: null,
        hasMore: !!result.nextCursor,
        tab: state.tab,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err.message : "Failed to load feed",
      }));
    }
  }, [dataSource, buildParams, state.tab]);

  const loadMore = useCallback(async () => {
    if (state.isLoading || !state.hasMore) return;
    const cursor = cursorRef.current;
    if (!cursor) return;

    setState((prev) => ({ ...prev, isLoading: true }));

    try {
      const result = await dataSource.fetchFeed(buildParams(state.tab, cursor));
      cursorRef.current = result.nextCursor;

      setState((prev) => {
        const seen = new Set(prev.videos.map((v) => v.id));
        const fresh = result.videos.filter((v) => !seen.has(v.id));
        return {
          ...prev,
          videos: [...prev.videos, ...fresh],
          isLoading: false,
          hasMore: !!result.nextCursor,
        };
      });
    } catch {
      setState((prev) => ({ ...prev, isLoading: false }));
    }
  }, [dataSource, buildParams, state.isLoading, state.hasMore, state.tab]);

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    loadInitialFeed();
  }, [loadInitialFeed]);

  const setActiveIndex = useCallback((index: number) => {
    setState((prev) => ({
      ...prev,
      activeIndex: Math.max(0, Math.min(index, prev.videos.length - 1)),
    }));
  }, []);

  return {
    state,
    loadInitialFeed,
    loadMore,
    retry,
    setActiveIndex,
    ensureDeepLinkVideo: dataSource.ensureVideoInFeed,
  };
}
