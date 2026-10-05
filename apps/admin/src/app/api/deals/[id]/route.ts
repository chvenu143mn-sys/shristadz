import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { dealTransitionOk, isInSet, DEAL_STATUSES, isAllowedProductUrl, normalizeText } from "@/lib/validate";
import { dealStatusAlert, notifyUser } from "@/lib/notify";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminOrResponse(request);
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
    if (!data) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    return NextResponse.json({ deal: data });
  } catch (error) {
    console.error("Admin deal detail error:", error);
    return NextResponse.json({ error: "Failed to fetch deal" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    const { data: before } = await admin.from("Deal").select("id, status, title, url").eq("id", id).maybeSingle();
    if (!before) return NextResponse.json({ error: "Deal not found" }, { status: 404 });

    const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (typeof body.title === "string") patch.title = normalizeText(body.title).slice(0, 80);
    if (typeof body.description === "string") patch.description = body.description.slice(0, 500);
    if (typeof body.url === "string") {
      if (!isAllowedProductUrl(body.url)) {
        return NextResponse.json({ error: "Deal url must be an approved store link" }, { status: 400 });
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
        return NextResponse.json({ error: "Invalid status transition" }, { status: 400 });
      }
      if (nextStatus === "ACTIVE" && typeof patch.endsAt === "string" && patch.endsAt !== null) {
        if (Date.parse(patch.endsAt) <= Date.now()) {
          return NextResponse.json({ error: "Re-extend endsAt before reactivating" }, { status: 400 });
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
    return NextResponse.json({ error: "Failed to update deal" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id } = await params;

    const { data: before } = await admin.from("Deal").select("id, status, title").eq("id", id).maybeSingle();
    if (!before) return NextResponse.json({ error: "Deal not found" }, { status: 404 });
    if (before.status !== "DRAFT") {
      return NextResponse.json({ error: "Only draft deals can be deleted — archive instead" }, { status: 400 });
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
    return NextResponse.json({ error: "Failed to delete deal" }, { status: 500 });
  }
}
