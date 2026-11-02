import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { clampLimit } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const authPromise = requireAuth().then(
      (u) => ({ ok: true as const, user: u, error: null as unknown }),
      (error) => ({ ok: false as const, user: null, error })
    );
    const [rl, auth] = await Promise.all([
      rateLimit({ key: `saved:${ip}`, limit: 30, windowMs: 60_000 }),
      authPromise,
    ]);
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);
    if (!auth.ok) throw auth.error;
    const user = auth.user;
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const limit = clampLimit(searchParams.get("limit"), 50);
    const cursor = searchParams.get("cursor");

    const { data, error } = await supabase.rpc("get_saved_videos", {
      p_user_id: user.id,
      p_limit: limit,
      p_cursor: cursor || undefined,
    });
    if (error) {
      console.error("Saved videos error:", error);
      return NextResponse.json({ error: "Failed to fetch saved videos" }, { status: 500 });
    }

    const result = data as { items?: unknown[]; nextCursor?: string | null } | null;
    const items = (result?.items ?? []) as Array<Record<string, unknown>>;
    return applyHeaders(
      NextResponse.json({ videos: items, nextCursor: result?.nextCursor ?? null }),
      noStoreHeaders()
    );
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Saved API error:", err);
    return NextResponse.json({ error: "Failed to fetch saved videos" }, { status: 500 });
  }
}
