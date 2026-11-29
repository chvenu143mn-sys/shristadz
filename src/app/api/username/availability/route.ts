import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH } from "@/lib/rate-limit";
import { isReservedUsername, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from "@/lib/validate";
import { redis, redisGetFast } from "@/lib/redis";

// Username availability is check continuously while typing. A short shared
// TTL absorbs both the DB round trip and repeated identical queries within a
// typing burst. 60s keeps the window small enough that a fresh registration
// never lingers stale longer than a single form interaction; the authoritative
// re-check still happens at submit time (the RPC is re-run on the server).
const AVAIL_CACHE_TTL_SECONDS = 60;
const AVAIL_KEY_PREFIX = "username:avail:";

export async function GET(request: Request) {
  const [minute] = await Promise.all([
    rateLimit({ key: `username-check:ip:${ipKey(request as any)}`, ...SEARCH }),
  ]);
  if (!minute.ok) return rateLimitedResponse(minute.retryAfterMs ?? SEARCH.windowMs);

  const { searchParams } = new URL(request.url);
  const username = (searchParams.get("username") ?? "").trim().toLowerCase();

  if (!username) {
    return NextResponse.json({ available: false, reason: "Username is required." });
  }

  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return NextResponse.json({
      available: false,
      reason: `Username must be ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters.`,
    });
  }

  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json({
      available: false,
      reason: "Use only lowercase letters, numbers, and underscores.",
    });
  }

  if (isReservedUsername(username)) {
    return NextResponse.json({ available: false, reason: "That username is reserved." });
  }

  // Shared cache first: an answer within the TTL skips the DB read entirely.
  const cacheKey = `${AVAIL_KEY_PREFIX}${username}`;
  const cached = await redisGetFast(cacheKey);
  if (cached !== null) {
    try {
      const parsed = JSON.parse(cached) as { available: boolean; reason?: string };
      return NextResponse.json({
        available: parsed.available,
        username,
        ...(parsed.reason ? { reason: parsed.reason } : {}),
      });
    } catch {
      // Poisoned entry costs one DB read; the fresh answer replaces it.
    }
  }

  try {
    // Cookie-attached client so the JWT rides along: check_username_available
    // is SECURITY DEFINER (RLS would hide other users' rows from a plain
    // "User" scan, making every taken name look available) and excludes the
    // caller's own handle via auth.uid().
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            const cookieHeader = request.headers.get("cookie");
            if (!cookieHeader) return [];
            return cookieHeader.split(";").map((c) => {
              const [name, ...valueParts] = c.trim().split("=");
              const value = valueParts.join("=");
              return { name, value };
            });
          },
          setAll() {
            // No need to set cookies in this read-only API
          },
        },
      }
    );

    const { data: available, error: rpcError } = await supabase.rpc(
      "check_username_available",
      { p_username: username }
    );

    if (rpcError) {
      console.error("[username] availability rpc failed:", rpcError.message, rpcError.code);
      return NextResponse.json(
        { available: null, reason: "Unable to check right now. Try again." },
        { status: 503, headers: { "Retry-After": "5" } }
      );
    }

    const body =
      available === false
        ? { available: false, username, reason: "Username already taken" }
        : { available: true, username };
    void redis.set(cacheKey, JSON.stringify(body), AVAIL_CACHE_TTL_SECONDS);
    return NextResponse.json(body);
  } catch (e) {
    console.error("[username] unexpected error:", e);
    return NextResponse.json(
      { available: null, reason: "Unable to check right now. Try again." },
      { status: 503, headers: { "Retry-After": "5" } }
    );
  }
}