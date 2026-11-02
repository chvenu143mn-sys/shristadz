import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { clampLimit, isValidGuid } from "@/lib/validate";

// get_public_liked_videos gates on the viewer (showLikedVideos + owner bypass,
// per-video visibility via auth.uid())  -  not a shared-cache payload.
const CACHE = noStoreHeaders();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [rl, supabase, { id }] = await Promise.all([
    rateLimit({
      key: `user-liked:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
      limit: 120,
      windowMs: 60_000,
    }),
    createClient(),
    params,
  ]);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const limit = clampLimit(searchParams.get("limit"), 50);
  const rawCursor = searchParams.get("cursor");
  // p_cursor is a timestamptz; an unparseable value would reach PostgREST and
  // 400, so treat it as "first page" rather than failing the whole request.
  const cursor = rawCursor && !Number.isNaN(Date.parse(rawCursor)) ? rawCursor : null;

  const { data, error } = await supabase.rpc("get_public_liked_videos", {
    p_user_id: id,
    p_limit: limit,
    p_cursor: cursor ?? undefined,
  });
  if (error) {
    console.error("Liked videos error:", error);
    return NextResponse.json({ error: "Failed to load liked videos" }, { status: 500 });
  }

  const result = data as { items?: unknown[]; nextCursor?: string | null } | null;
  return applyHeaders(
    NextResponse.json({ videos: result?.items ?? [], nextCursor: result?.nextCursor ?? null }),
    CACHE
  );
}
