import type { FeedVideo } from "./FeedDataSource";
import type { Brand, Category, Creator, Product, Comment, VideoPost } from "@/types";
import { detectAffiliate } from "@/lib/product-url";

export function transformApiVideo(apiVideo: any): FeedVideo {
  const creator = apiVideo.creator;
  const products = (apiVideo.products ?? []).map((p: any) => ({
    id: p.id,
    title: p.title,
    url: p.url,
    price: p.price || "0",
    mrp: p.mrp || "",
    discountPercent: p.discountPercent || "",
    couponCode: p.couponCode || null,
    clickCount: Number(p.clickCount ?? 0) || 0,
    imageUrl: p.imageUrl || "",
    realImageUrl: p.realImageUrl || "",
    isAffiliate: !!p.isAffiliate,
    storeName: p.storeName || null,
    goodFor: p.goodFor || null,
    skipIf: p.skipIf || null,
    urlCheckedAt: p.urlCheckedAt || null,
  }));

  const disclosure = apiVideo.disclosure;
  const validDisclosure =
    disclosure === "SELF_PURCHASED" || disclosure === "AFFILIATE" || disclosure === "PAID_PARTNERSHIP"
      ? disclosure
      : null;

  return {
    id: apiVideo.id,
    title: apiVideo.title || "",
    description: apiVideo.description || apiVideo.title || "",
    videoUrl: apiVideo.videoUrl || "",
    thumbnailUrl: apiVideo.thumbnailUrl || "",
    captionTrackUrl: apiVideo.captionUrl || null,
    duration: apiVideo.duration || null,
    likeCount: apiVideo.likeCount || 0,
    commentCount: apiVideo.commentCount || 0,
    saveCount: apiVideo.saveCount || 0,
    viewCount: apiVideo.viewCount || 0,
    isLiked: !!apiVideo.isLiked,
    isSaved: !!apiVideo.isSaved,
    createdAt: apiVideo.createdAt || "",
    disclosure: validDisclosure,
    creator: {
      id: creator?.id || "",
      username: creator?.username || "",
      name: creator?.name || "",
      image: creator?.image || null,
      isVerified: !!creator?.isVerified,
      followerCount: creator?.followerCount || 0,
      isFollowing: !!creator?.isFollowing,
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
    isPrivateAccount: !!raw.isPrivateAccount,
    postCount: raw?.videoCount == null ? undefined : Number(raw.videoCount) || 0,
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
    isPrivateAccount: !!raw.isPrivateAccount,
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
    postCount: raw?.videoCount == null ? undefined : Number(raw.videoCount) || 0,
  };
}

export function apiProduct(raw: any, creatorRaw?: any): Product {
  const creator = creatorRaw?.creatorProfile;
  const url = raw.url || "";
  return {
    id: raw.id,
    title: raw.title,
    brand: creator?.displayName || creatorRaw?.name || creatorRaw?.username || "",
    brandId: creatorRaw?.id || "",
    price: parseFloat(String(raw.price ?? 0).replace(/[^0-9.]/g, "")) || 0,
    currency: "INR",
    rating: 0,
    reviewCount: 0,
    imageUrl: raw.imageUrl || "",
    sourceUrl: url,
    tags: [],
    isAffiliate: !!raw.isAffiliate || detectAffiliate(url),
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
      currency: "INR",
      rating: 0,
      reviewCount: 0,
      imageUrl: "",
      sourceUrl: "",
      tags: [],
      isAffiliate: false,
    },
    caption: raw.description || raw.title || "",
    videoUrl: raw.videoUrl || "",
    embedUrl: raw.embedUrl || "",
    posterUrl: raw.thumbnailUrl || "",
    captionTrackUrl: raw.captionUrl || null,
    likes: raw.likeCount || 0,
    comments: raw.commentCount || 0,
    shares: raw.shareCount || 0,
    saves: raw.saveCount || 0,
    liked: !!raw.isLiked,
    saved: !!raw.isSaved,
    disclosure:
      raw.disclosure === "SELF_PURCHASED" ||
      raw.disclosure === "AFFILIATE" ||
      raw.disclosure === "PAID_PARTNERSHIP"
        ? raw.disclosure
        : null,
    music: "Original audio",
    category: raw.category?.slug || "General",
    createdAt: raw.createdAt || "",
    contentType: raw.contentType || "REVIEW",
    skinTypes: Array.isArray(raw.skinTypes) ? raw.skinTypes : [],
    concerns: Array.isArray(raw.concerns) ? raw.concerns : [],
    priceBand: raw.priceBand ?? null,
  };
}

export function apiCategory(raw: any): Category {
  return { id: raw.slug, label: raw.name, imageUrl: raw.imageUrl ?? null };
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
    authorId: user?.id,
    body: raw.text || raw.body || "",
    likes: 0,
    createdAt: raw.createdAt || "",
    verified: !!user?.isVerified,
    isCreator: !!raw.isCreator,
  };
}
