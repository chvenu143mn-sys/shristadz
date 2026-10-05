import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { clampLimit } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

const LIST = { limit: 30, windowMs: 60_000 } as const;

/**
 * Continue-watching: the caller's started-but-unfinished videos, most recent
 * first. The heartbeat writer (record_events_batch) is the source; this is
 * its reader — previously write-only.
 */
export async function GET(request: NextRequest) {
  const rl = await rateLimit({ key: `history:${ipKey(request)}`, ...LIST });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? LIST.windowMs);

  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"), 50);

    const { data, error } = await supabase.rpc("get_my_watch_history", {
      p_cursor: cursor || null,
      p_limit: limit,
    });
    if (error) throw error;

    return applyHeaders(
      NextResponse.json({
        items: (data as { items?: unknown[] })?.items ?? [],
        nextCursor: (data as { nextCursor?: string | null })?.nextCursor ?? null,
      }),
      noStoreHeaders()
    );
  } catch (err) {
    console.error("[/api/me/history GET]", err);
    return NextResponse.json({ error: "Failed to load watch history" }, { status: 500 });
  }
}
