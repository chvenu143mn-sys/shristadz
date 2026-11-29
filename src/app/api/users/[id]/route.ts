import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders, jsonError } from "@/lib/http";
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
    if (!isValidGuid(id)) return jsonError("Not found", 404);

    const { data, error } = await supabase.rpc("get_user_profile", {
      p_user_id: id,
    });

    if (error) throw error;
    if (!data) {
      return jsonError("User not found", 404);
    }

    return applyHeaders(NextResponse.json({ user: data }), CACHE);
  } catch (error) {
    console.error("User profile API error:", error);
    return jsonError("Failed to fetch profile", 500);
  }
}