import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const { id: pilotId } = await params;
  const admin = createAdminClient();

  const { data: pilot } = await admin.from("brand_pilots").select("id").eq("id", pilotId).maybeSingle();
  if (!pilot) return NextResponse.json({ error: "Pilot not found" }, { status: 404 });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const productId = String(body.productId ?? "").trim();
  const productName = String(body.productName ?? body.product_name ?? "").trim();
  const productUrl = String(body.productUrl ?? body.product_url ?? "").trim().slice(0, 2048);
  const notes = body.notes ? String(body.notes).trim().slice(0, 500) : null;

  let finalName = productName;
  let finalUrl: string | null = productUrl || null;

  if (productId) {
    const { data: link } = await admin.from("ProductLink").select("id, title, url").eq("id", productId).maybeSingle();
    if (link) {
      finalName = link.title ?? productId;
      finalUrl = (link as any).url ?? finalUrl;
    } else {
      const { data: prod } = await admin.from("Product").select("id, title, canonicalUrl").eq("id", productId).maybeSingle();
      if (prod) {
        finalName = (prod as any).title ?? productId;
        finalUrl = (prod as any).canonicalUrl ?? finalUrl;
      } else if (!finalName) {
        finalName = productId;
      }
    }
  }

  if (!finalName) return NextResponse.json({ error: "productId or productName is required" }, { status: 400 });

  const newId = `bpp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await admin
    .from("brand_pilot_products")
    .insert({ id: newId, pilot_id: pilotId, product_name: finalName, product_url: finalUrl, notes })
    .select("id")
    .single();

  if (error) {
    console.error("add pilot product error", error);
    return NextResponse.json({ error: "Failed to add product" }, { status: 500 });
  }

  await logAdminAction({
    action: "brand_pilot.product.add",
    resourceType: "brand_pilot_products",
    resourceId: data.id,
    after: { pilotId, productName: finalName },
    request,
  });

  return NextResponse.json({ id: data.id }, { status: 201 });
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const { id: pilotId } = await params;
  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId required" }, { status: 400 });
  const admin = createAdminClient();
  const { error } = await admin.from("brand_pilot_products").delete().eq("id", productId).eq("pilot_id", pilotId);
  if (error) return NextResponse.json({ error: "Failed to remove product" }, { status: 500 });
  await logAdminAction({
    action: "brand_pilot.product.remove",
    resourceType: "brand_pilot_products",
    resourceId: productId,
    request,
  });
  return NextResponse.json({ ok: true });
}
