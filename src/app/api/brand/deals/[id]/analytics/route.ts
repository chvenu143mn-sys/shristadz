import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const BRAND_RANGES = { d7: 7, d30: 30, d90: 90, all: 0 } as const;
type BrandRange = keyof typeof BRAND_RANGES;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const [lim, supabase] = await Promise.all([
      rateLimit({ key: `brand-deal-analytics:${ipKey(request)}`, limit: 60, windowMs: 60_000 }),
      createClient(),
    ]);
    if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rangeId = new URL(request.url).searchParams.get("range") ?? "d30";
    const days = BRAND_RANGES[rangeId as BrandRange];
    if (days === undefined) return NextResponse.json({ error: "Bad range" }, { status: 400 });

    const { id } = await params;

    const { data: deal, error: dealErr } = await supabase
      .from("Deal")
      .select('id, title, status, "createdAt", "startsAt", "endsAt", "brandId"')
      .eq("id", id)
      .maybeSingle();
    if (dealErr) {
      console.error("[brand deal analytics] deal lookup failed:", dealErr);
      return NextResponse.json({ error: "Failed" }, { status: 500 });
    }
    if (!deal) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    if (deal.brandId !== user.id) {
      const { data: profile } = await supabase.from("User").select("role").eq("id", user.id).maybeSingle();
      if (!profile || profile.role !== "ADMIN") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const { data, error } = await supabase.rpc("brand_deal_stats", {
      p_user_id: deal.brandId,
      p_since: days > 0 ? new Date(Date.now() - days * 86_400_000).toISOString() : new Date(0).toISOString(),
    });
    if (error) {
      console.error("[brand deal analytics]", error);
      return NextResponse.json({ error: "Failed" }, { status: 500 });
    }

    const stats = (data as { deals?: unknown[] } | null)?.deals ?? [];
    const entry = (stats as Array<Record<string, unknown>>).find((d) => d.deal_id === id) ?? null;

    return NextResponse.json(
      { deal, stats: entry, range: rangeId },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  } catch (error) {
    console.error("[brand deal analytics] unhandled:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
