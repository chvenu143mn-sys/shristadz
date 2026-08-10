"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { VideoPost } from "@/types";
import { formatFollowers } from "@/utils/format";

type FeedCacheEntry = {
  items: VideoPost[];
  nextCursor: string | null;
  at: number;
};

const CACHE_TTL_MS = 90 * 1000;
const feedCache = new Map<string, FeedCacheEntry>();

function readCache(category: string): FeedCacheEntry | null {
  const entry = feedCache.get(category);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    feedCache.delete(category);
    return null;
  }
  return entry;
}

function writeCache(category: string, entry: FeedCacheEntry) {
  feedCache.set(category, entry);
  if (feedCache.size > 10) {
    const oldest = feedCache.keys().next().value;
    if (oldest !== undefined) feedCache.delete(oldest);
  }
}

export function transformApiVideo(apiVideo: any): VideoPost {
  const creator = apiVideo.creator;
  const creatorProfile = creator.creatorProfile;
  const product = apiVideo.products?.[0];
  const category = apiVideo.category;

  return {
    id: apiVideo.id,
    creator: {
      id: creator.id,
      username: creator.username,
      displayName: creatorProfile?.displayName || creator.name || creator.username,
      avatarUrl: creator.image || undefined,
      verified: creator.isVerified || false,
      followers: formatFollowers(creator.followerCount ?? 0),
      following: formatFollowers(creator.followingCount ?? 0),
      bio: creatorProfile?.tagline || creator.tagline || "",
      socialLinks: creatorProfile?.socialLinks ? JSON.parse(creatorProfile.socialLinks) : [],
    },
    product: product
      ? {
          id: product.id,
          title: product.title,
          brand: creatorProfile?.displayName || creator.name || creator.username,
          brandId: creator.id,
          price: product.price ? parseFloat(product.price.replace(/[^0-9.]/g, "")) : 0,
          compareAtPrice: undefined,
          currency: "USD",
          rating: product.rating ?? 0,
          reviewCount: 0,
          imageUrl: product.imageUrl || "",
          sourceUrl: product.url,
          description: apiVideo.description || undefined,
          tags: [],
        }
      : {
          id: "",
          title: "",
          brand: "",
          brandId: "",
          price: 0,
          currency: "USD",
          rating: 0,
          reviewCount: 0,
          imageUrl: "",
          sourceUrl: "",
          tags: [],
        },
    caption: apiVideo.description || apiVideo.title,
    videoUrl: apiVideo.videoUrl,
    embedUrl: apiVideo.embedUrl || "",
    posterUrl: apiVideo.thumbnailUrl && !apiVideo.thumbnailUrl.includes(".m3u8") ? apiVideo.thumbnailUrl : "",
    likes: apiVideo.likeCount || 0,
    comments: apiVideo.commentCount || 0,
    shares: apiVideo.shareCount || 0,
    saves: apiVideo.saveCount || 0,
    liked: !!apiVideo.isLiked,
    saved: !!apiVideo.isSaved,
    music: "Original audio",
    category: category?.name || apiVideo.contentType || "General",
    createdAt: apiVideo.createdAt,
  };
}

export function useFeed(
  category: string,
  options: { initialItems?: VideoPost[]; initialViewerId?: string | null } = {}
) {
  const { initialItems, initialViewerId } = options;
  const cached = useRef(readCache(category));
  const [items, setItems] = useState<VideoPost[]>(initialItems ?? cached.current?.items ?? []);
  const [viewerId, setViewerId] = useState<string | null>(initialViewerId ?? null);
  const [loading, setLoading] = useState(!initialItems && !cached.current);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(!!cached.current?.nextCursor);
  const [error, setError] = useState<string | null>(null);
  const nextCursorRef = useRef<string | null>(cached.current?.nextCursor ?? null);
  const seenIdsRef = useRef<Set<string>>(new Set((initialItems ?? cached.current?.items ?? []).map((v) => v.id)));
  const reqRef = useRef(0);
  const skipInitialFetch = useRef(!!initialItems);

  const fetchFeed = useCallback(async () => {
    const reqId = ++reqRef.current;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category === "following") {
        params.set("tab", "following");
      } else if (category && category !== "all") {
        params.set("category", category);
      }
      const res = await fetch(`/api/feed?${params}`);
      const json = await res.json();
      if (reqId !== reqRef.current) return; // a newer request superseded this one
      if (json.videos) {
        const mapped = (json.videos as any[]).map(transformApiVideo);
        setItems(mapped);
        nextCursorRef.current = json.nextCursor ?? null;
        setHasMore(!!nextCursorRef.current);
        seenIdsRef.current = new Set((json.videos as any[]).map((v: any) => v.id));
        setViewerId(json.viewerId ?? null);
        writeCache(category, { items: mapped, nextCursor: nextCursorRef.current, at: Date.now() });
      } else {
        setItems([]);
        setHasMore(false);
      }
      setError(null);
    } catch {
      if (reqId === reqRef.current) setError("Failed to load feed");
    } finally {
      if (reqId === reqRef.current) setLoading(false);
    }
  }, [category]);

  const loadMore = useCallback(async () => {
    const cursor = nextCursorRef.current;
    if (!cursor) return;
    const reqId = reqRef.current;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ cursor });
      if (category === "following") {
        params.set("tab", "following");
      } else if (category && category !== "all") {
        params.set("category", category);
      }
      const res = await fetch(`/api/feed?${params}`);
      const json = await res.json();
      if (reqId !== reqRef.current) return;
      if (json.videos && json.videos.length > 0) {
        const fresh = (json.videos as any[])
          .map(transformApiVideo)
          .filter((v) => !seenIdsRef.current.has(v.id));
        if (fresh.length > 0) {
          setItems((prev) => {
            const next = [...prev, ...fresh];
            writeCache(category, { items: next, nextCursor: json.nextCursor ?? null, at: Date.now() });
            return next;
          });
          fresh.forEach((v) => seenIdsRef.current.add(v.id));
        }
      }
      nextCursorRef.current = json.nextCursor ?? null;
      setHasMore(!!nextCursorRef.current);
    } catch {
      // keep the current list; the next scroll attempt will retry
    } finally {
      if (reqId === reqRef.current) setLoadingMore(false);
    }
  }, [category]);

  const rehydrateFlags = useCallback(async () => {
    try {
      const meRes = await fetch("/api/me");
      if (!meRes.ok) return;
      const me = await meRes.json();
      if (!me?.id) return;
      const params = new URLSearchParams({ viewerRequired: "1" });
      const res = await fetch(`/api/feed?${params}`);
      const json = await res.json();
      if (!json?.videos) return;
      setItems((prev) =>
        prev.map((it) => {
          const fresh = (json.videos as any[]).find((v) => v.id === it.id);
          if (!fresh) return it;
          return { ...it, liked: !!fresh.isLiked, saved: !!fresh.isSaved };
        })
      );
      setViewerId(me.id);
    } catch {
      // best-effort; keep the initial render state
    }
  }, []);

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    fetchFeed();
  }, [fetchFeed]);

  // Category switch: if the target category is cached, restore it instantly
  // so the tab doesn't flash the previous category's items while fetching.
  const prevCategoryRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevCategoryRef.current === null) {
      prevCategoryRef.current = category;
      return;
    }
    prevCategoryRef.current = category;
    const entry = readCache(category);
    if (!entry) return;
    setItems(entry.items);
    nextCursorRef.current = entry.nextCursor;
    setHasMore(!!entry.nextCursor);
    seenIdsRef.current = new Set(entry.items.map((v) => v.id));
  }, [category]);

  useEffect(() => {
    if (initialViewerId == null && (initialItems?.length ?? 0) > 0) {
      const hasSession = document.cookie.includes("sb-");
      if (hasSession) rehydrateFlags();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { items, loading, loadingMore, error, viewerId, hasMore, refetch: fetchFeed, loadMore };
}
