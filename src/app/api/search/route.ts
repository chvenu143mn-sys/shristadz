import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clampInt, clampLimit, normalizeSearchType } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH, SEARCH_HOUR } from "@/lib/rate-limit";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { cachedJson, cacheKey } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";

// Anonymous search results are viewer-independent  -  safe to share.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 600 });
// Logged-in search results reflect per-viewer visibility  -  never shared.
const USER_CACHE = noStoreHeaders();

// search_all paginates in SQL (LIMIT/OFFSET), so each request asks for exactly
// one page plus a single probe row to decide hasNext. Page depth no longer
// changes how much work the database does or how many bytes come back.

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

    // search_all filters video visibility via auth.uid()  -  logged-in results are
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
      // One page plus a probe row: search_all applies OFFSET itself, so the row
      // beyond the page exists solely to make hasNext decidable.
      const { data, error } = await withTimeout(
        supabase.rpc("search_all", {
          p_query: q,
          p_type: type,
          p_category_id: categoryId ?? undefined,
          p_limit: limit + 1,
          p_cursor: undefined,
          p_skin_type: skinType ?? undefined,
          p_concern: concern ?? undefined,
          p_price_band: priceBand ?? undefined,
          p_content_type: contentType ?? undefined,
          p_offset: offset,
        }),
        8000
      );
      if (error) throw error;
      return (data ?? {}) as Record<string, unknown[]>;
    });

    // Each type is already limited to `limit` rows plus the probe row.
    const sliced: Record<string, unknown[]> = {};
    let hasNext = false;
    for (const [key, arr] of Object.entries(result)) {
      const list = Array.isArray(arr) ? arr : [];
      sliced[key] = list.slice(0, limit);
      if (list.length > limit) hasNext = true;
    }

    const total = Object.values(result).reduce(
      (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
      0
    );
    // Page 1 only: an empty later page means pagination ran out, not that the
    // query itself matched nothing.
    if (page === 1 && q.trim().length >= 2 && total === 0) {
      // record_search_miss is service_role-only (SEC-007) and no longer reads
      // auth.uid(), so the viewer is passed explicitly  -  null for an anonymous
      // search, which the admin concierge queue renders as "Anonymous". The live
      // function tolerates null via coalesce(p_viewer_id, '') (verified); the
      // cast documents that the required-without-default arg accepts null.
      Promise.resolve(
        createAdminClient().rpc("record_search_miss", {
          p_query: q.trim(),
          p_result_count: 0,
          p_viewer_id: (user?.id ?? null) as unknown as string,
        })
      ).then(
        (res) => {
          const err = (res as { error?: unknown })?.error;
          if (err) {
            console.error(
              "[search] record_search_miss RPC failed:",
              err instanceof Error ? err.message : String((err as { message?: unknown })?.message ?? err)
            );
          }
        },
        () => {}
      );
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
