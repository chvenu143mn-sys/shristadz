import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

// Fresh per-link open counter for the trust signal. Deliberately uncached
// (no-store) so reopening a product sheet/page always shows the latest count
// right after a click  -  the full detail payload is cached, this is not.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [limit, supabase, { id }] = await Promise.all([
    rateLimit({ key: `product-clicks:ip:${ipKey(request)}`, limit: 120, windowMs: 60_000 }),
    createClient(),
    params,
  ]);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
  }

  // One read serves both the visibility gate (videoId) and the final response
  // (clickCount)  -  the third round-trip re-read this same row by the same id.
  const { data: current, error: curErr } = await supabase
    .from("ProductLink")
    .select("id, videoId, clickCount")
    .eq("id", id)
    .maybeSingle();
  if (curErr) {
    return NextResponse.json({ error: "Failed to load clicks" }, { status: 500 });
  }
  if (!current) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  if (!current.videoId) {
    return NextResponse.json({ clickCount: 0 }, { headers: { "Cache-Control": "no-store, private" } });
  }

  // Check video_visibility_ok  -  pass the full Video row to the RPC.
  const { data: videoRow, error: videoErr } = await supabase
    .from("Video")
    .select("*")
    .eq("id", current.videoId)
    .maybeSingle();
  if (videoErr) {
    return NextResponse.json({ error: "Failed to load clicks" }, { status: 500 });
  }
  if (!videoRow) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  // video_visibility_ok takes p_viewer_id without a default but handles null
  // (anonymous) in its body  -  verified. The cast documents that.
  const { data: visible } = await supabase.rpc("video_visibility_ok", {
    p_video: videoRow,
    p_viewer_id: null as unknown as string,
  });
  if (!visible) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  return NextResponse.json(
    { clickCount: (current as { clickCount?: number }).clickCount ?? 0 },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
