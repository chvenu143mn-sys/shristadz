import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, SHARES } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const [userLimit, ipLimit] = await Promise.all([
      rateLimit({ key: `share:user:${user.id}`, ...SHARES }),
      rateLimit({ key: `share:ip:${ipKey(request)}`, ...SHARES }),
    ]);
    if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? SHARES.windowMs);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? SHARES.windowMs);
    const supabase = await createClient();
    const { id: videoId } = await params;
    if (!isValidGuid(videoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data, error } = await supabase.rpc("increment_share_count", {
      p_video_id: videoId,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      throw error;
    }

    return NextResponse.json({
      counted: data?.counted ?? false,
      shareCount: data?.shareCount ?? null,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Share count API error:", error);
    return NextResponse.json({ error: "Failed to count share" }, { status: 500 });
  }
}
