import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600, varyCookie: true });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [limit, supabase, { id }] = await Promise.all([
    rateLimit({ key: `product:ip:${ipKey(request)}`, limit: 120, windowMs: 60_000 }),
    createClient(),
    params,
  ]);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("get_product_detail", { p_product_id: id });
  if (error) {
    console.error("Product detail error:", error);
    return NextResponse.json({ error: "Failed to load product" }, { status: 500 });
  }
  const productDetail = data as { product?: unknown } | null;
  if (!productDetail?.product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return applyHeaders(NextResponse.json(data), CACHE);
}