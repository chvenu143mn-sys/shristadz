import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const VALID = new Set(["APPLIED", "APPROVED", "ACTIVE", "COMPLETED", "REJECTED"]);

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const admin = createAdminClient();
  const { data: pilot, error } = await admin
    .from("brand_pilots")
    .select("id, brand_user_id, brand_name, status, notes, createdAt, updatedAt")
    .eq("id", id)
    .maybeSingle();
  if (error) return adminError(request, "Failed to fetch pilot", 500);
  if (!pilot) return adminError(request, "Pilot not found", 404);

  const { data: products } = await admin
    .from("brand_pilot_products")
    .select("id, pilot_id, product_name, product_url, notes, createdAt")
    .eq("pilot_id", id)
    .order("createdAt", { ascending: false });

  return NextResponse.json({ pilot, products: products ?? [] });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const admin = createAdminClient();
  let body: any;
  try {
    body = await request.json();
  } catch {
    return adminError(request, "Invalid JSON", 400);
  }
  const status = String(body.status ?? "").toUpperCase();
  if (!VALID.has(status)) return adminError(request, "Invalid status", 400);

  const { data: before } = await admin.from("brand_pilots").select("status").eq("id", id).maybeSingle();
  const { error } = await admin.from("brand_pilots").update({ status, updatedAt: new Date().toISOString() }).eq("id", id);
  if (error) return adminError(request, "Failed to update pilot", 500);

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
