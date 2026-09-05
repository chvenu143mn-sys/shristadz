import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clampLimit, normalizeSearchType } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH, SEARCH_HOUR } from "@/lib/rate-limit";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { cachedJson, cacheKey } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";

// Anonymous search results are viewer-independent — safe to share.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 600 });
// Logged-in search results reflect per-viewer visibility — never shared.
const USER_CACHE = noStoreHeaders();

export async function GET(request: NextRequest) {
  try {
    const [minute, hour] = await Promise.all([
      rateLimit({ key: `search:ip:${ipKey(request)}`, ...SEARCH }),
      rateLimit({ key: `search:ip:hour:${ipKey(request)}`, ...SEARCH_HOUR }),
    ]);
    if (!minute.ok) return rateLimitedResponse(minute.retryAfterMs ?? SEARCH.windowMs);
    if (!hour.ok) return rateLimitedResponse(hour.retryAfterMs ?? SEARCH_HOUR.windowMs);

    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").slice(0, 100);
    const type = normalizeSearchType(searchParams.get("type"));
    const categoryId = searchParams.get("categoryId");
    const skinType = searchParams.get("skinType");
    const concern = searchParams.get("concern");
    const priceBand = searchParams.get("priceBand");
    const contentType = searchParams.get("contentType");
    const limit = clampLimit(searchParams.get("limit"));

    // search_all filters video visibility via auth.uid() — logged-in results are
    // viewer-dependent (per-viewer cache key); anonymous results are shared.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const viewerKey = user?.id ?? "anon";

    const rKey = cacheKey("search:v1", { viewer: viewerKey, q, type, categoryId, limit, skinType, concern, priceBand, contentType });
    const result = await cachedJson<Record<string, unknown[]>>(rKey, 60, async () => {
      const { data, error } = await withTimeout(
        supabase.rpc("search_all", {
          p_query: q,
          p_type: type,
          p_category_id: categoryId,
          p_limit: limit,
          p_skin_type: skinType,
          p_concern: concern,
          p_price_band: priceBand,
          p_content_type: contentType,
        }),
        8000
      );
      if (error) throw error;
      return (data ?? {}) as Record<string, unknown[]>;
    });

    const total = Object.values(result).reduce(
      (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
      0
    );
    if (q.trim().length >= 2 && total === 0) {
      Promise.resolve(
        supabase.rpc("record_search_miss", { p_query: q.trim(), p_result_count: 0 })
      ).catch(() => {});
    }

    return applyHeaders(NextResponse.json(result), viewerKey === "anon" ? ANON_CACHE : USER_CACHE);
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
