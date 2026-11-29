import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";
import { escapeIlike, clampInt, clampLimit } from "@/lib/validate";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status");
  const page = clampInt(searchParams.get("page"), 1);
  const limit = clampLimit(searchParams.get("limit"), 100, 50);
  const from = (page - 1) * limit;

  let query = admin
    .from("brand_pilots")
    .select("id, brand_user_id, brand_name, status, notes, createdAt, updatedAt", { count: "exact" })
    .order("createdAt", { ascending: false })
    .range(from, from + limit - 1);

  if (status && status !== "all") query = query.eq("status", status.toUpperCase());

  if (q) {
    const term = escapeIlike(q);
    const ors = [`brand_name.ilike.%${term}%`];
    // A pasted pilot id is an exact uuid match; partial-id search now covers
    // one page at a time only, which is the price of a bounded read.
    if (UUID_RE.test(q)) ors.push(`id.eq.${q}`);
    query = query.or(ors.join(","));
  }

  const { data: pilots, error, count } = await query;
  if (error) {
    console.error("pilots list error", error);
    return adminError(request, "Failed to fetch pilots", 500);
  }

  const ids = (pilots ?? []).map((p: any) => p.id);
  let counts: Record<string, number> = {};
  if (ids.length > 0) {
    const { data: products } = await admin
      .from("brand_pilot_products")
      .select("pilot_id")
      .in("pilot_id", ids);
    for (const r of (products ?? []) as any[]) {
      counts[r.pilot_id] = (counts[r.pilot_id] ?? 0) + 1;
    }
  }

  const rows = (pilots ?? []).map((p: any) => ({
    id: p.id,
    brandName: p.brand_name,
    brandUserId: p.brand_user_id,
    status: p.status,
    notes: p.notes,
    productCount: counts[p.id] ?? 0,
    createdAt: p.createdAt ? new Date(p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
    createdAtRaw: p.createdAt,
  }));

  return NextResponse.json({ pilots: rows, total: count ?? rows.length, page, limit });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  try {
    const body = await request.json();
    const brandUserId = String(body.brandUserId ?? body.brand_user_id ?? "").trim();
    const brandName = String(body.brandName ?? body.brand_name ?? "").trim();
    const notes = body.notes ? String(body.notes).trim().slice(0, 500) : null;
    if (!brandUserId || !brandName) {
      return adminError(request, "brandUserId and brandName are required", 400);
    }
    const id = `pilot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const { data, error } = await admin
      .from("brand_pilots")
      .insert({ id, brand_user_id: brandUserId, brand_name: brandName, status: "APPLIED", notes })
      .select("id")
      .single();
    if (error) throw error;
    await logAdminAction({
      action: "brand_pilot.create",
      resourceType: "brand_pilots",
      resourceId: data.id,
      after: { brandName, brandUserId },
      request,
    });
    return NextResponse.json({ id: data.id }, { status: 201 });
  } catch (e) {
    console.error("pilots create error", e);
    return adminError(request, "Failed to create pilot", 500);
  }
}
