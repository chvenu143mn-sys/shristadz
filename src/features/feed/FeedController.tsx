"use client";

import { useCallback, useRef, useState } from "react";
import type { FeedVideo } from "./FeedDataSource";
import { useFeedDataSource } from "./FeedDataSource";
import { trackEvent } from "@/services/analytics";
import { FEED_TABS, type FeedTabId } from "@/lib/navigation";

export type FeedTab = FeedTabId;

/**
 * The sessionStorage snapshot is untrusted input: it was written by an older
 * build of this app, survives a creator purge or a shape change, and is
 * trivially editable from the console. `loadFeed.formatFeedVideos` guarantees
 * `id` plus a non-null `creator` carrying `id`/`username`  -  every consumer
 * dereferences exactly those (`getCreatorState`, `seedFollowStore`, the Map
 * dedupe key). A row missing them is not a degraded card, it unmounts the
 * whole feed, so it is dropped here at the source instead of downstream.
 */
export function sanitizeCachedFeed(raw: unknown): FeedVideo[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is FeedVideo => {
    if (!v || typeof v !== "object") return false;
    const video = v as Partial<FeedVideo>;
    if (typeof video.id !== "string" || video.id.length === 0) return false;
    const creator = video.creator as FeedVideo["creator"] | null | undefined;
    return !!creator && typeof creator.id === "string" && typeof creator.username === "string";
  });
}

type FeedState = {
  videos: FeedVideo[];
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
    isLoading: initialVideos.length === 0,
    isPaginating: false,
    error: null,
    hasMore: !!initialCursor,
    tab: initialTab,
  });

  const cursorRef = useRef<string | undefined>(initialCursor);
  const feedLoadedSentRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const buildParams = useCallback((tab: FeedTab, cursor?: string) => {
    const params = new URLSearchParams({ viewerRequired: "1" });
    if (tab === FEED_TABS[1].id) params.set("tab", "following");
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
          const cached = sanitizeCachedFeed(JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]"));
          if (cached.length > 0) {
            // Fresh API rows are spread LAST so their personalized values
            // (isLiked/isSaved/isFollowing) win over the stale cached snapshot.
            merged = Array.from(new Map([...cached, ...result.videos].map((v: FeedVideo) => [v.id, v])).values());
          }
        } catch {
          // A corrupt or absent session cache only costs the merge step  -  the fresh API rows merged above still render.
        }
      }

      if (merged.length > 0 && !feedLoadedSentRef.current) {
        feedLoadedSentRef.current = true;
        trackEvent({ name: "feed_loaded", properties: { count: merged.length, tab } });
      }

      setState({
        videos: merged,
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

    // isPaginating must NEVER gate the <FeedSnap> render branch  -  only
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

  return {
    state,
    loadInitialFeed,
    loadMore,
    retry,
    ensureDeepLinkVideo: ensureVideoInFeed,
  };
}
