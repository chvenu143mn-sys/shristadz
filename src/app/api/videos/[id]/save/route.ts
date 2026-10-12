import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, SAVES } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const [userLimit, ipLimit] = await Promise.all([
      rateLimit({ key: `save:user:${user.id}`, ...SAVES }),
      rateLimit({ key: `save:ip:${ipKey(request)}`, ...SAVES }),
    ]);
    if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? SAVES.windowMs);
    if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? SAVES.windowMs);
    const supabase = await createClient();
    const { id: videoId } = await params;
    if (!isValidGuid(videoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data, error } = await supabase.rpc("toggle_save", {
      p_video_id: videoId,
    });

    if (error) {
      const msg = error.message;
      if (msg.toLowerCase().includes("unauthorized")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      throw error;
    }

    const saved = data?.saved ?? false;
    let saveCount: number | null = null;
    try {
      const { data: row } = await supabase
        .from("Video")
        .select("saveCount")
        .eq("id", videoId)
        .maybeSingle();
      if (row && typeof (row as { saveCount?: unknown }).saveCount === "number") {
        saveCount = (row as { saveCount: number }).saveCount;
      }
    } catch (err) {
      console.error("[save] authoritative count read failed:", err);
    }

    return NextResponse.json({ saved, ...(saveCount === null ? {} : { saveCount }) });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Save API error:", error);
    return NextResponse.json({ error: "Failed to toggle save" }, { status: 500 });
  }
}