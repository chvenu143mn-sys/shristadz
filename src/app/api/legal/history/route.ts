import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { clampInt, clampOffset } from "@/lib/validate";
import { getMyLegalHistory } from "@/lib/legal";

// Deep offsets are a scan, not pagination: the history view pages in the tens.
const MAX_OFFSET = 10_000;

export async function GET(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-history:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const url = new URL(request.url);
    const limit = clampInt(url.searchParams.get("limit"), 50, 1, 200);
    const offset = clampOffset(url.searchParams.get("offset"), 0, MAX_OFFSET);

    const result = await getMyLegalHistory(supabase, { limit, offset });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal history API error:", error);
    return NextResponse.json({ error: "Failed to load legal history" }, { status: 500 });
  }
}
