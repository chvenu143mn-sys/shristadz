import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

const NAME_RE = /^[\s\S]{1,100}$/;
const SLUG_RE = /^[a-z0-9-]{1,50}$/;

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const url = new URL(request.url);
    const id = url.pathname.split("/")[4];
    
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : undefined;
    const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : undefined;
    const description = typeof body?.description === "string" ? body.description.trim() : undefined;
    const slotCount = typeof body?.slotCount === "number" ? Math.max(0, Math.floor(body.slotCount)) : undefined;
    const isActive = typeof body?.isActive === "boolean" ? body.isActive : undefined;

    const admin = createAdminClient();
    
    // Get current state
    const { data: before, error: fetchErr } = await admin
      .from("DealCategory")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    
    if (fetchErr || !before) {
      return adminError(request, "Category not found", 404);
    }

    // Check slug uniqueness if being changed
    if (slug && slug !== before.slug) {
      if (!SLUG_RE.test(slug)) {
        return adminError(request, "Slug must be lowercase letters, numbers, and hyphens (1-50 chars)", 400);
      }
      const { data: existing } = await admin.from("DealCategory").select("id").eq("slug", slug).neq("id", id).maybeSingle();
      if (existing) {
        return adminError(request, `A category with slug "${slug}" already exists`, 400);
      }
    }

    const update: Record<string, unknown> = {};
    if (name !== undefined) {
      if (!NAME_RE.test(name) || name.length === 0) {
        return adminError(request, "Name is required (max 100 characters)", 400);
      }
      update.name = name;
    }
    if (slug !== undefined) update.slug = slug;
    if (description !== undefined) update.description = description;
    if (slotCount !== undefined) update.slotCount = slotCount;
    if (isActive !== undefined) update.isActive = isActive;

    if (Object.keys(update).length === 0) {
      return adminError(request, "No changes provided", 400);
    }

    const { data: updated, error: updateErr } = await admin
      .from("DealCategory")
      .update(update as { name?: string; slug?: string; description?: string | null; slotCount?: number; isActive?: boolean })
      .eq("id", id)
      .select("*")
      .single();
    
    if (updateErr) throw updateErr;

    await logAdminAction({
      action: "deal_category.update",
      resourceType: "DealCategory",
      resourceId: id,
      before,
      after: updated,
      request,
    });

    const response = {
      ...updated,
      usedSlots: 0,
      availableSlots: updated.slotCount,
    };
    
    return NextResponse.json({ category: response });
  } catch (error) {
    console.error("Admin deal category update error:", error);
    return adminError(request, "Failed to update category", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const url = new URL(request.url);
    const id = url.pathname.split("/")[4];

    const admin = createAdminClient();
    
    // Get current state
    const { data: before, error: fetchErr } = await admin
      .from("DealCategory")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    
    if (fetchErr || !before) {
      return adminError(request, "Category not found", 404);
    }

    // Check if category is active with available slots
    if (before.isActive) {
      const { data: slots } = await admin
        .from("DealSlot")
        .select("status")
        .eq("categoryId", id)
        .eq("status", "AVAILABLE");
      
      if (slots && slots.length > 0) {
        return adminError(request, "Cannot delete active category with available slots. First deactivate or release slots.", 400);
      }
    }

    const { error: deleteErr } = await admin.from("DealCategory").delete().eq("id", id);
    if (deleteErr) throw deleteErr;

    await logAdminAction({
      action: "deal_category.delete",
      resourceType: "DealCategory",
      resourceId: id,
      before,
      after: null,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin deal category delete error:", error);
    return adminError(request, "Failed to delete category", 500);
  }
}

// Get brand slots for a category
export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const url = new URL(request.url);
    const id = url.pathname.split("/")[4];

    const admin = createAdminClient();
    
    // Get category
    const { data: category, error: catErr } = await admin
      .from("DealCategory")
      .select("id, name, slug, slotCount")
      .eq("id", id)
      .maybeSingle();
    
    if (catErr || !category) {
      return adminError(request, "Category not found", 404);
    }

    // Get slots with brand info
    const { data: slots, error: slotErr } = await admin
      .from("DealSlot")
      .select("id, brandId, status, reservedAt, usedAt, createdAt")
      .eq("categoryId", id)
      .order("status")
      .order("createdAt", { ascending: false });
    
    if (slotErr) throw slotErr;

    // Get brand names
    const brandIds = (slots ?? []).map((s: any) => s.brandId);
    let brandNames: Record<string, string> = {};
    if (brandIds.length > 0) {
      const { data: brands } = await admin
        .from("User")
        .select("id, name")
        .in("id", brandIds);
      
      brandNames = (brands ?? []).reduce((acc: Record<string, string>, b: any) => {
        acc[b.id] = b.name;
        return acc;
      }, {});
    }

    const resultSlots = (slots ?? []).map((s: any) => ({
      id: s.id,
      brandId: s.brandId,
      status: s.status,
      brandName: brandNames[s.brandId] || "Unknown",
      reservedAt: s.reservedAt,
      usedAt: s.usedAt,
      createdAt: s.createdAt,
    }));

    return NextResponse.json({ 
      category: { name: category.name, slug: category.slug, slotCount: category.slotCount },
      slots: resultSlots,
    });
  } catch (error) {
    console.error("Admin deal category slots error:", error);
    return adminError(request, "Failed to fetch slots", 500);
  }
}