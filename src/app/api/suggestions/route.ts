import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson } from "@/lib/redis";

// Anonymous suggestions are viewer-independent  -  safe to share.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 30, swrSeconds: 120 });
// Logged-in suggestions exclude the viewer's follows  -  per-user, never shared.
const USER_CACHE = noStoreHeaders();
const USER_CACHE_TTL_MS = 45_000;

type UserCacheEntry = { body: string; expiresAt: number };

const userCache = new Map<string, UserCacheEntry>();

function readUserCache(userId: string): string | null {
  const entry = userCache.get(userId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    userCache.delete(userId);
    return null;
  }
  return entry.body;
}

function writeUserCache(userId: string, body: unknown): void {
  const now = Date.now();
  for (const [key, entry] of userCache) {
    if (entry.expiresAt <= now) userCache.delete(key);
  }
  userCache.set(userId, { body: JSON.stringify(body), expiresAt: now + USER_CACHE_TTL_MS });
}

export async function GET(request: NextRequest) {
  try {
    const sessionRead = getCurrentUser().then(
      (user) => ({ ok: true as const, user }),
      (err: unknown) => ({ ok: false as const, err })
    );
    const [limit, supabase, session] = await Promise.all([
      rateLimit({
        key: `suggestions:ip:${ipKey(request)}`,
        limit: 120,
        windowMs: 60_000,
      }),
      createClient(),
      sessionRead,
    ]);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);
    if (!session.ok) throw session.err;
    const user = session.user;

    if (!user) {
      // Anonymous suggestions are viewer-independent  -  cacheable for everyone.
      const creators = await cachedJson("suggestions:anon:v1", 30, async () => {
        const { data, error } = await supabase.rpc("get_suggestions_data", {
          p_exclude_ids: undefined,
          p_limit: 12,
        });
        if (error) throw error;
        return data ?? [];
      });
      return applyHeaders(NextResponse.json({ creators }), ANON_CACHE);
    }

    const cached = readUserCache(user.id);
    if (cached) return applyHeaders(NextResponse.json(JSON.parse(cached)), USER_CACHE);

    let excludeIds: string[] | null = null;
    const { data: followIds, error: followErr } = await supabase.rpc("get_my_following_ids");
    if (!followErr && Array.isArray(followIds)) {
      excludeIds = (followIds as unknown[]).filter((id): id is string => typeof id === "string");
    }

    const { data, error } = await supabase.rpc("get_suggestions_data", {
      p_exclude_ids: excludeIds ?? undefined,
      p_limit: 12,
    });
    if (error) throw error;

    const body = { creators: data ?? [] };
    writeUserCache(user.id, body);

    return applyHeaders(NextResponse.json(body), USER_CACHE);
  } catch (err) {
    console.error("Suggestions API error:", err);
    return NextResponse.json({ error: "Failed to fetch suggestions" }, { status: 500 });
  }
}
