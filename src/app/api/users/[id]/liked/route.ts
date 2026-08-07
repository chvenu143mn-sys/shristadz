import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CACHE = sharedCacheHeaders({ ttlSeconds: 60, swrSeconds: 300 });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limit = await rateLimit({
    key: `user-liked:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
    limit: 120,
    windowMs: 60_000,
  });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const { id } = await params;

  const { data, error } = await supabase.rpc("get_public_liked_videos", {
    p_user_id: id,
    p_limit: 50,
  });
  if (error) {
    console.error("Liked videos error:", error);
    return NextResponse.json({ error: "Failed to load liked videos" }, { status: 500 });
  }

  return applyHeaders(NextResponse.json({ videos: data ?? [] }), CACHE);
}
