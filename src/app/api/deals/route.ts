import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEALS, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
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
  const limit = Number.parseInt(searchParams.get("limit") ?? "24", 10);
  const offset = Number.parseInt(searchParams.get("offset") ?? "0", 10);

  const { data, error } = await supabase.rpc("get_deals", {
    p_category: category && category.length <= 64 ? category : null,
    p_limit: Number.isFinite(limit) ? limit : 24,
    p_offset: Number.isFinite(offset) ? offset : 0,
    p_q: q && q.length <= 80 ? q : null,
  });

  if (error) {
    console.error("[deals] get_deals failed:", error.message);
    return NextResponse.json({ error: "Failed to load deals" }, { status: 500 });
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const items = rows.map(mapDealCard);

  return NextResponse.json(
    { items, total: items.length },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}
