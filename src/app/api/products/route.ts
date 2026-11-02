import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson, cacheKey } from "@/lib/redis";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest) {
  const limit = await rateLimit({
    key: `products:ip:${ipKey(request)}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const pKey = cacheKey("products:v1", { q });
  const products = await cachedJson(pKey, 120, async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_products_data", {
      p_q: q || undefined,
      p_limit: 50,
    });
    if (error) throw error;
    return (data ?? []) as unknown[];
  }).catch((error) => {
    console.error("Products error:", error);
    return null;
  });
  if (products === null) return NextResponse.json({ error: "Failed to load products" }, { status: 500 });
  return applyHeaders(NextResponse.json({ products }), CACHE);
}
