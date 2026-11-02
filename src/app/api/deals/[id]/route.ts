import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEALS, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [rl, supabase, { id }] = await Promise.all([
    rateLimit({ key: `deals:detail:ip:${ipKey(request)}`, ...DEALS }),
    createClient(),
    params,
  ]);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEALS.windowMs);

  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid deal id" }, { status: 400 });
  }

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

  if (error) {
    console.error("[deals] detail failed:", error.message);
    return NextResponse.json({ error: "Failed to load deal" }, { status: 500 });
  }
  if (!deal) return NextResponse.json({ error: "Deal not found" }, { status: 404 });

  // service_role-only since SEC-006; the DEALS per-IP limit above is the throttle.
  void createAdminClient()
    .rpc("record_deal_event", { p_deal_id: id, p_kind: "view" })
    .then(({ error }: { error: { message: string } | null }) => {
      if (error) console.error("[deals] view count failed:", error.message);
    });

  const row = deal as Record<string, unknown> & {
    brand?: Array<Record<string, unknown>> | Record<string, unknown>;
    products?: Array<Record<string, unknown>>;
  };
  const brand = Array.isArray(row.brand) ? row.brand[0] : row.brand;

  // Business verification must be derived exclusively from BrandProfile.isBrandVerified.
  // Fail-closed: a missing profile or failed query never grants a verified badge.
  let brandVerified = false;
  try {
    const { data: bpData, error: bpError } = await supabase
      .from("BrandProfile")
      .select("isBrandVerified")
      .eq("userId", deal.brandId as string)
      .maybeSingle();
    if (bpError) {
      console.error("[deals] brand profile query failed:", bpError.message);
    }
    brandVerified = bpData?.isBrandVerified === true;
  } catch (e) {
    console.error("[deals] brand profile query threw:", e);
  }

  return NextResponse.json(
    {
      deal: {
        id: row.id,
        title: row.title,
        description: row.description ?? null,
        url: row.url,
        imageUrl: row.imageUrl ?? null,
        mrp: row.mrp ?? null,
        salePrice: row.salePrice ?? null,
        discountPercent: row.discountPercent ?? null,
        couponCode: row.couponCode ?? null,
        endsAt: row.endsAt ?? null,
        viewCount: row.viewCount ?? 0,
        tapCount: row.tapCount ?? 0,
        createdAt: row.createdAt,
        videoId: row.videoId ?? null,
        brand: {
          id: brand?.id ?? row.brandId,
          name: (brand?.name as string) ?? "Brand",
          username: (brand?.username as string) ?? "",
          image: (brand?.image as string | null) ?? null,
          verified: brandVerified,
        },
        products: (row.products ?? []).map((p) => ({
          id: p.id,
          title: p.title,
          url: p.url,
          imageUrl: p.imageUrl ?? null,
          price: p.price ?? null,
        })),
      },
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
