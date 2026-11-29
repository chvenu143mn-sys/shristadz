import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canViewAnalytics } from "@/lib/entitlements";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { groupRare } from "@/lib/analytics/threshold";

type SourceRow = { source: string; views: number };
type ChannelRow = { channel: string; shares: number };

/** Privacy floor (<5 folded into Other) for the creator-facing breakdowns. */
function thresholdSources(rows: SourceRow[]): SourceRow[] {
  return groupRare(
    rows.map((r) => ({ source: r.source, value: r.views })),
    "source",
    [],
    5
  ).map((r) => ({ source: r.label, views: r.value }));
}

function thresholdChannels(rows: ChannelRow[]): ChannelRow[] {
  return groupRare(
    rows.map((r) => ({ channel: r.channel, value: r.shares })),
    "channel",
    [],
    5
  ).map((r) => ({ channel: r.label, shares: r.value }));
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // The rate-limit store and the cookie-bound client are independent  -  one
    // network phase instead of two (PERF-020).
    const [lim, supabase] = await Promise.all([
      rateLimit({ key: `creator-analytics:${ipKey(request)}`, limit: 60, windowMs: 60_000 }),
      createClient(),
    ]);
    if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Analytics is a paid entitlement. Enforced server-side from the user's own
    // subscription row  -  the client cannot influence this. Ownership is enforced
    // separately inside get_video_analytics() (creatorId = auth.uid()).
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

    const { id } = await params;
    const { data, error } = await supabase.rpc("get_video_analytics", { p_video_id: id });
    if (error) {
      console.error("[creator analytics]", error);
      return NextResponse.json({ error: "Failed" }, { status: 500 });
    }
    if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const analytics = data as Record<string, unknown>;
    if (Array.isArray(analytics["sources"])) {
      analytics["sources"] = thresholdSources(analytics["sources"] as SourceRow[]);
    }
    if (Array.isArray(analytics["shareChannels"])) {
      analytics["shareChannels"] = thresholdChannels(analytics["shareChannels"] as ChannelRow[]);
    }
    return NextResponse.json(
      { analytics },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  } catch (error) {
    console.error("[creator analytics] unhandled:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
