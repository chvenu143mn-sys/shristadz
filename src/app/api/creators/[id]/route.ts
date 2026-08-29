import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

// get_user_profile embeds viewer state (isFollowing, showLikedVideos owner bypass)
// and this route appends the owner's private earnings for isSelf — never CDN-cache.
const CACHE = noStoreHeaders();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = await rateLimit({
    key: `creator:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const { id } = await params;
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [{ data: creator, error: creatorError }, { data: feed, error: videosError }, auth] =
    await Promise.all([
      supabase.rpc("get_user_profile", { p_user_id: id }),
      supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
      supabase.auth.getUser(),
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

  const isSelf = auth.data.user?.id === id;
  let earnings: unknown = null;
  if (isSelf) {
    const { data: earningsData } = await supabase.rpc("get_creator_earnings_summary", {
      p_creator_id: id,
    });
    earnings = earningsData ?? null;
  }

  return applyHeaders(
    NextResponse.json({
      creator,
      videos: (feed as { videos?: unknown[] } | null)?.videos ?? [],
      earnings,
    }),
    CACHE
  );
}
