import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  try {
    // Views come from ProductLink.viewCount (not timestamped).
    const { data: products } = await admin
      .from("ProductLink")
      .select("id, title, viewCount, videoId")
      .limit(100)
      .order("viewCount", { ascending: false });
    const rows = ((products as Array<{ id: string; title: string | null; viewCount: number | null }> | null) ?? []).map((p) => {
      const views = p.viewCount ?? 0;
      return { productId: p.id, title: p.title, views, clicks: 0, ctr: 0 };
    });
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("brand-dashboard", err);
    return NextResponse.json({ rows: [] });
  }
}
