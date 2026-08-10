import type { Brand, Category, Comment, Creator, Product, VideoPost } from "@/types";
import { formatFollowers } from "@/utils/format";

type MaybeArray<T> = T | T[] | null | undefined;

function one<T>(v: MaybeArray<T>): T | undefined {
  return Array.isArray(v) ? v[0] : (v ?? undefined);
}

function dicebear(seed: string) {
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`;
}

function parsePrice(raw: string | null | undefined): number {
  if (!raw) return 0;
  const n = parseFloat(raw.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function parseSocialLinks(raw: string | null | undefined): { label: string; url: string }[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Object.entries(parsed).map(([label, url]) => ({ label, url: String(url) }));
  } catch {
    return [];
  }
}

export function apiCreator(raw: any): Creator {
  const profile = one(raw?.creatorProfile);
  return {
    id: raw.id,
    username: raw.username,
    displayName: profile?.displayName || raw.displayName || raw.name || raw.username,
    avatarUrl: raw.image || dicebear(raw.username),
    verified: !!raw.isVerified,
    followers: formatFollowers(raw.followerCount ?? 0),
    following: formatFollowers(raw.followingCount ?? 0),
    bio: profile?.tagline || raw.bio || "",
    socialLinks: parseSocialLinks(profile?.socialLinks),
  };
}

export function apiCreatorCard(raw: any): Creator {
  const profile = one(raw?.creatorProfile);
  return {
    id: raw.id,
    username: raw.username,
    displayName: profile?.displayName || raw.name || raw.username,
    avatarUrl: raw.image || dicebear(raw.username),
    verified: !!raw.isVerified,
    followers: formatFollowers(raw.followerCount ?? 0),
    following: "0",
    bio: profile?.tagline || "",
    socialLinks: [],
  };
}

export function apiBrandCard(raw: any): Brand {
  const profile = one(raw?.brandProfile);
  const name = profile?.brandName || raw.name || raw.username;
  return {
    id: raw.id,
    name,
    logoUrl: profile?.logo || raw.image || dicebear(raw.username),
    bannerUrl: "",
    description: profile?.description || "",
    website: profile?.website || "",
    categories: profile?.categoryId ? [profile.categoryId] : [],
    followers: formatFollowers(raw.followerCount ?? 0),
    verified: !!raw.isVerified,
  };
}

export function apiProduct(raw: any, creatorRaw: any): Product {
  const creator = one(creatorRaw);
  const profile = one(creator?.creatorProfile);
  return {
    id: raw.id,
    title: raw.title,
    brand: profile?.displayName || creator?.name || creator?.username || "",
    brandId: creator?.id || "",
    price: parsePrice(raw.price),
    currency: "USD",
    rating: 0,
    reviewCount: 0,
    imageUrl: raw.imageUrl || "",
    sourceUrl: raw.url || "",
    tags: [],
  };
}

export function apiVideo(raw: any): VideoPost {
  const creator = one(raw.creator);
  const category = one(raw.category);
  const product = one(raw.products);
  return {
    id: raw.id,
    creator: apiCreator(creator ?? { id: "", username: "", name: "", image: null, isVerified: false, followerCount: 0 }),
    product: product ? apiProduct(product, creator) : {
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
    caption: raw.description || raw.title || "",
    videoUrl: raw.videoUrl || "",
    embedUrl: raw.embedUrl || "",
    posterUrl: raw.thumbnailUrl && !raw.thumbnailUrl.includes(".m3u8") ? raw.thumbnailUrl : "",
    likes: raw.likeCount ?? 0,
    comments: raw.commentCount ?? 0,
    shares: raw.shareCount ?? 0,
    saves: raw.saveCount ?? 0,
    liked: raw.isLiked ?? false,
    saved: raw.isSaved ?? false,
    music: "Original audio",
    category: category?.slug || raw.contentType || "General",
    createdAt: raw.createdAt || "",
  };
}

export function apiCategory(raw: any): Category {
  return { id: raw.slug, label: raw.name };
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

export function apiComment(raw: any): Comment {
  const user = one(raw.user) ?? one(raw.author);
  return {
    id: raw.id,
    author: {
      name: user?.name || user?.username || "Unknown",
      handle: user?.username || "",
      avatarUrl: user?.image || (user?.username ? dicebear(user.username) : ""),
    },
    body: raw.text || raw.body || "",
    likes: 0,
    createdAt: raw.createdAt ? timeAgo(raw.createdAt) : "",
    verified: !!user?.isVerified,
    isCreator: !!raw.isCreator,
  };
}
