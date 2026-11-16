import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const BRAND_RANGES = { d7: 7, d30: 30, d90: 90 } as const;
type BrandRange = keyof typeof BRAND_RANGES;

export async function GET(request: NextRequest) {
  const [lim, supabase] = await Promise.all([
    rateLimit({
      key: `brand-dashboard:${ipKey(request)}`,
      limit: 60,
      windowMs: 60_000,
    }),
    createClient(),
  ]);
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile, error: profileErr } = await supabase
    .from("User")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  // The RPC guard accepts the brand owner OR an ADMIN; align the route with
  // the RPC so an admin viewing a brand's dashboard is not 403'd at the API.
  if (profileErr || !profile || (profile.role !== "BRAND" && profile.role !== "ADMIN")) {
    return NextResponse.json({ error: "Brand access required" }, { status: 403 });
  }

  const rangeId = new URL(request.url).searchParams.get("range") ?? "d30";
  const days = BRAND_RANGES[rangeId as BrandRange];
  if (!days) return NextResponse.json({ error: "Bad range" }, { status: 400 });

  const pSince = new Date(Date.now() - days * 86_400_000).toISOString();

  const { data, error } = await supabase.rpc("brand_dashboard_stats", {
    p_user_id: user.id,
    p_since: pSince,
  });
  if (error) {
    console.error("[brand dashboard]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(
    { dashboard: data, range: rangeId },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
