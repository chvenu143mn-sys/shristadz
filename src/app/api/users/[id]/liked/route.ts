import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

// get_public_liked_videos gates on the viewer (showLikedVideos + owner bypass,
// per-video visibility via auth.uid()) — not a shared-cache payload.
const CACHE = noStoreHeaders();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [limit, supabase, { id }] = await Promise.all([
    rateLimit({
      key: `user-liked:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
      limit: 120,
      windowMs: 60_000,
    }),
    createClient(),
    params,
  ]);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await supabase.rpc("get_public_liked_videos", {
    p_user_id: id,
    p_limit: 50,
  });
  if (error) {
    console.error("Liked videos error:", error);
    return NextResponse.json({ error: "Failed to load liked videos" }, { status: 500 });
  }

  const result = data as { items?: unknown[] } | null;
  return applyHeaders(NextResponse.json({ videos: result?.items ?? [] }), CACHE);
}
