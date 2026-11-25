import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isAllowedProductUrl } from "@/lib/product-url";
import { isValidGuid } from "@/lib/validate";
import { visitIdFrom, withVisitCookie } from "@/lib/visit-id";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const rl = await rateLimit({ key: `outbound:d:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const { id } = await params;
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: deal } = await admin
    .from("Deal")
    .select("id, url, status")
    .eq("id", id)
    .maybeSingle();
  if (!deal || deal.status !== "ACTIVE" || !isAllowedProductUrl(deal.url)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const sid = visitIdFrom(request);
  const res = NextResponse.redirect(deal.url, { status: 302 });
  withVisitCookie(res, sid);
  try {
    await admin.rpc("record_events_batch_trusted", {
      p_events: [{ type: "store_click", targetId: id, at: Date.now(), meta: { sid, via: "r/d" } }],
      p_viewer_id: null as unknown as string,
    });
  } catch {
    // Attribution must never block the redirect.
  }
  return res;
}
