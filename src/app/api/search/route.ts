import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clampLimit } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH, SEARCH_HOUR } from "@/lib/rate-limit";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";

const CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 600, varyCookie: true });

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
    const type = searchParams.get("type") || "all";
    const categoryId = searchParams.get("categoryId");
    const limit = clampLimit(searchParams.get("limit"));

    const { data, error } = await supabase.rpc("search_all", {
      p_query: q,
      p_type: type,
      p_category_id: categoryId,
      p_limit: limit,
    });

    if (error) throw error;

    return applyHeaders(NextResponse.json(data ?? {}), CACHE);
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
