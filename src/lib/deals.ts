import { isAllowedProductUrl, sanitizeProductUrl } from "@/lib/product-url";

export type DealStatus = "DRAFT" | "PENDING_REVIEW" | "ACTIVE" | "EXPIRED" | "ARCHIVED";

export type NormalizedDealInput = {
  title: string;
  description: string | null;
  url: string;
  imageUrl: string | null;
  mrp: number | null;
  salePrice: number | null;
  couponCode: string | null;
  startsAt: string | null;
  endsAt: string | null;
  categoryId: string | null;
  videoId: string | null;
};

export const DEAL_TRANSITIONS: Record<DealStatus, readonly DealStatus[]> = {
  DRAFT: ["PENDING_REVIEW", "ARCHIVED"],
  PENDING_REVIEW: ["ACTIVE", "DRAFT", "ARCHIVED"],
  ACTIVE: ["EXPIRED", "ARCHIVED"],
  EXPIRED: ["ACTIVE", "ARCHIVED"],
  ARCHIVED: [],
};

const STATUSES = new Set<string>(Object.keys(DEAL_TRANSITIONS));
const COUPON_RE = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_ENDS_MS = 365 * 24 * 60 * 60 * 1000;

export function isDealStatus(value: unknown): value is DealStatus {
  return typeof value === "string" && STATUSES.has(value);
}

export type DealCard = {
  id: string;
  title: string;
  description: string | null;
  url: string;
  imageUrl: string | null;
  mrp: number | null;
  salePrice: number | null;
  discountPercent: number | null;
  couponCode: string | null;
  endsAt: string | null;
  viewCount: number;
  tapCount: number;
  createdAt: string;
  brand: { id: string; name: string; username: string; image: string | null; verified: boolean };
};

export function mapDealCard(row: Record<string, unknown>): DealCard {
  const numOrNull = (v: unknown): number | null => (typeof v === "number" ? v : null);
  return {
    id: String(row.id ?? ""),
    title: String(row.title ?? ""),
    description: (row.description as string | null) ?? null,
    url: String(row.url ?? ""),
    imageUrl: (row.imageUrl as string | null) ?? null,
    mrp: numOrNull(row.mrp),
    salePrice: numOrNull(row.salePrice),
    discountPercent: numOrNull(row.discountPercent),
    couponCode: (row.couponCode as string | null) ?? null,
    endsAt: (row.endsAt as string | null) ?? null,
    viewCount: typeof row.viewCount === "number" ? row.viewCount : 0,
    tapCount: typeof row.tapCount === "number" ? row.tapCount : 0,
    createdAt: String(row.createdAt ?? ""),
    brand: {
      id: String(row.brandId ?? ""),
      name: typeof row.brand_name === "string" && row.brand_name ? row.brand_name : "Brand",
      username: typeof row.brand_username === "string" ? row.brand_username : "",
      image: (row.brand_image as string | null) ?? null,
      verified: Boolean(row.brand_verified),
    },
  };
}

export function dealStatusTransitionOk(from: DealStatus, to: DealStatus): boolean {
  return DEAL_TRANSITIONS[from].includes(to);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function isoDate(value: unknown): string | null {
  const s = str(value);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function validateDealInput(
  raw: unknown
): { ok: true; value: NormalizedDealInput } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "Invalid payload" };
  }
  const input = raw as Record<string, unknown>;

  const title = str(input.title);
  if (!title || title.length < 3 || title.length > 80) {
    return { ok: false, error: "Title must be 3-80 characters" };
  }

  const rawUrl = str(input.url);
  if (!rawUrl) return { ok: false, error: "Deal url is required" };
  const url = sanitizeProductUrl(rawUrl);
  if (!url || !isAllowedProductUrl(url)) {
    return { ok: false, error: "Deal url must be an approved store link" };
  }

  const description = str(input.description);
  if (description && description.length > 500) {
    return { ok: false, error: "Description must be 500 characters or fewer" };
  }

  const imageUrlRaw = str(input.imageUrl);
  if (imageUrlRaw) {
    try {
      const parsed = new URL(imageUrlRaw);
      if (parsed.protocol !== "https:") throw new Error("scheme");
    } catch {
      return { ok: false, error: "Image url must be https" };
    }
  }

  const mrp = num(input.mrp);
  const salePrice = num(input.salePrice);
  if (Number.isNaN(mrp) || Number.isNaN(salePrice)) {
    return { ok: false, error: "Prices must be numbers" };
  }
  if (mrp !== null && mrp < 0) return { ok: false, error: "Price cannot be negative" };
  if (salePrice !== null && salePrice < 0) return { ok: false, error: "Price cannot be negative" };
  if (mrp !== null && salePrice !== null && salePrice >= mrp) {
    return { ok: false, error: "Sale price must be below MRP" };
  }

  const coupon = str(input.couponCode);
  if (coupon && !COUPON_RE.test(coupon)) {
    return { ok: false, error: "Coupon code may only contain letters, numbers, - and _" };
  }

  const startsAt = isoDate(input.startsAt);
  const endsAt = isoDate(input.endsAt);
  if (input.startsAt && startsAt === null) return { ok: false, error: "Invalid start date" };
  if (input.endsAt && endsAt === null) return { ok: false, error: "Invalid end date" };
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    return { ok: false, error: "End date must be after start date" };
  }
  if (endsAt && Date.parse(endsAt) - Date.now() > MAX_ENDS_MS) {
    return { ok: false, error: "Deal cannot run for more than a year" };
  }

  const categoryId = str(input.categoryId);
  const videoId = str(input.videoId);

  return {
    ok: true,
    value: {
      title,
      description,
      url,
      imageUrl: imageUrlRaw,
      mrp,
      salePrice,
      couponCode: coupon,
      startsAt,
      endsAt,
      categoryId,
      videoId,
    },
  };
}
