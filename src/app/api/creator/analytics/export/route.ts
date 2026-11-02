import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canViewAnalytics } from "@/lib/entitlements";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import type { RpcCreatorRaw } from "@/lib/analytics/derive";
import { buildAnalyticsPayload } from "@/lib/analytics/payload";
import { resolveRange } from "@/lib/analytics/range";
import { analyticsToCsv } from "@/lib/analytics/csv";

export async function GET(request: NextRequest) {
  // The rate-limit store and the cookie-bound client are independent  -  one
  // network phase instead of two (PERF-020).
  const [lim, supabase] = await Promise.all([
    rateLimit({
      key: `creator-analytics-export:${ipKey(request)}`,
      limit: 10,
      windowMs: 60_000,
    }),
    createClient(),
  ]);
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!(await canViewAnalytics(user.id))) {
    return NextResponse.json(
      {
        error: "Analytics requires a paid plan",
        code: "PLAN_REQUIRED",
        upgrade: "/settings/billing",
      },
      { status: 403 }
    );
  }

  const rangeId = new URL(request.url).searchParams.get("range") ?? "d30";
  const range = resolveRange(rangeId);
  if (!range) return NextResponse.json({ error: "Bad range" }, { status: 400 });

  const { data, error } = await supabase.rpc("get_creator_analytics", {
    p_days: range.days,
    p_from: new Date(range.from).toISOString(),
    p_to: new Date(range.to).toISOString(),
  });
  if (error) {
    console.error("[creator analytics export]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const csv = analyticsToCsv(buildAnalyticsPayload(data as RpcCreatorRaw, range));
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="getnayi-analytics-${range.id}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store, private",
    },
  });
}
