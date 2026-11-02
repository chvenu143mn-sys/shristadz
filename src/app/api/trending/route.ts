import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson } from "@/lib/redis";
import type { RawProduct, RawVideo } from "@/features/feed/mappers";

const CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 300 });

export async function GET(request: NextRequest) {
  const limit = await rateLimit({
    key: `trending:ip:${ipKey(request)}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const payload = await cachedJson("trending:v1:limit=30", 120, async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_trending_data", { p_limit: 30 });
    if (error) throw error;
    const trending = data as { videos?: unknown; topCreators?: unknown; topBrands?: unknown } | null;
    const videos: RawVideo[] = Array.isArray(trending?.videos) ? trending.videos as RawVideo[] : [];
    const seen = new Set<string>();
    const products = videos
      .flatMap((v) => v.products ?? [])
      .filter((p: RawProduct) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
    return {
      videos,
      products,
      topCreators: Array.isArray(trending?.topCreators) ? trending.topCreators : [],
      topBrands: Array.isArray(trending?.topBrands) ? trending.topBrands : [],
    };
  }).catch((error) => {
    console.error("Trending error:", error);
    return null;
  });

  if (!payload) {
    return NextResponse.json({ error: "Failed to load trending" }, { status: 500 });
  }

  return applyHeaders(NextResponse.json(payload), CACHE);
}
