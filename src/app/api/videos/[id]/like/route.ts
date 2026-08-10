import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, LIKES } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const [userLimit, ipLimit] = await Promise.all([
      rateLimit({ key: `like:user:${user.id}`, ...LIKES }),
      rateLimit({ key: `like:ip:${ipKey(request)}`, ...LIKES }),
    ]);
    if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? LIKES.windowMs);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? LIKES.windowMs);
    const supabase = await createClient();
    const { id: videoId } = await params;
    if (!isValidGuid(videoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data, error } = await supabase.rpc("toggle_like", {
      p_video_id: videoId,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      throw error;
    }

    return NextResponse.json({ liked: data?.liked ?? false });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Like API error:", error);
    return NextResponse.json({ error: "Failed to toggle like" }, { status: 500 });
  }
}