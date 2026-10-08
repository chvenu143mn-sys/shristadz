import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

// Fresh per-link open counter for the trust signal. Deliberately uncached
// (no-store) so reopening a product sheet/page always shows the latest count
// right after a click — the full detail payload is cached, this is not.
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

  const { data, error } = await supabase
    .from("ProductLink")
    .select("clickCount")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    return NextResponse.json({ error: "Failed to load clicks" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return NextResponse.json(
    { clickCount: (data as { clickCount?: number }).clickCount ?? 0 },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
