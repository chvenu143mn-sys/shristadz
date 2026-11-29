import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { DEALS, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { clampLimit, clampOffset } from "@/lib/validate";
import { mapDealCard } from "@/lib/deals";

export async function GET(request: NextRequest) {
  const [rl, supabase] = await Promise.all([
    rateLimit({ key: `deals:list:ip:${ipKey(request)}`, ...DEALS }),
    createClient(),
  ]);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEALS.windowMs);

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const q = searchParams.get("q");
  // A negative p_limit is not "no rows" in PostgREST but "the last N rows",
  // and an unbounded one asks for the whole table.
  const limit = clampLimit(searchParams.get("limit"), 50, 24);
  const offset = clampOffset(searchParams.get("offset"), 0, 5000);

  const { data, error } = await supabase.rpc("get_deals", {
    p_category: category && category.length <= 64 ? category : undefined,
    p_limit: limit,
    p_offset: offset,
    p_q: q && q.length <= 80 ? q : undefined,
  });

  if (error) {
    console.error("[deals] get_deals failed:", error.message);
    return jsonError("Failed to load deals", 500);
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const items = rows.map(mapDealCard);

  return NextResponse.json(
    { items, total: items.length },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
