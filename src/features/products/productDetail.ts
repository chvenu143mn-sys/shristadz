import { sanitizeProductUrl } from "@/lib/product-url";

export type ProductDetailProduct = {
  id: string;
  title: string;
  url: string;
  price: string;
  imageUrl: string | null;
  description: string | null;
  isAffiliate: boolean;
  videoId: string;
};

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
  } | null;
  creator: {
    id: string;
    username: string;
    displayName: string | null;
    image: string | null;
    isVerified: boolean;
    followerCount: number;
  } | null;
  siblings: {
    id: string;
    title: string;
    url: string;
    price: string;
    imageUrl: string | null;
    isAffiliate: boolean;
    videoId: string;
  }[];
};

export function productDetailFromRpc(raw: Record<string, unknown> | null | undefined): ProductDetail | null {
  if (!raw || typeof raw !== "object" || !raw.product) return null;
  const p = raw.product as Record<string, unknown>;
  return {
    product: {
      id: String(p.id),
      title: String(p.title ?? ""),
      url: sanitizeProductUrl(String(p.url ?? "")),
      price: String(p.price ?? ""),
      imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : null,
      description: typeof p.description === "string" ? p.description : null,
      isAffiliate: Boolean(p.isAffiliate),
      videoId: String(p.videoId ?? ""),
    },
    video: raw.video
      ? {
          id: String((raw.video as Record<string, unknown>).id),
          title: String((raw.video as Record<string, unknown>).title ?? ""),
          thumbnailUrl: typeof (raw.video as Record<string, unknown>).thumbnailUrl === "string" ? String((raw.video as Record<string, unknown>).thumbnailUrl) : null,
          duration: typeof (raw.video as Record<string, unknown>).duration === "number" ? (raw.video as Record<string, unknown>).duration as number : null,
          viewCount: Number((raw.video as Record<string, unknown>).viewCount ?? 0),
          likeCount: Number((raw.video as Record<string, unknown>).likeCount ?? 0),
          commentCount: Number((raw.video as Record<string, unknown>).commentCount ?? 0),
          category: typeof (raw.video as Record<string, unknown>).category === "string" ? String((raw.video as Record<string, unknown>).category) : null,
        }
      : null,
    creator: raw.creator
      ? {
          id: String((raw.creator as Record<string, unknown>).id),
          username: String((raw.creator as Record<string, unknown>).username ?? ""),
          displayName: typeof (raw.creator as Record<string, unknown>).displayName === "string" ? String((raw.creator as Record<string, unknown>).displayName) : null,
          image: typeof (raw.creator as Record<string, unknown>).image === "string" ? String((raw.creator as Record<string, unknown>).image) : null,
          isVerified: Boolean((raw.creator as Record<string, unknown>).isVerified),
          followerCount: Number((raw.creator as Record<string, unknown>).followerCount ?? 0),
        }
      : null,
    siblings: Array.isArray(raw.siblings)
      ? raw.siblings.map((s) => {
          const r = s as Record<string, unknown>;
          return {
            id: String(r.id),
            title: String(r.title ?? ""),
            url: sanitizeProductUrl(String(r.url ?? "")),
            price: String(r.price ?? ""),
            imageUrl: typeof r.imageUrl === "string" ? r.imageUrl : null,
            isAffiliate: Boolean(r.isAffiliate),
            videoId: String(r.videoId ?? ""),
          };
        })
      : [],
  };
}
