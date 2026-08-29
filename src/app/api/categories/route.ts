import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest) {
  try {
    const limit = await rateLimit({
      key: `categories:ip:${ipKey(request)}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

    const supabase = await createClient();

    const { data, error } = await supabase.rpc("get_categories_with_counts");

    if (error) throw error;

    return applyHeaders(
      NextResponse.json({
        categories: (data ?? []).map((c: any) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          icon: c.icon,
          imageUrl: c.imageUrl ?? null,
          videoCount: c.videoCount ?? 0,
        })),
      }),
      CACHE
    );
  } catch (error) {
    console.error("Categories API error:", error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}