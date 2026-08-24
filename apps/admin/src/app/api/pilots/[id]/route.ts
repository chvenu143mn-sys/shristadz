import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const VALID = new Set(["APPLIED", "APPROVED", "ACTIVE", "COMPLETED", "REJECTED"]);

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const admin = createAdminClient();
  const { data: pilot, error } = await admin
    .from("brand_pilots")
    .select("id, brand_user_id, brand_name, status, notes, createdAt, updatedAt")
    .eq("id", id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Failed to fetch pilot" }, { status: 500 });
  if (!pilot) return NextResponse.json({ error: "Pilot not found" }, { status: 404 });

  const { data: products } = await admin
    .from("brand_pilot_products")
    .select("id, pilot_id, product_name, product_url, notes, createdAt")
    .eq("pilot_id", id)
    .order("createdAt", { ascending: false });

  return NextResponse.json({ pilot, products: products ?? [] });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const admin = createAdminClient();
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const status = String(body.status ?? "").toUpperCase();
  if (!VALID.has(status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });

  const { data: before } = await admin.from("brand_pilots").select("status").eq("id", id).maybeSingle();
  const { error } = await admin.from("brand_pilots").update({ status, updatedAt: new Date().toISOString() }).eq("id", id);
  if (error) return NextResponse.json({ error: "Failed to update pilot" }, { status: 500 });

  await logAdminAction({
    action: "brand_pilot.status.update",
    resourceType: "brand_pilots",
    resourceId: id,
    before: { status: before?.status },
    after: { status },
    request,
  });
  return NextResponse.json({ ok: true });
}
