import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clampInt, clampLimit, normalizeSearchType } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH, SEARCH_HOUR } from "@/lib/rate-limit";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { cachedJson, cacheKey } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";

// Anonymous search results are viewer-independent — safe to share.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 600 });
// Logged-in search results reflect per-viewer visibility — never shared.
const USER_CACHE = noStoreHeaders();

// search_all takes a LIMIT, not an OFFSET, so the handler re-fetches the whole
// prefix and slices it. Without a ceiling, page N asks for N*limit+1 rows per
// result type. 200 is ~10 pages at the default page size — deep enough for the
// infinite scroller, cheap enough that a runaway `page` cannot become a table scan.
const MAX_FETCH_WINDOW = 200;

export async function GET(request: NextRequest) {
  try {
    const [minute, hour, supabase] = await Promise.all([
      rateLimit({ key: `search:ip:${ipKey(request)}`, ...SEARCH }),
      rateLimit({ key: `search:ip:hour:${ipKey(request)}`, ...SEARCH_HOUR }),
      createClient(),
    ]);
    if (!minute.ok) return rateLimitedResponse(minute.retryAfterMs ?? SEARCH.windowMs);
    if (!hour.ok) return rateLimitedResponse(hour.retryAfterMs ?? SEARCH_HOUR.windowMs);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").slice(0, 100);
    const type = normalizeSearchType(searchParams.get("type"));
    const categoryId = searchParams.get("categoryId");
    const skinType = searchParams.get("skinType");
    const concern = searchParams.get("concern");
    const priceBand = searchParams.get("priceBand");
    const contentType = searchParams.get("contentType");
    const limit = clampLimit(searchParams.get("limit"));
    const page = clampInt(searchParams.get("page"), 1, 1, 1000);
    const offset = (page - 1) * limit;
    // Past the cap the window cannot prove another page exists, so hasNext
    // must stop claiming one.
    const windowCapped = offset + limit + 1 > MAX_FETCH_WINDOW;

    // search_all filters video visibility via auth.uid() — logged-in results are
    // viewer-dependent (per-viewer cache key); anonymous results are shared.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const viewerKey = user?.id ?? "anon";

    // Cache key includes page so each page is cached independently; the RPC
    // itself fetches limit items (sliced server-side) rather than recomputing offsets.
    const rKey = cacheKey("search:v1", {
      page,
      viewer: viewerKey,
      q,
      type,
      categoryId,
      limit,
      skinType,
      concern,
      priceBand,
      contentType,
    });
    const result = await cachedJson<Record<string, unknown[]>>(rKey, 120, async () => {
      // Fetch a window large enough to fill the current page plus one extra
      // row per type so hasNext is decidable. Since search_all uses LIMIT
      // (not OFFSET), we fetch up to (offset + limit + 1) rows per type and
      // slice on the API side. For page 1, offset=0 so we fetch limit+1.
      const fetchLimit = Math.min(limit + offset + 1, MAX_FETCH_WINDOW);
      const { data, error } = await withTimeout(
        supabase.rpc("search_all", {
          p_query: q,
          p_type: type,
          p_category_id: categoryId,
          p_limit: fetchLimit,
          p_cursor: null,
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

    // Slice each result type to the requested page.
    const sliced: Record<string, unknown[]> = {};
    let hasNext = false;
    for (const [key, arr] of Object.entries(result)) {
      const list = Array.isArray(arr) ? arr : [];
      sliced[key] = list.slice(offset, offset + limit);
      if (!windowCapped && list.length > offset + limit) hasNext = true;
    }

    const total = Object.values(result).reduce(
      (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
      0
    );
    if (q.trim().length >= 2 && total === 0) {
      // record_search_miss is service_role-only (SEC-007) and no longer reads
      // auth.uid(), so the viewer is passed explicitly — null for an anonymous
      // search, which the admin concierge queue renders as "Anonymous".
      Promise.resolve(
        createAdminClient().rpc("record_search_miss", {
          p_query: q.trim(),
          p_result_count: 0,
          p_viewer_id: user?.id ?? null,
        })
      ).catch(() => {});
    }

    return applyHeaders(
      NextResponse.json({ ...sliced, nextPage: page + 1, hasNext }),
      viewerKey === "anon" ? ANON_CACHE : USER_CACHE
    );
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
