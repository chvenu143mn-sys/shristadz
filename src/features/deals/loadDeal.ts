import "server-only";
import { createClient } from "@/lib/supabase/server";
import { type DealCard } from "@/lib/deals";

export type DealProduct = {
  id: string;
  title: string;
  url: string;
  imageUrl: string | null;
  price: number | null;
};

export type DealDetail = DealCard & {
  videoId: string | null;
  products: DealProduct[];
};

/**
 * Server-side loader for the deal details page. Mirrors the fail-closed
 * verification in GET /api/deals/[id]: business verification is derived only
 * from BrandProfile.isBrandVerified, and a missing deal is signalled with null
 * so the page can 404. A BrandProfile query failure never grants verification.
 */
export async function loadDeal(id: string): Promise<DealDetail | null> {
  if (!id || id.length > 64) return null;

  const supabase = await createClient();
  const { data: deal, error } = await supabase
    .from("Deal")
    .select(`
      id, "brandId", "videoId", title, description, url, "imageUrl",
      "mrp", "salePrice", "discountPercent", "couponCode",
      "startsAt", "endsAt", "viewCount", "tapCount", "createdAt",
      brand:User!Deal_brandId_fkey(id, name, username, image, "isVerified"),
      products:ProductLink(id, title, url, "imageUrl", price)
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!deal) return null;

  const row = deal as Record<string, unknown> & {
    brand?: Array<Record<string, unknown>> | Record<string, unknown>;
    products?: Array<Record<string, unknown>>;
  };
  const brand = Array.isArray(row.brand) ? row.brand[0] : row.brand;

  let brandVerified = false;
  try {
    const { data: bpData, error: bpError } = await supabase
      .from("BrandProfile")
      .select("isBrandVerified")
      .eq("userId", row.brandId as string)
      .maybeSingle();
    if (bpError) {
      console.error("[deals] detail brand profile query failed:", bpError.message);
    }
    brandVerified = bpData?.isBrandVerified === true;
  } catch (e) {
    console.error("[deals] detail brand profile query threw:", e);
  }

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
    videoId: (row.videoId as string | null) ?? null,
    brand: {
      id: String(brand?.id ?? row.brandId ?? ""),
      name: (brand?.name as string) ?? "Brand",
      username: (brand?.username as string) ?? "",
      image: (brand?.image as string | null) ?? null,
      verified: brandVerified,
    },
    products: (row.products ?? []).map((p) => ({
      id: String(p.id ?? ""),
      title: String(p.title ?? ""),
      url: String(p.url ?? ""),
      imageUrl: (p.imageUrl as string | null) ?? null,
      price: numOrNull(p.price),
    })),
  };
}
