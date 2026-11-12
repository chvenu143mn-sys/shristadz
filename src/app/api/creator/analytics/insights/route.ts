import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canViewAnalytics } from "@/lib/entitlements";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { resolveRange } from "@/lib/analytics/range";

export async function GET(request: NextRequest) {
  const [lim, supabase] = await Promise.all([
    rateLimit({ key: `creator-insights:${ipKey(request)}`, limit: 60, windowMs: 60_000 }),
    createClient(),
  ]);
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!(await canViewAnalytics(user.id))) {
    return NextResponse.json({ error: "Analytics requires a paid plan" }, { status: 403 });
  }

  const rangeId = new URL(request.url).searchParams.get("range") ?? "d30";
  const range = resolveRange(rangeId);
  if (!range) return NextResponse.json({ error: "Bad range" }, { status: 400 });

  const { data, error } = await supabase.rpc("creator_insights", {
    p_user_id: user.id,
    p_days: range.days,
  });
  if (error) {
    console.error("[creator insights]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }

  return NextResponse.json(
    { insights: data },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
