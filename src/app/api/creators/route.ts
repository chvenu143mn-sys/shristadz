import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clampLimit, sanitizeFilter } from "@/lib/validate";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson, cacheKey } from "@/lib/redis";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest) {
  const limit = await rateLimit({
    key: `creators:ip:${ipKey(request)}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const { searchParams } = new URL(request.url);
  const q = sanitizeFilter((searchParams.get("q") ?? "").trim());
  const reqLimit = clampLimit(searchParams.get("limit"));
  const cKey = cacheKey("creators:v1", { q, limit: reqLimit });
  const creators = await cachedJson(cKey, 120, async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_creators_data", {
      p_q: q || undefined,
      p_limit: reqLimit,
    });
    if (error) throw error;
    return (data ?? []) as unknown[];
  }).catch((error) => {
    console.error("Creators error:", error);
    return null;
  });
  if (creators === null) return NextResponse.json({ error: "Failed to load creators" }, { status: 500 });
  return applyHeaders(NextResponse.json({ creators }), CACHE);
}
