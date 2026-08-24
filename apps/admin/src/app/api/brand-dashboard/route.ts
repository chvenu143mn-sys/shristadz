import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    // views from ProductLink.viewCount not timestamped; use Video viewCount as proxy per product via ProductLink->Video
    // clicks from referral_events eventType=affiliate_click if present, otherwise empty
    const [{ data: products }, { data: clicks }] = await Promise.all([
      admin.from("ProductLink").select("id, title, viewCount, videoId").limit(100).order("viewCount", { ascending: false }),
      admin.from("referral_events").select("productId").eq("eventType", "affiliate_click").gte("createdAt", since).limit(5000),
    ]);
    const clickMap = new Map<string, number>();
    for (const c of (clicks as Array<{ productId: string | null }> | null) ?? []) {
      const pid = c.productId;
      if (!pid) continue;
      clickMap.set(pid, (clickMap.get(pid) ?? 0) + 1);
    }
    const rows = ((products as Array<{ id: string; title: string | null; viewCount: number | null }> | null) ?? []).map((p) => {
      const views = p.viewCount ?? 0;
      const ck = clickMap.get(p.id) ?? 0;
      const ctr = views ? Math.round((ck / views) * 1000) / 10 : 0;
      return { productId: p.id, title: p.title, views, clicks: ck, ctr };
    });
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("brand-dashboard", err);
    return NextResponse.json({ rows: [] });
  }
}
