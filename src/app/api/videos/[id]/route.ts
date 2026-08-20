import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedStreamUrl } from "@/lib/bunny";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

const CACHE = sharedCacheHeaders({ ttlSeconds: 60, swrSeconds: 300, varyCookie: true });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = await rateLimit({
    key: `video:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const { id } = await params;
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await supabase.rpc("get_video_detail", {
    p_video_id: id,
  });
  if (error) {
    console.error("Video detail error:", error);
    return NextResponse.json({ error: "Failed to load video" }, { status: 500 });
  }
  const video = data as Record<string, unknown> | null;
  if (!video) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (video.status !== "PUBLISHED") return NextResponse.json({ error: "Not found" }, { status: 404 });

  return applyHeaders(
    NextResponse.json({
      video: {
        ...video,
        videoUrl: video.videoUrl ? signedStreamUrl(video.videoUrl as string, 2 * 60 * 60) : video.videoUrl,
        thumbnailUrl: video.thumbnailUrl
          ? signedStreamUrl(video.thumbnailUrl as string, 24 * 60 * 60)
          : video.thumbnailUrl,
      },
    }),
    CACHE
  );
}
