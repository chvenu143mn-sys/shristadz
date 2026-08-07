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
    
    // Use subquery instead of JOIN for video count - much faster
    const { data: categories, error } = await supabase
      .from("Category")
      .select(
        "id, name, slug, icon",
        { count: "exact", head: true }
      )
      .order("name", { ascending: true });

    if (error) throw error;

    // Parallel fetch counts using separate queries - avoids expensive outer join
    const countsPromises = (categories ?? []).map(async (c: any) => {
      const { count } = await supabase
        .from("Video")
        .select("id", { count: "exact", head: true })
        .eq("categoryId", c.id);
      return { ...c, videoCount: count ?? 0 };
    });
    const results = await Promise.all(countsPromises);

    return applyHeaders(
      NextResponse.json({
        categories: results.map((c: any) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          icon: c.icon,
          videoCount: c.videoCount,
        })),
      }),
      CACHE
    );
  } catch (error) {
    console.error("Categories API error:", error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}