import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_trending_data", { p_limit: 30 });
  if (error) {
    console.error("Trending error:", error);
    return NextResponse.json({ error: "Failed to load trending" }, { status: 500 });
  }

  const videos: any[] = data?.videos ?? [];
  const seen = new Set<string>();
  const products = videos
    .flatMap((v) => v.products ?? [])
    .filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

  return NextResponse.json({
    videos,
    products,
    topCreators: data?.topCreators ?? [],
    topBrands: data?.topBrands ?? [],
  });
}
