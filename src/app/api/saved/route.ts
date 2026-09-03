import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `saved:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const { data, error } = await supabase.rpc("get_saved_videos", {
      p_user_id: user.id,
      p_limit: 50,
    });
    if (error) {
      console.error("Saved videos error:", error);
      return NextResponse.json({ error: "Failed to fetch saved videos" }, { status: 500 });
    }

    const result = data as { items?: unknown[] } | null;
    const items = (result?.items ?? []) as Array<Record<string, unknown>>;
    if (items.length > 0) {
      const videoIds = items.map((v) => String(v.id)).filter(Boolean);
      const { data: likes } = await supabase.from("Like").select("videoId").eq("userId", user.id).in("videoId", videoIds);
      const likedSet = new Set((likes ?? []).map((r: { videoId: string }) => r.videoId));
      for (const v of items) {
        (v as Record<string, unknown>).isLiked = likedSet.has(String(v.id));
        (v as Record<string, unknown>).isSaved = true;
      }
    }
    return applyHeaders(NextResponse.json({ videos: items }), noStoreHeaders());
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Saved API error:", err);
    return NextResponse.json({ error: "Failed to fetch saved videos" }, { status: 500 });
  }
}
