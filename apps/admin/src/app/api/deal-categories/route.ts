import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const NAME_RE = /^[\s\S]{1,100}$/;
const SLUG_RE = /^[a-z0-9-]{1,50}$/;

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    
    const { searchParams } = new URL(request.url);
    const includeSlots = searchParams.get("includeSlots") === "true";
    
    let query = admin.from("DealCategory").select("*");
    const { data: categories, error } = await query.order("name", { ascending: true });
    
    if (error) throw error;
    
    let rows = (categories ?? []).map((c: any) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description as string | null,
      slotCount: c.slotCount,
      isActive: c.isActive,
      createdAt: c.createdAt,
    }));

    // Include slot stats if requested
    if (includeSlots && rows.length > 0) {
      const slotData = await admin
        .from("DealSlot")
        .select("categoryId, status, brandId")
        .in("categoryId", rows.map((r: any) => r.id));
      
      const slotStats: Record<string, { used: number }> = {};
      for (const slot of slotData.data ?? []) {
        const catId = slot.categoryId;
        if (!slotStats[catId]) slotStats[catId] = { used: 0 };
        if (slot.status === "USED") slotStats[catId].used += 1;
      }
      
      rows = rows.map((r: any) => ({
        ...r,
        usedSlots: slotStats[r.id]?.used ?? 0,
        availableSlots: r.slotCount - (slotStats[r.id]?.used ?? 0),
      }));
    }

    return NextResponse.json({ categories: rows });
  } catch (error) {
    console.error("Admin deal categories API error:", error);
    return adminError(request, "Failed to fetch categories", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const description = typeof body?.description === "string" ? body.description.trim() : null;
    const slotCount = typeof body?.slotCount === "number" ? Math.max(0, Math.floor(body.slotCount)) : 0;

    if (!NAME_RE.test(name) || name.length === 0) {
      return adminError(request, "Name is required (max 100 characters)", 400);
    }
    if (!SLUG_RE.test(slug)) {
      return adminError(request, "Slug must be lowercase letters, numbers, and hyphens (1-50 chars)", 400);
    }

    const admin = createAdminClient();
    
    // Check slug is unique
    const { data: existing } = await admin.from("DealCategory").select("id").eq("slug", slug).maybeSingle();
    if (existing) {
      return adminError(request, `A category with slug "${slug}" already exists`, 400);
    }

    const { data: inserted, error: insertErr } = await admin
      .from("DealCategory")
      .insert({
        id: crypto.randomUUID(),
        name,
        slug,
        description,
        slotCount,
        isActive: true,
      })
      .select("id, name, slug, description, slotCount, isActive, createdAt")
      .maybeSingle();
    
    if (insertErr) throw insertErr;

    await logAdminAction({
      action: "deal_category.create",
      resourceType: "DealCategory",
      resourceId: inserted?.id,
      after: { name, slug, description, slotCount },
      request,
    });

    return NextResponse.json({ 
      ok: true, 
      category: { 
        ...inserted,
        usedSlots: 0,
        availableSlots: inserted?.slotCount ?? 0,
      }
    });
  } catch (error) {
    console.error("Admin deal category create error:", error);
    return adminError(request, "Failed to create category", 500);
  }
}