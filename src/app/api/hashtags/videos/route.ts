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
  // Cursor is "<score>|<createdAt>|<id>". A stale or hand-edited value must not
  // reach the timestamptz cast (RangeError -> a misleading 504); treat anything
  // unparseable as "no cursor" so the request still renders page 1.
  const cursorParam = searchParams.get("cursor");
  const cursorParts = cursorParam ? cursorParam.slice(0, 120).split("|") : [];
  const cursor =
    cursorParts.length === 3 && !Number.isNaN(Date.parse(cursorParts[1]))
      ? cursorParam!.slice(0, 120)
      : null;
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
        p_cursor: cursor ?? undefined,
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
