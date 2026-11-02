import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clampInt, clampLimit } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH, SEARCH_HOUR } from "@/lib/rate-limit";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { cachedJson, cacheKey } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";

const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 60, swrSeconds: 60 });
const USER_CACHE = noStoreHeaders();

type TrendingHashtagsData = {
  hashtags: { tag: string; videoCount: number; viewCount: number }[];
  viewerId: string | null;
};

export async function GET(request: NextRequest) {
  const supabase = await createClient();

  try {
    const [minute, hour] = await Promise.all([
      rateLimit({ key: `hashtags-trending:ip:${ipKey(request)}`, ...SEARCH }),
      rateLimit({ key: `hashtags-trending:ip:hour:${ipKey(request)}`, ...SEARCH_HOUR }),
    ]);
    if (!minute.ok) return rateLimitedResponse(minute.retryAfterMs ?? SEARCH.windowMs);
    if (!hour.ok) return rateLimitedResponse(hour.retryAfterMs ?? SEARCH_HOUR.windowMs);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").slice(0, 100);
    const limit = clampLimit(searchParams.get("limit"), 50, 20);
    const page = clampInt(searchParams.get("page"), 1);
    const offset = (page - 1) * limit;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const viewerKey = user?.id ?? "anon";

    const rKey = cacheKey("hashtags:trending:v1", { page, viewer: q ? undefined : viewerKey, q, limit });
    const result = await cachedJson<TrendingHashtagsData>(rKey, 60, async () => {
      const { data, error } = await withTimeout(
        supabase.rpc("get_trending_hashtags", {
          p_limit: limit,
          p_offset: offset,
          p_query: q || undefined,
        }),
        8000,
        "get_trending_hashtags"
      );
      if (error) throw error;
      const shaped = data as Partial<TrendingHashtagsData> | null;
      return {
        hashtags: Array.isArray(shaped?.hashtags) ? shaped.hashtags : [],
        viewerId: typeof shaped?.viewerId === "string" ? shaped.viewerId : null,
      };
    });

    const hashtags = result?.hashtags ?? [];

    return applyHeaders(
      NextResponse.json({
        hashtags,
        nextPage: page + 1,
        hasNext: hashtags.length === limit,
      }),
      viewerKey === "anon" ? ANON_CACHE : USER_CACHE
    );
  } catch (error) {
    console.error("Trending hashtags API error:", error);
    return applyHeaders(
      NextResponse.json({ hashtags: [], nextPage: 2, hasNext: false }),
      USER_CACHE
    );
  }
}
