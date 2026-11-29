import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, FOLLOWS } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const [userLimit, ipLimit] = await Promise.all([
      rateLimit({ key: `follow:user:${user.id}`, ...FOLLOWS }),
      rateLimit({ key: `follow:ip:${ipKey(request)}`, ...FOLLOWS }),
    ]);
    if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? FOLLOWS.windowMs);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? FOLLOWS.windowMs);
    const supabase = await createClient();
    const { id: targetUserId } = await params;
    if (!isValidGuid(targetUserId)) return jsonError("Not found", 404);

    if (user.id === targetUserId) {
      return jsonError("Cannot follow yourself", 400);
    }

    const { data, error } = await supabase.rpc("toggle_follow", {
      p_target_user_id: targetUserId,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unauthorized")) {
        return jsonError("Unauthorized", 401);
      }
      if (msg.toLowerCase().includes("cannot follow yourself")) {
        return jsonError("Cannot follow yourself", 400);
      }
      throw error;
    }

    const followResult = data as { following?: unknown } | null;
    const following = typeof followResult?.following === "boolean" ? followResult.following : false;
    let followerCount: number | null = null;
    try {
      const { data: row } = await supabase
        .from("User")
        .select("followerCount")
        .eq("id", targetUserId)
        .maybeSingle();
      if (row && typeof (row as { followerCount?: unknown }).followerCount === "number") {
        followerCount = (row as { followerCount: number }).followerCount;
      }
    } catch (err) {
      console.error("[follow] authoritative count read failed:", err);
    }

    return NextResponse.json({ following, ...(followerCount === null ? {} : { followerCount }) });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return jsonError("Unauthorized", 401);
    }
    console.error("Follow API error:", error);
    return jsonError("Failed to toggle follow", 500);
  }
}