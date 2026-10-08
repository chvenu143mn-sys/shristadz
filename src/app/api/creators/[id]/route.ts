import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

// get_user_profile embeds viewer state (isFollowing, showLikedVideos owner bypass).
const CACHE = noStoreHeaders();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [limit, supabase, { id }] = await Promise.all([
    rateLimit({
      key: `creator:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
      limit: 120,
      windowMs: 60_000,
    }),
    createClient(),
    params,
  ]);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [{ data: creator, error: creatorError }, { data: feed, error: videosError }] =
    await Promise.all([
      supabase.rpc("get_user_profile", { p_user_id: id }),
      supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
    ]);
  if (creatorError) {
    console.error("Creator detail error:", creatorError);
    return NextResponse.json({ error: "Failed to load creator" }, { status: 500 });
  }
  if (!creator) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (videosError) {
    console.error("Creator videos error:", videosError);
    return NextResponse.json({ error: "Failed to load videos" }, { status: 500 });
  }

  return applyHeaders(
    NextResponse.json({
      creator,
      videos: (feed as { videos?: unknown[] } | null)?.videos ?? [],
      postCount:
        (creator as { videoCount?: unknown })?.videoCount == null
          ? ((feed as { videos?: unknown[] } | null)?.videos ?? []).length
          : Number((creator as { videoCount?: unknown }).videoCount) || 0,
    }),
    CACHE
  );
}
