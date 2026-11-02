import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

// get_user_profile embeds viewer state (isFollowing)  -  not a shared-cache payload.
const CACHE = noStoreHeaders();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [limit, supabase, { id }] = await Promise.all([
    rateLimit({
      key: `brand:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
      limit: 120,
      windowMs: 60_000,
    }),
    createClient(),
    params,
  ]);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [brandResult, feedResult] = await Promise.all([
    supabase.rpc("get_user_profile", { p_user_id: id }),
    supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
  ]);

  const { data: brand, error: brandError } = brandResult;
  if (brandError) {
    console.error("Brand detail error:", brandError);
    return NextResponse.json({ error: "Failed to load brand" }, { status: 500 });
  }
  if (!brand) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: feed, error: videosError } = feedResult;
  if (videosError) {
    console.error("Brand videos error:", videosError);
    return NextResponse.json({ error: "Failed to load videos" }, { status: 500 });
  }

  const videos = (feed as { videos?: unknown[] } | null)?.videos ?? [];
  const seen = new Set<string>();
  const products = videos
    .flatMap((v: any) => v.products ?? [])
    .filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

  return applyHeaders(
    NextResponse.json({
      brand,
      videos,
      products,
      postCount: (brand as { videoCount?: unknown })?.videoCount == null ? videos.length : Number((brand as { videoCount?: unknown }).videoCount) || 0,
    }),
    CACHE
  );
}
