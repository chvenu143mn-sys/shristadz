import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isAllowedProductUrl } from "@/lib/product-url";
import { isValidGuid } from "@/lib/validate";
import { visitIdFrom, withVisitCookie } from "@/lib/visit-id";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const rl = await rateLimit({ key: `outbound:v:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const { id } = await params;
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: link } = await admin
    .from("ProductLink")
    .select("id, url, videoId")
    .eq("id", id)
    .maybeSingle();
  if (!link || !isAllowedProductUrl(link.url)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (link.videoId) {
    // Status alone is not visibility: a private account, a followers-only
    // audience or an audience-narrowed video must not be reachable through its
    // product links. Ask the same predicate every feed/detail RPC uses, first as
    // an anonymous viewer (the common case costs one RPC), then as the signed-in
    // viewer only when the anonymous answer is no.
    const { data: video } = await admin
      .from("Video")
      .select("id, status, deletedAt, creatorId, audience")
      .eq("id", link.videoId)
      .maybeSingle();
    if (!video) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { data: visibleAnon } = await admin.rpc("video_visibility_ok", {
      p_video: video,
      p_viewer_id: null,
    });
    if (visibleAnon !== true) {
      const viewer = await getCurrentUser().catch(() => null);
      if (!viewer) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const { data: visibleViewer } = await admin.rpc("video_visibility_ok", {
        p_video: video,
        p_viewer_id: viewer.id,
      });
      if (visibleViewer !== true) return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const sid = visitIdFrom(request);
  const res = NextResponse.redirect(link.url, { status: 302 });
  withVisitCookie(res, sid);
  try {
    await admin.rpc("record_events_batch_trusted", {
      p_events: [{ type: "store_click", targetId: id, at: Date.now(), meta: { sid, via: "r/v" } }],
      p_viewer_id: null as unknown as string,
    });
  } catch {
    // Attribution must never block the redirect.
  }
  return res;
}
