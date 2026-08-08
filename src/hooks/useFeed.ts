"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { VideoPost } from "@/types";
import { formatFollowers } from "@/utils/format";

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
    posterUrl: apiVideo.thumbnailUrl || apiVideo.videoUrl,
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
  const [items, setItems] = useState<VideoPost[]>(initialItems ?? []);
  const [viewerId, setViewerId] = useState<string | null>(initialViewerId ?? null);
  const [loading, setLoading] = useState(!initialItems);
  const [error, setError] = useState<string | null>(null);
  const skipInitialFetch = useRef(!!initialItems);

  const fetchFeed = useCallback(async () => {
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
      if (json.videos) {
        setItems(json.videos.map(transformApiVideo));
        setViewerId(json.viewerId ?? null);
      } else {
        setItems([]);
      }
      setError(null);
    } catch {
      setError("Failed to load feed");
    } finally {
      setLoading(false);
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

  useEffect(() => {
    if (initialViewerId == null && (initialItems?.length ?? 0) > 0) {
      rehydrateFlags();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { items, loading, error, viewerId, refetch: fetchFeed };
}