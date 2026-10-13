"use client";

import { useCallback, useMemo, useRef } from "react";

export type FeedDisclosure = "SELF_PURCHASED" | "AFFILIATE" | "PAID_PARTNERSHIP";

export type FeedVideo = {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  captionTrackUrl?: string | null;
  duration: number | null;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  viewCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  disclosure: FeedDisclosure | null;
  creator: {
    id: string;
    username: string;
    name: string;
    image: string | null;
    isVerified: boolean;
    followerCount: number;
    isFollowing: boolean;
    displayName?: string | null;
  };
  products: {
    id: string;
    title: string;
    url: string;
    price: string;
    mrp: string;
    discountPercent: string;
    couponCode: string | null;
    clickCount: number;
    imageUrl: string;
    realImageUrl: string;
    isAffiliate: boolean;
    storeName: string | null;
    goodFor: string | null;
    skipIf: string | null;
    urlCheckedAt: string | null;
  }[];
  category: string | null;
};

type FetchFeedResult = {
  videos: FeedVideo[];
  nextCursor: string | undefined;
  viewerId: string | null;
};

export function useFeedDataSource() {
  const pendingRef = useRef<Map<string, Promise<FetchFeedResult>>>(new Map());

  const fetchFeed = useCallback(async (params?: URLSearchParams): Promise<FetchFeedResult> => {
    const key = params?.toString() ?? "default";
    if (pendingRef.current.has(key)) {
      return pendingRef.current.get(key)!;
    }

    const url = `/api/feed${params ? `?${params}` : ""}`;
    const promise = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error("Feed fetch failed");
      return res.json();
    });

    pendingRef.current.set(key, promise);
    // De-dupe entry must clear on REJECTION too — otherwise a failed request
    // stays in the map forever and every retry replays the same rejection
    // instead of issuing a new fetch (retry becomes a no-op).
    pendingRef.current.get(key)!.finally(() => {
      if (pendingRef.current.get(key) === promise) pendingRef.current.delete(key);
    }).catch(() => {});
    return promise as Promise<FetchFeedResult>;
  }, []);

  const ensureVideoInFeed = useCallback(
    async (videoId: string): Promise<boolean> => {
      // Check if video already exists in cache via sessionStorage
      let cached: FeedVideo[] = [];
      try {
        cached = JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]") as FeedVideo[];
        if (cached.find((v: FeedVideo) => v.id === videoId)) return true;
      } catch {
        // An unreadable cache reads as not-cached, which is the path that triggers the fetch below.
      }

      // Fetch current feed - use fetchFeed from closure
      let hasVideo = false;
      try {
        const params = new URLSearchParams({ viewerRequired: "1" });
        const result = await fetchFeed(params);
        hasVideo = result.videos.some((v: FeedVideo) => v.id === videoId);
        
        // Cache it, stripped of viewer personalization so a stale snapshot can
        // never leak another session's isLiked/isSaved/isFollowing state back.
        try {
          const stripped = (hasVideo ? result.videos.filter((v: FeedVideo) => v.id === videoId) : []).map(
            (v: FeedVideo) => ({
              ...v,
              isLiked: false,
              isSaved: false,
              creator: { ...v.creator, isFollowing: false },
            })
          );
          const allVideos = [...cached, ...stripped];
          sessionStorage.setItem("getnayi:feed-cache", JSON.stringify(allVideos));
        } catch {
          // The cache write is a perf optimisation: a quota error must not turn a successful lookup into a failure.
        }
      } catch {
        // A failed feed fetch answers false (not in feed); this guard must not throw into the callers navigation path.
      }
      
      return hasVideo;
    },
    [fetchFeed]
  );

  return useMemo(() => ({ fetchFeed, ensureVideoInFeed }), [fetchFeed, ensureVideoInFeed]);
}
