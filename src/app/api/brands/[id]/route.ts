import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: brand, error: brandError } = await supabase.rpc("get_user_profile", {
    p_user_id: id,
  });
  if (brandError) {
    console.error("Brand detail error:", brandError);
    return NextResponse.json({ error: "Failed to load brand" }, { status: 500 });
  }
  if (!brand) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: feed, error: videosError } = await supabase.rpc("get_feed_videos", {
    p_limit: 50,
    p_creator_id: id,
  });
  if (videosError) {
    console.error("Brand videos error:", videosError);
    return NextResponse.json({ error: "Failed to load videos" }, { status: 500 });
  }

  const videos = (feed as { videos?: unknown[] } | null)?.videos ?? [];
  const seen = new Set<string>();
  const products = videos
    .flatMap((v: any) => v.products ?? [])
    .filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

  return NextResponse.json({ brand, videos, products });
}
