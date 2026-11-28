import type { FeedVideo } from "./FeedDataSource";
import type { Brand, Category, Creator, Product, VideoPost } from "@/types";
import { detectAffiliate } from "@/lib/product-url.shared";

export type RawCreatorProfile = {
  displayName?: string | null;
  tagline?: string | null;
};

export type RawCreator = {
  id: string;
  username: string;
  name?: string | null;
  image?: string | null;
  isVerified?: boolean | null;
  isFollowing?: boolean | null;
  followerCount?: number | null;
  followingCount?: number | null;
  videoCount?: number | string | null;
  isPrivateAccount?: boolean | null;
  creatorProfile?: RawCreatorProfile | null;
};

export type RawBrandProfile = {
  brandName?: string | null;
  logo?: string | null;
  description?: string | null;
  website?: string | null;
  isBrandVerified?: boolean | null;
};

export type RawBrand = {
  id: string;
  username: string;
  name?: string | null;
  image?: string | null;
  isVerified?: boolean | null;
  followerCount?: number | null;
  videoCount?: number | string | null;
  brandProfile?: RawBrandProfile | null;
};

export type RawProduct = {
  id: string;
  title: string;
  url: string;
  price: string | null;
  mrp?: string | null;
  discountPercent?: string | null;
  couponCode?: string | null;
  couponLabel?: string | null;
  description?: string | null;
  clickCount?: number | string | null;
  imageUrl: string | null;
  realImageUrl?: string | null;
  isAffiliate?: boolean | null;
  storeName?: string | null;
  goodFor?: string | null;
  skipIf?: string | null;
  variant?: string | null;
  quantity?: string | null;
  urlCheckedAt?: string | null;
};

export type RawVideo = {
  id: string;
  title?: string | null;
  description?: string | null;
  videoUrl?: string | null;
  embedUrl?: string | null;
  thumbnailUrl?: string | null;
  fastStartUrl?: string | null;
  fastStartFallbackUrl?: string | null;
  captionUrl?: string | null;
  duration?: number | null;
  contentType?: string | null;
  disclosure?: string | null;
  likeCount?: number | null;
  commentCount?: number | null;
  shareCount?: number | null;
  saveCount?: number | null;
  viewCount?: number | null;
  isLiked?: boolean | null;
  isSaved?: boolean | null;
  createdAt?: string | null;
  skinTypes?: unknown;
  concerns?: unknown;
  priceBand?: string | null;
  category?: { slug?: string | null } | null;
  creator?: RawCreator | null;
  products?: RawProduct[] | null;
};

export type RawCategory = {
  slug: string;
  name: string;
  imageUrl?: string | null;
};

export function transformApiVideo(apiVideo: RawVideo): FeedVideo {
  const creator = apiVideo.creator;
  const products = (apiVideo.products ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    url: p.url,
    price: p.price || "0",
    mrp: p.mrp || "",
    discountPercent: p.discountPercent || "",
    couponCode: p.couponCode || null,
    couponLabel: p.couponLabel || null,
    description: p.description || null,
    variant: p.variant || null,
    quantity: p.quantity || null,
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
    fastStartUrl: apiVideo.fastStartUrl || null,
    fastStartFallbackUrl: apiVideo.fastStartFallbackUrl || null,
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
export function apiCreator(raw: RawCreator): Creator {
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

export function apiCreatorCard(raw: RawCreator): Creator {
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

export function apiBrandCard(raw: RawBrand): Brand {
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
    verified: !!profile?.isBrandVerified,
    postCount: raw?.videoCount == null ? undefined : Number(raw.videoCount) || 0,
  };
}

export function apiProduct(raw: RawProduct, creatorRaw?: RawCreator | null): Product {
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

export function apiVideo(raw: RawVideo): VideoPost {
  const creator = raw.creator;
  const product = raw.products?.[0];

  return {
    id: raw.id,
    creator: apiCreator(creator ?? ({} as RawCreator)),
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

export function apiCategory(raw: RawCategory): Category {
  return { id: raw.slug, label: raw.name, imageUrl: raw.imageUrl ?? null };
}
