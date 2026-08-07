import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest) {
  const limit = await rateLimit({
    key: `trending:ip:${ipKey(request)}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_trending_data", { p_limit: 30 });
  if (error) {
    console.error("Trending error:", error);
    return NextResponse.json({ error: "Failed to load trending" }, { status: 500 });
  }

  const videos: any[] = data?.videos ?? [];
  const seen = new Set<string>();
  const products = videos
    .flatMap((v) => v.products ?? [])
    .filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

  return applyHeaders(
    NextResponse.json({
      videos,
      products,
      topCreators: data?.topCreators ?? [],
      topBrands: data?.topBrands ?? [],
    }),
    CACHE
  );
}
