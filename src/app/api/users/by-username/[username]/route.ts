import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { USERNAME_MAX_LENGTH } from "@/lib/validate";

// get_user_profile_by_username embeds viewer state (isFollowing) via auth.uid()
//  -  not a shared-cache payload.
const CACHE = noStoreHeaders();

// A LOOKUP, not a validation: the lower bound is 1 so a too-short handle 404s
// (no such profile) instead of 400-ing, and the match is case-insensitive so a
// path segment arrives as typed. Only the upper bound is shared with
// USERNAME_PATTERN  -  above it the handle cannot exist either.
const LOOKUP_PATTERN = new RegExp(`^[a-z0-9_]{1,${USERNAME_MAX_LENGTH}}$`, "i");

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const [limit, supabase, { username }] = await Promise.all([
      rateLimit({
        key: `user:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
        limit: 120,
        windowMs: 60_000,
      }),
      createClient(),
      params,
    ]);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

    if (!LOOKUP_PATTERN.test(username)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { data, error } = await supabase.rpc("get_user_profile_by_username", {
      p_username: username,
    });

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const vc = (data as { videoCount?: unknown })?.videoCount;
    const postCount = vc == null ? 0 : Number(vc) || 0;

    return applyHeaders(NextResponse.json({ user: data, postCount }), CACHE);
  } catch (error) {
    console.error("User by username API error:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}