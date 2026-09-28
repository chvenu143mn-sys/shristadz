import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

type Row = {
  productId: string;
  title: string | null;
  impressions: number;
  storeClicks: number;
  couponCopies: number;
  productCtr: number;
};

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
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
      const { data: events } = await admin
        .from("interaction_events")
        .select("product_link_id, event_type")
        .in("product_link_id", list.map((p) => p.id))
        .in("event_type", ["product_impression", "store_click", "coupon_copy"])
        .limit(20000);

      for (const ev of (events as Array<{ product_link_id: string | null; event_type: string }> | null) ?? []) {
        const agg = ev.product_link_id ? byProduct.get(ev.product_link_id) : undefined;
        if (!agg) continue;
        if (ev.event_type === "product_impression") agg.impressions += 1;
        else if (ev.event_type === "store_click") agg.storeClicks += 1;
        else if (ev.event_type === "coupon_copy") agg.couponCopies += 1;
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
