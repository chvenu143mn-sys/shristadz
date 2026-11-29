import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const BRAND_RANGES = { d7: 7, d30: 30, d90: 90 } as const;
type BrandRange = keyof typeof BRAND_RANGES;

export async function GET(request: NextRequest) {
  try {
    const [lim, supabase] = await Promise.all([
      rateLimit({ key: `brand-deals-analytics:${ipKey(request)}`, limit: 60, windowMs: 60_000 }),
      createClient(),
    ]);
    if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: profile } = await supabase.from("User").select("role").eq("id", user.id).maybeSingle();
    if (!profile || profile.role !== "BRAND") {
      return NextResponse.json({ error: "Brand access required" }, { status: 403 });
    }

    const rangeId = new URL(request.url).searchParams.get("range") ?? "d30";
    const days = BRAND_RANGES[rangeId as BrandRange];
    if (!days) return NextResponse.json({ error: "Bad range" }, { status: 400 });

    const { data, error } = await supabase.rpc("brand_deal_stats", {
      p_user_id: user.id,
      p_since: new Date(Date.now() - days * 86_400_000).toISOString(),
    });
    if (error) {
      console.error("[brand deals analytics]", error);
      return NextResponse.json({ error: "Failed" }, { status: 500 });
    }

    return NextResponse.json(
      { deals: data, range: rangeId },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  } catch (error) {
    console.error("[brand deals analytics] unhandled:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
