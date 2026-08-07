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
    posterUrl: apiVideo.thumbnailUrl || apiVideo.videoUrl,
    likes: apiVideo.likeCount || 0,
    comments: apiVideo.commentCount || 0,
    shares: apiVideo.shareCount || 0,
    saves: apiVideo.saveCount || 0,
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
  const firstRender = useRef(true);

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

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      if (initialItems) return;
    }
    fetchFeed();
  }, [fetchFeed, initialItems]);

  return { items, loading, error, viewerId, refetch: fetchFeed };
}