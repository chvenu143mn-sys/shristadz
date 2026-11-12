import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string; slotId: string }> };

// `DealSlot.id` is text NOT NULL in the DB but the generated types omit it
// from the Row shape, so the row is addressed by path param and only the
// typed columns are selected.
type SlotRow = {
  brandId: string;
  categoryId: string;
  status: string;
};

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id, slotId } = await params;

    const admin = createAdminClient();

    // The generated types omit `DealSlot.id` (text NOT NULL, no default), so
    // the builder is bridged to filter on it.
    const slotQuery = admin.from("DealSlot") as any;
    const { data: slotData, error: slotErr } = await slotQuery
      .select('"brandId", "categoryId", status')
      .eq("id", slotId)
      .maybeSingle();
    if (slotErr) throw slotErr;
    const slot = slotData as SlotRow | null;
    if (!slot) return adminError(request, "Slot not found", 404);
    if (slot.categoryId !== id) {
      return adminError(request, "Slot does not belong to this category", 400);
    }
    if (slot.status !== "RESERVED") {
      return adminError(request, "Only reserved slots can be released", 400);
    }

    const { data: category, error: catErr } = await admin
      .from("DealCategory")
      .select("slug")
      .eq("id", id)
      .maybeSingle();
    if (catErr) throw catErr;
    if (!category) return adminError(request, "Category not found", 404);

    // Same RPC the main app uses in src/lib/entitlements.ts releaseDealSlot()
    // (p_user_id = brand id, p_category_slug = category slug).
    const { error } = await admin.rpc("release_deal_post", {
      p_user_id: slot.brandId,
      p_category_slug: category.slug,
    });
    if (error) throw error;

    await logAdminAction({
      action: "deal_slot.release",
      resourceType: "DealSlot",
      resourceId: slotId,
      before: { status: slot.status, brandId: slot.brandId, categoryId: slot.categoryId },
      after: { status: "AVAILABLE" },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin deal slot release error:", error);
    return adminError(request, "Failed to release slot", 500);
  }
}
