import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canViewAnalytics } from "@/lib/entitlements";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const lim = await rateLimit({ key: `creator-analytics:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Analytics is a paid entitlement. Enforced server-side from the user's own
  // subscription row — the client cannot influence this. Ownership is enforced
  // separately inside get_video_analytics() (creatorId = auth.uid()).
  if (!(await canViewAnalytics(user.id))) {
    return NextResponse.json(
      {
        error: "Analytics is a Creator Pro feature",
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
  return NextResponse.json(
    { analytics: data },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
