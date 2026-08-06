import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VIDEO_SELECT } from "@/lib/feed-select";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data, error } = await supabase
    .from("Like")
    .select(`createdAt, video:Video!Like_videoId_fkey(${VIDEO_SELECT})`)
    .eq("userId", id)
    .order("createdAt", { ascending: false })
    .limit(50);
  if (error) {
    console.error("Liked videos error:", error);
    return NextResponse.json({ error: "Failed to load liked videos" }, { status: 500 });
  }

  return NextResponse.json({ videos: (data ?? []).map((l: any) => l.video) });
}