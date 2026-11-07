import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { isContentKey } from "@/lib/content";

const MAX_KEYS = 120;

export async function GET(request: NextRequest) {
  try {
    const rl = await rateLimit({ key: `content:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const keys = (request.nextUrl.searchParams.get("keys") ?? "")
      .split(",")
      .map((k) => k.trim())
      .filter(isContentKey)
      .slice(0, MAX_KEYS);

    if (keys.length === 0) {
      return applyHeaders(NextResponse.json({ entries: {} }), noStoreHeaders());
    }

    const supabase = await createClient();
    const { data, error } = await (supabase.rpc as any)("get_published_content", { p_keys: keys });
    if (error) throw error;

    const entries = (data ?? {}) as Record<string, string>;
    return applyHeaders(NextResponse.json({ entries }), noStoreHeaders());
  } catch {
    return NextResponse.json({ error: "Failed to load content" }, { status: 500 });
  }
}
