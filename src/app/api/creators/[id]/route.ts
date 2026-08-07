import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: creator, error: creatorError } = await supabase.rpc("get_user_profile", {
    p_user_id: id,
  });
  if (creatorError) {
    console.error("Creator detail error:", creatorError);
    return NextResponse.json({ error: "Failed to load creator" }, { status: 500 });
  }
  if (!creator) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: feed, error: videosError } = await supabase.rpc("get_feed_videos", {
    p_limit: 50,
    p_creator_id: id,
  });
  if (videosError) {
    console.error("Creator videos error:", videosError);
    return NextResponse.json({ error: "Failed to load videos" }, { status: 500 });
  }

  return NextResponse.json({
    creator,
    videos: (feed as { videos?: unknown[] } | null)?.videos ?? [],
  });
}
