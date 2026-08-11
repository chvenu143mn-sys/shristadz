import type { FeedVideo } from "./FeedDataSource";
import type { Brand, Category, Creator, Product, Comment, VideoPost } from "@/types";

export function transformApiVideo(apiVideo: any): FeedVideo {
  const creator = apiVideo.creator;
  const products = (apiVideo.products ?? []).map((p: any) => ({
    id: p.id,
    title: p.title,
    url: p.url,
    price: p.price || "0",
    imageUrl: p.imageUrl || "",
  }));

  return {
    id: apiVideo.id,
    title: apiVideo.title || "",
    description: apiVideo.description || apiVideo.title || "",
    videoUrl: apiVideo.videoUrl || "",
    thumbnailUrl: apiVideo.thumbnailUrl || "",
    duration: apiVideo.duration || null,
    likeCount: apiVideo.likeCount || 0,
    commentCount: apiVideo.commentCount || 0,
    saveCount: apiVideo.saveCount || 0,
    viewCount: apiVideo.viewCount || 0,
    isLiked: !!apiVideo.isLiked,
    isSaved: !!apiVideo.isSaved,
    createdAt: apiVideo.createdAt || "",
    creator: {
      id: creator?.id || "",
      username: creator?.username || "",
      name: creator?.name || "",
      image: creator?.image || null,
      isVerified: !!creator?.isVerified,
      followerCount: creator?.followerCount || 0,
      displayName: creator?.creatorProfile?.displayName || null,
    },
    products,
    category: apiVideo.category?.slug || null,
  };
}

// Legacy API mappers for backward compatibility
export function apiCreator(raw: any): Creator {
  const profile = raw?.creatorProfile;
  return {
    id: raw.id,
    username: raw.username,
    displayName: profile?.displayName || raw.name || raw.username,
    avatarUrl: raw.image || "",
    verified: !!raw.isVerified,
    followers: String(raw.followerCount ?? 0),
    following: String(raw.followingCount ?? 0),
    bio: profile?.tagline || "",
    socialLinks: [],
  };
}

export function apiCreatorCard(raw: any): Creator {
  const profile = raw?.creatorProfile;
  return {
    id: raw.id,
    username: raw.username,
    displayName: profile?.displayName || raw.name || raw.username,
    avatarUrl: raw.image || "",
    verified: !!raw.isVerified,
    followers: String(raw.followerCount ?? 0),
    following: "0",
    bio: profile?.tagline || "",
    socialLinks: [],
  };
}

export function apiBrandCard(raw: any): Brand {
  const profile = raw?.brandProfile;
  return {
    id: raw.id,
    name: profile?.brandName || raw.name || raw.username,
    logoUrl: profile?.logo || raw.image || "",
    bannerUrl: "",
    description: profile?.description || "",
    website: profile?.website || "",
    categories: [],
    followers: String(raw.followerCount ?? 0),
    verified: !!raw.isVerified,
  };
}

export function apiProduct(raw: any, creatorRaw?: any): Product {
  const creator = creatorRaw?.creatorProfile;
  return {
    id: raw.id,
    title: raw.title,
    brand: creator?.displayName || creatorRaw?.name || creatorRaw?.username || "",
    brandId: creatorRaw?.id || "",
    price: parseFloat(String(raw.price ?? 0).replace(/[^0-9.]/g, "")) || 0,
    compareAtPrice: undefined,
    currency: "USD",
    rating: 0,
    reviewCount: 0,
    imageUrl: raw.imageUrl || "",
    sourceUrl: raw.url || "",
    tags: [],
  };
}

export function apiVideo(raw: any): VideoPost {
  const creator = raw.creator;
  const product = raw.products?.[0];
  
  return {
    id: raw.id,
    creator: apiCreator(creator ?? {}),
    product: product ? apiProduct(product, creator) : {
      id: "",
      title: "",
      brand: "",
      brandId: "",
      price: 0,
      compareAtPrice: undefined,
      currency: "USD",
      rating: 0,
      reviewCount: 0,
      imageUrl: "",
      sourceUrl: "",
      tags: [],
    },
    caption: raw.description || raw.title || "",
    videoUrl: raw.videoUrl || "",
    embedUrl: raw.embedUrl || "",
    posterUrl: raw.thumbnailUrl || "",
    likes: raw.likeCount || 0,
    comments: raw.commentCount || 0,
    shares: raw.shareCount || 0,
    saves: raw.saveCount || 0,
    liked: !!raw.isLiked,
    saved: !!raw.isSaved,
    music: "Original audio",
    category: raw.category?.slug || "General",
    createdAt: raw.createdAt || "",
  };
}

export function apiCategory(raw: any): Category {
  return { id: raw.slug, label: raw.name };
}

export function apiComment(raw: any): Comment {
  const user = raw.user ?? raw.author;
  return {
    id: raw.id,
    author: {
      name: user?.name || user?.username || "Unknown",
      handle: user?.username || "",
      avatarUrl: user?.image || "",
    },
    body: raw.text || raw.body || "",
    likes: 0,
    createdAt: raw.createdAt || "",
    verified: !!user?.isVerified,
    isCreator: !!raw.isCreator,
  };
}
