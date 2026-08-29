import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson } from "@/lib/redis";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest) {
  const limit = await rateLimit({
    key: `brands:ip:${ipKey(request)}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const brands = await cachedJson("brands:v1:limit=50", 300, async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_brands_data", { p_limit: 50 });
    if (error) throw error;
    return (data ?? []) as unknown[];
  }).catch((error) => {
    console.error("Brands error:", error);
    return null;
  });
  if (brands === null) return NextResponse.json({ error: "Failed to load brands" }, { status: 500 });
  return applyHeaders(NextResponse.json({ brands }), CACHE);
}
