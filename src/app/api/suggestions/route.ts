import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson } from "@/lib/redis";

// Anonymous suggestions are viewer-independent — safe to share.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 300 });
// Logged-in suggestions exclude the viewer's follows — per-user, never shared.
const USER_CACHE = noStoreHeaders();

export async function GET(request: NextRequest) {
  try {
    const limit = await rateLimit({
      key: `suggestions:ip:${ipKey(request)}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const user = await getCurrentUser();

    if (!user) {
      // Anonymous suggestions are viewer-independent — cacheable for everyone.
      const creators = await cachedJson("suggestions:anon:v1", 30, async () => {
        const { data, error } = await supabase.rpc("get_suggestions_data", {
          p_exclude_ids: null,
          p_limit: 12,
        });
        if (error) throw error;
        return data ?? [];
      });
      return applyHeaders(NextResponse.json({ creators }), ANON_CACHE);
    }

    let excludeIds: string[] | null = null;
    if (user) {
      const { data: follows } = await supabase
        .from("Follow")
        .select("followingId")
        .eq("followerId", user.id);
      excludeIds = follows?.map((f) => f.followingId) ?? null;
    }

    const { data, error } = await supabase.rpc("get_suggestions_data", {
      p_exclude_ids: excludeIds,
      p_limit: 12,
    });
    if (error) throw error;

    return applyHeaders(NextResponse.json({ creators: data ?? [] }), USER_CACHE);
  } catch (err) {
    console.error("Suggestions API error:", err);
    return NextResponse.json({ error: "Failed to fetch suggestions" }, { status: 500 });
  }
}
