"use client";

import { useCallback, useRef } from "react";

export type FeedVideo = {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: number | null;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  viewCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  creator: {
    id: string;
    username: string;
    name: string;
    image: string | null;
    isVerified: boolean;
    followerCount: number;
    displayName?: string | null;
  };
  products: { id: string; title: string; url: string; price: string; imageUrl: string }[];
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
    if (pendingRef.current.has(params?.toString() ?? "default")) {
      return pendingRef.current.get(params?.toString() ?? "default")!;
    }

    const url = `/api/feed${params ? `?${params}` : ""}`;
    const promise = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error("Feed fetch failed");
      return res.json();
    });

    pendingRef.current.set(params?.toString() ?? "default", promise);
    const result = await promise;
    pendingRef.current.delete(params?.toString() ?? "default");
    return result as FetchFeedResult;
  }, []);

  const ensureVideoInFeed = useCallback(
    async (videoId: string): Promise<boolean> => {
      // Check if video already exists in cache via sessionStorage
      let cached: FeedVideo[] = [];
      try {
        cached = JSON.parse(sessionStorage.getItem("getnayi:feed-cache") ?? "[]") as FeedVideo[];
        if (cached.find((v: FeedVideo) => v.id === videoId)) return true;
      } catch {}

      // Fetch current feed - use fetchFeed from closure
      let hasVideo = false;
      try {
        const params = new URLSearchParams({ viewerRequired: "1" });
        const result = await fetchFeed(params);
        hasVideo = result.videos.some((v: FeedVideo) => v.id === videoId);
        
        // Cache it
        try {
          const allVideos = [...cached, ...(hasVideo ? result.videos.filter((v: FeedVideo) => v.id === videoId) : [])];
          sessionStorage.setItem("getnayi:feed-cache", JSON.stringify(allVideos));
        } catch {}
      } catch {}
      
      return hasVideo;
    },
    [fetchFeed]
  );

  return { fetchFeed, ensureVideoInFeed };
}
