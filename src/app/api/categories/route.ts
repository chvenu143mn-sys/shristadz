import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson } from "@/lib/redis";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest) {
  try {
    const limit = await rateLimit({
      key: `categories:ip:${ipKey(request)}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

    const payload = await cachedJson("categories:v1", 300, async () => {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("get_categories_with_counts");
      if (error) throw error;
      const list = Array.isArray(data) ? data : [];
      return list.map((c: unknown) => {
        const row = c as { id?: unknown; name?: unknown; slug?: unknown; icon?: unknown; imageUrl?: unknown; videoCount?: unknown };
        return {
          id: row.id,
          name: row.name,
          slug: row.slug,
          icon: row.icon,
          imageUrl: row.imageUrl ?? null,
          videoCount: row.videoCount ?? 0,
        };
      });
    });

    return applyHeaders(NextResponse.json({ categories: payload }), CACHE);
  } catch (error) {
    console.error("Categories API error:", error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}