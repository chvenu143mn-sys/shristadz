import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedStreamUrl } from "@/lib/bunny";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data, error } = await supabase.rpc("get_video_detail", {
    p_video_id: id,
  });
  if (error) {
    console.error("Video detail error:", error);
    return NextResponse.json({ error: "Failed to load video" }, { status: 500 });
  }
  const video = data as Record<string, unknown> | null;
  if (!video) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    video: {
      ...video,
      videoUrl: video.videoUrl ? signedStreamUrl(video.videoUrl as string, 10 * 60) : video.videoUrl,
      thumbnailUrl: video.thumbnailUrl
        ? signedStreamUrl(video.thumbnailUrl as string, 24 * 60 * 60)
        : video.thumbnailUrl,
    },
  });
}
