import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

type Row = {
  productId: string;
  title: string | null;
  impressions: number;
  storeClicks: number;
  couponCopies: number;
  productCtr: number;
};

export async function GET(request: Request) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  try {
    const { data: products } = await admin
      .from("ProductLink")
      .select("id, title")
      .limit(200)
      .order("title", { ascending: true });

    const list = ((products as Array<{ id: string; title: string | null }> | null) ?? []);
    const byProduct = new Map<string, { impressions: number; storeClicks: number; couponCopies: number }>();
    for (const p of list) byProduct.set(p.id, { impressions: 0, storeClicks: 0, couponCopies: 0 });

    if (list.length > 0) {
      // Same ledger everywhere: Product impressions / Store clicks / Coupon copies
      // come from interaction_events, never from the legacy counters (the old
      // viewCount/clickCount columns had no writer and showed hardcoded zeros).
      // PERF-011: aggregated in SQL (admin_brand_event_counts) instead of
      // streaming up to 20,000 event rows through this function.
      const { data: counts, error: countsError } = await admin.rpc("admin_brand_event_counts", {
        p_product_ids: list.map((p) => p.id),
      });

      if (!countsError) {
        const tally = (counts ?? []) as Array<{
          product_link_id: string;
          event_type: string;
          event_count: number;
        }>;
        for (const c of tally) {
          const agg = byProduct.get(c.product_link_id);
          if (!agg) continue;
          const n = Number(c.event_count ?? 0);
          if (c.event_type === "product_impression") agg.impressions = n;
          else if (c.event_type === "store_click") agg.storeClicks = n;
          else if (c.event_type === "coupon_copy") agg.couponCopies = n;
        }
      }
    }

    const rows: Row[] = list.map((p) => {
      const agg = byProduct.get(p.id) ?? { impressions: 0, storeClicks: 0, couponCopies: 0 };
      return {
        productId: p.id,
        title: p.title,
        impressions: agg.impressions,
        storeClicks: agg.storeClicks,
        couponCopies: agg.couponCopies,
        productCtr: agg.impressions > 0 ? Math.round((agg.storeClicks / agg.impressions) * 1000) / 10 : 0,
      };
    });
    rows.sort((a, b) => b.storeClicks - a.storeClicks || b.impressions - a.impressions);

    return NextResponse.json({ rows });
  } catch (err) {
    console.error("brand-dashboard", err);
    return NextResponse.json({ rows: [] });
  }
}
