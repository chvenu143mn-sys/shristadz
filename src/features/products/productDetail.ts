import { asCommerceDisclosure, detectAffiliate, parseStore, sanitizeProductUrl } from "@/lib/product-url";
import type { CommerceDisclosure, StoreInfo } from "@/lib/product-url";

export type ProductDetailProduct = {
  id: string;
  title: string;
  url: string;
  price: string;
  mrp: string;
  discountPercent: string;
  couponCode: string | null;
  couponLabel: string | null;
  clickCount: number;
  imageUrl: string | null;
  realImageUrl: string | null;
  description: string | null;
  isAffiliate: boolean;
  store: StoreInfo | null;
  storeName: string | null;
  goodFor: string | null;
  skipIf: string | null;
  urlCheckedAt: string | null;
  videoId: string;
};

function mapProductFromRpc(p: Record<string, unknown>) {
  const url = sanitizeProductUrl(String(p.url ?? ""));
  return {
    id: String(p.id),
    title: String(p.title ?? ""),
    url,
    price: numeric(p.price),
    mrp: numeric(p.mrp),
    discountPercent: numeric(p.discountPercent),
    couponCode: optionalString(p.couponCode),
    couponLabel: optionalString(p.couponLabel),
    clickCount: typeof p.clickCount === "number" ? p.clickCount : Number(p.clickCount ?? 0) || 0,
    imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : null,
    realImageUrl: typeof p.realImageUrl === "string" ? p.realImageUrl : null,
    description: typeof p.description === "string" ? p.description : null,
    isAffiliate: affiliateFor(url, Boolean(p.isAffiliate)),
    store: url ? parseStore(url) : null,
    storeName: typeof p.storeName === "string" && p.storeName ? p.storeName : null,
    goodFor: typeof p.goodFor === "string" && p.goodFor ? p.goodFor : null,
    skipIf: typeof p.skipIf === "string" && p.skipIf ? p.skipIf : null,
    urlCheckedAt: typeof p.urlCheckedAt === "string" && p.urlCheckedAt ? p.urlCheckedAt : null,
    videoId: String(p.videoId ?? ""),
  };
}

function affiliateFor(url: string, isAffiliate: boolean): boolean {
  return isAffiliate || (url ? detectAffiliate(url) : false);
}

function optionalString(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function numeric(v: unknown): string {
  return (typeof v === "number" || typeof v === "string") && String(v) !== "" ? String(v) : "";
}

function optionalNumber(v: unknown): number | null {
  return typeof v === "number" ? v : null;
}

export type ProductDetail = {
  product: ProductDetailProduct;
  video: {
    id: string;
    title: string;
    thumbnailUrl: string | null;
    duration: number | null;
    viewCount: number;
    likeCount: number;
    commentCount: number;
    category: string | null;
    disclosure: CommerceDisclosure | null;
  } | null;
  creator: {
    id: string;
    username: string;
    displayName: string | null;
    image: string | null;
    isVerified: boolean;
    followerCount: number;
  } | null;
  siblings: ProductDetailProduct[];
};

export function productDetailFromRpc(raw: Record<string, unknown> | null | undefined): ProductDetail | null {
  if (!raw || typeof raw !== "object" || !raw.product) return null;
  const p = raw.product as Record<string, unknown>;
  const video = raw.video as Record<string, unknown> | undefined;
  const creator = raw.creator as Record<string, unknown> | undefined;
  return {
    product: mapProductFromRpc(p as Record<string, unknown>),
    video: video
      ? {
          id: String(video.id),
          title: String(video.title ?? ""),
          thumbnailUrl: optionalString(video.thumbnailUrl),
          duration: optionalNumber(video.duration),
          viewCount: Number(video.viewCount ?? 0),
          likeCount: Number(video.likeCount ?? 0),
          commentCount: Number(video.commentCount ?? 0),
          category: optionalString(video.category),
          disclosure: asCommerceDisclosure(video.disclosure),
        }
      : null,
    creator: creator
      ? {
          id: String(creator.id),
          username: String(creator.username ?? ""),
          displayName: optionalString(creator.displayName),
          image: optionalString(creator.image),
          isVerified: Boolean(creator.isVerified),
          followerCount: Number(creator.followerCount ?? 0),
        }
      : null,
    siblings: Array.isArray(raw.siblings)
      ? raw.siblings.map((s) => mapProductFromRpc(s as Record<string, unknown>))
      : [],
  };
}
