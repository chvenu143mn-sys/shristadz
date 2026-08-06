import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { VIDEO_SELECT } from "@/lib/feed-select";
import { signedStreamUrl } from "@/lib/bunny";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: video, error } = await supabase
    .from("Video")
    .select(VIDEO_SELECT)
    .eq("id", id)
    .eq("status", "PUBLISHED")
    .maybeSingle();
  if (error) {
    console.error("Video detail error:", error);
    return NextResponse.json({ error: "Failed to load video" }, { status: 500 });
  }
  if (!video) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    video: {
      ...video,
      videoUrl: video.videoUrl ? signedStreamUrl(video.videoUrl, 10 * 60) : video.videoUrl,
      thumbnailUrl: video.thumbnailUrl
        ? signedStreamUrl(video.thumbnailUrl, 24 * 60 * 60)
        : video.thumbnailUrl,
    },
  });
}