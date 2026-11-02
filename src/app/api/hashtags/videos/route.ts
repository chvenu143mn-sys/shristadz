import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { clampLimit } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH } from "@/lib/rate-limit";
import { withTimeout } from "@/lib/with-timeout";

export async function GET(request: Request) {
  const [minute] = await Promise.all([
    rateLimit({ key: `hashtag-videos:ip:${ipKey(request as any)}`, ...SEARCH }),
  ]);
  if (!minute.ok) return rateLimitedResponse(minute.retryAfterMs ?? SEARCH.windowMs);

  const { searchParams } = new URL(request.url);
  const tag = (searchParams.get("tag") ?? "").trim();
  const limit = clampLimit(searchParams.get("limit"), 50);
  const cursor = searchParams.get("cursor") || null;
  const sort = searchParams.get("sort") === "recent" ? "recent" : "top";

  if (!tag) {
    return NextResponse.json({ videos: [], nextCursor: null });
  }

  try {
    const supabase = await createClient();
    const { data, error } = await withTimeout(
      supabase.rpc("videos_by_hashtag", {
        p_tag: tag,
        p_limit: limit,
        p_cursor: cursor ? new Date(cursor).toISOString() : undefined,
        p_sort: sort,
      }),
      5_000,
      "videos_by_hashtag"
    );

    if (error) {
      console.error("[hashtag] videos_by_hashtag failed:", error.message);
      return NextResponse.json({ error: "Failed to load hashtag videos." }, { status: 500 });
    }

    return NextResponse.json(data || { videos: [], nextCursor: null });
  } catch {
    return NextResponse.json({ error: "Request timed out." }, { status: 504 });
  }
}
