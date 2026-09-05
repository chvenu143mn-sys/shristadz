import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const lim = await rateLimit({ key: `alerts:get:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("saved_product_alerts")
    .select("id, productId, targetPrice, createdAt, ProductLink(id, title, price, imageUrl)")
    .eq("userId", user.id)
    .order("createdAt", { ascending: false })
    .limit(50);

  if (error) {
    const msg = String(error.message ?? "");
    if (msg.includes("does not exist") || (error as unknown as { code?: string }).code === "42P01") {
      return NextResponse.json({ alerts: [] });
    }
    console.error("alerts GET", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  return NextResponse.json({ alerts: data ?? [] });
}

export async function POST(request: NextRequest) {
  const lim = await rateLimit({ key: `alerts:post:${ipKey(request)}`, limit: 20, windowMs: 60_000 });
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { productId?: string; targetPrice?: string | number };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid body" }, { status: 400 }); }
  const productId = String(body.productId ?? "").trim();
  if (!productId) return NextResponse.json({ error: "productId required" }, { status: 400 });
  const targetPrice = body.targetPrice != null ? String(body.targetPrice) : null;

  const { data, error } = await supabase
    .from("saved_product_alerts")
    .insert({ productId, userId: user.id, targetPrice })
    .select("id, productId, targetPrice, createdAt")
    .single();

  if (error) {
    const msg = String(error.message ?? "");
    if (msg.includes("does not exist") || (error as unknown as { code?: string }).code === "42P01") {
      return NextResponse.json(
        { alert: { id: `tmp-${Date.now()}`, productId, targetPrice, createdAt: new Date().toISOString() }, persisted: false },
        { status: 202 }
      );
    }
    console.error("alerts POST", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  return NextResponse.json({ alert: data }, { status: 201 });
}
