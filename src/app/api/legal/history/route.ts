import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { rateLimitForCaller, rateLimitedResponse } from "@/lib/rate-limit";
import { clampInt, clampOffset } from "@/lib/validate";
import { getMyLegalHistory } from "@/lib/legal";

// Deep offsets are a scan, not pagination: the history view pages in the tens.
const MAX_OFFSET = 10_000;

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const rl = await rateLimitForCaller(request, "legal-history", { limit: 30, windowMs: 60_000 }, user.id);
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const supabase = await createClient();

    const url = new URL(request.url);
    const limit = clampInt(url.searchParams.get("limit"), 50, 1, 200);
    const offset = clampOffset(url.searchParams.get("offset"), 0, MAX_OFFSET);

    const result = await getMyLegalHistory(supabase, { limit, offset });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return jsonError("Unauthorized", 401);
    }
    console.error("Legal history API error:", error);
    return jsonError("Failed to load legal history", 500);
  }
}
