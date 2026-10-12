import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/session";
import { DEAL_TAP, ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [rl, supabase, { id }] = await Promise.all([
    rateLimit({ key: `deals:tap:ip:${ipKey(request)}`, ...DEAL_TAP }),
    createClient(),
    params,
  ]);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? DEAL_TAP.windowMs);

  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid deal id" }, { status: 400 });
  }

  // Attempt optional authentication: if the caller is logged in, include their
  // user ID in the rate-limit key for finer-grained attribution. Unauthenticated
  // taps are still allowed but rate-limited per IP as a backstop.
  const currentUser = await getCurrentUser().catch(() => null);
  if (currentUser) {
    const userRl = await rateLimit({ key: `deals:tap:user:${currentUser.id}`, ...DEAL_TAP });
    if (!userRl.ok) return rateLimitedResponse(userRl.retryAfterMs ?? DEAL_TAP.windowMs);
  }

  // record_deal_event is service_role-only (SEC-006): the app-layer DEAL_TAP
  // limit above is the throttle, and the anon key must not be able to skip it
  // by calling the RPC directly.
  const { data, error } = await createAdminClient().rpc("record_deal_event", {
    p_deal_id: id,
    p_kind: "tap",
  });

  if (error) {
    console.error("[deals] tap failed:", error.message);
    return NextResponse.json({ error: "Failed to record tap" }, { status: 500 });
  }
  if (data !== true) {
    return NextResponse.json({ error: "Deal not found" }, { status: 404 });
  }

  const { data: row } = await supabase
    .from("Deal")
    .select('"tapCount"')
    .eq("id", id)
    .maybeSingle();

  return NextResponse.json(
    { ok: true, tapCount: (row as { tapCount?: number } | null)?.tapCount ?? 0 },
    { headers: { "Cache-Control": "no-store" } }
  );
}
