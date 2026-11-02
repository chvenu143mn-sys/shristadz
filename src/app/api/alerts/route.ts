import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

type AlertRow = {
  id: number | string;
  product_link_id: string;
  target_price: string | null;
  created_at: string;
  ProductLink?: { id: string; title: string | null; price: string | null; imageUrl: string | null } | unknown[] | null;
};

function mapAlert(row: AlertRow) {
  const link = Array.isArray(row.ProductLink) ? (row.ProductLink[0] ?? null) : (row.ProductLink ?? null);
  return {
    id: String(row.id),
    productId: row.product_link_id,
    targetPrice: row.target_price,
    createdAt: row.created_at,
    ProductLink: link,
  };
}

function isMissingColumn(error: { message?: string; code?: string }): boolean {
  const msg = String(error.message ?? "");
  const code = error.code;
  return (
    code === "PGRST204" ||
    code === "42703" ||
    code === "42P01" ||
    msg.includes("Could not find the") ||
    msg.includes("does not exist")
  );
}

export async function GET(request: NextRequest) {
  const lim = await rateLimit({ key: `alerts:get:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!lim.ok) return rateLimitedResponse(lim.retryAfterMs ?? 60_000);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("saved_product_alerts")
    .select("id, product_link_id, target_price, created_at, ProductLink(id, title, price, imageUrl)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    if (isMissingColumn(error)) return NextResponse.json({ alerts: [] });
    console.error("alerts GET", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  return NextResponse.json({ alerts: ((data ?? []) as AlertRow[]).map(mapAlert) });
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
    .insert({ user_id: user.id, product_link_id: productId, alert_type: "price_drop", target_price: targetPrice })
    .select("id, product_link_id, target_price, created_at")
    .single();

  if (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505") {
      const { data: existing, error: selError } = await supabase
        .from("saved_product_alerts")
        .select("id, product_link_id, target_price, created_at")
        .eq("user_id", user.id)
        .eq("product_link_id", productId)
        .eq("alert_type", "price_drop")
        .maybeSingle();
      if (!selError && existing) {
        return NextResponse.json({ alert: mapAlert(existing as AlertRow) }, { status: 200 });
      }
      console.error("alerts POST dup-lookup", selError);
      return NextResponse.json({ error: "Failed" }, { status: 500 });
    }
    if (isMissingColumn(error)) {
      return NextResponse.json(
        { alert: { id: `tmp-${Date.now()}`, productId, targetPrice, createdAt: new Date().toISOString() }, persisted: false },
        { status: 202 }
      );
    }
    if (code === "23503") {
      return NextResponse.json({ error: "Unknown product" }, { status: 400 });
    }
    console.error("alerts POST", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
  return NextResponse.json({ alert: mapAlert(data as AlertRow) }, { status: 201 });
}
