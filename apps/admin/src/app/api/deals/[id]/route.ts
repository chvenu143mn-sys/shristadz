import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { dealTransitionOk, isInSet, DEAL_STATUSES, isAllowedProductUrl, normalizeText } from "@/lib/validate";
import { dealStatusAlert, notifyUser } from "@/lib/notify";
import type { Database } from "@/types/database.types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;
    const { data, error } = await admin
      .from("Deal")
      .select(`
        *, brand:User!Deal_brandId_fkey(id, name, username),
        products:ProductLink(id, title, url, "dealId")
      `)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return adminError(request, "Deal not found", 404);
    return NextResponse.json({ deal: data });
  } catch (error) {
    console.error("Admin deal detail error:", error);
    return adminError(request, "Failed to fetch deal", 500);
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    const { data: before } = await admin.from("Deal").select("id, status, title, url").eq("id", id).maybeSingle();
    if (!before) return adminError(request, "Deal not found", 404);

    const patch: Database["public"]["Tables"]["Deal"]["Update"] = { updatedAt: new Date().toISOString() };
    if (typeof body.title === "string") patch.title = normalizeText(body.title).slice(0, 80);
    if (typeof body.description === "string") patch.description = body.description.slice(0, 500);
    if (typeof body.url === "string") {
      if (!isAllowedProductUrl(body.url)) {
        return adminError(request, "Deal url must be an approved store link", 400);
      }
      patch.url = body.url;
    }
    if (typeof body.endsAt === "string" || body.endsAt === null) patch.endsAt = body.endsAt;
    if (typeof body.categoryId === "string" || body.categoryId === null) patch.categoryId = body.categoryId;
    if (typeof body.couponCode === "string" || body.couponCode === null) patch.couponCode = body.couponCode;

    const nextStatus = typeof body.status === "string" && isInSet(body.status, DEAL_STATUSES)
      ? body.status.toUpperCase()
      : null;

    if (nextStatus && nextStatus !== before.status) {
      if (!dealTransitionOk(before.status, nextStatus)) {
        return adminError(request, "Invalid status transition", 400);
      }
      if (nextStatus === "ACTIVE" && typeof patch.endsAt === "string" && patch.endsAt !== null) {
        if (Date.parse(patch.endsAt) <= Date.now()) {
          return adminError(request, "Re-extend endsAt before reactivating", 400);
        }
      }
      patch.status = nextStatus;
    }

    const { data: updated, error } = await admin
      .from("Deal")
      .update(patch)
      .eq("id", id)
      .select("id, status, title, \"brandId\"")
      .single();
    if (error) throw error;

    await logAdminAction({
      action: nextStatus && nextStatus !== before.status ? "deal.status.update" : "deal.update",
      resourceType: "Deal",
      resourceId: id,
      before,
      after: patch,
      request,
    });

    if (patch.status) {
      const alert = dealStatusAlert(patch.status as string, updated.title);
      if (alert) {
        await notifyUser({
          userId: updated.brandId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data: { kind: "deal", dealId: id, status: patch.status },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin deal update error:", error);
    return adminError(request, "Failed to update deal", 500);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;

    const { data: before } = await admin.from("Deal").select("id, status, title").eq("id", id).maybeSingle();
    if (!before) return adminError(request, "Deal not found", 404);
    if (before.status !== "DRAFT") {
      return adminError(request, "Only draft deals can be deleted  -  archive instead", 400);
    }

    const { error } = await admin.from("Deal").delete().eq("id", id);
    if (error) throw error;

    await logAdminAction({
      action: "deal.delete",
      resourceType: "Deal",
      resourceId: id,
      before,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin deal delete error:", error);
    return adminError(request, "Failed to delete deal", 500);
  }
}
