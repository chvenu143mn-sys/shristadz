import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

// get_user_profile embeds viewer state (isFollowing, showLikedVideos owner bypass)
//  -  not a shared-cache payload.
const CACHE = noStoreHeaders();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [limit, supabase, { id }] = await Promise.all([
      rateLimit({
        key: `user:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
        limit: 120,
        windowMs: 60_000,
      }),
      createClient(),
      params,
    ]);
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);
    if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data, error } = await supabase.rpc("get_user_profile", {
      p_user_id: id,
    });

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return applyHeaders(NextResponse.json({ user: data }), CACHE);
  } catch (error) {
    console.error("User profile API error:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}