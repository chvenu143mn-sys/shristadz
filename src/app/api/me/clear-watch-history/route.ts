import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CLEAR = { limit: 10, windowMs: 60_000 } as const;

export async function POST(request: NextRequest) {
  const rl = await rateLimit({ key: `clear-watch-history:${ipKey(request)}`, ...CLEAR });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? CLEAR.windowMs);

  try {
    await requireAuth();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("clear_watch_history");
    if (error) throw error;
    return NextResponse.json({ ok: true, deleted: (data as { deleted?: number } | null)?.deleted ?? 0 });
  } catch (err) {
    console.error("[/api/me/clear-watch-history]", err);
    return NextResponse.json({ error: "Failed to clear watch history" }, { status: 500 });
  }
}
