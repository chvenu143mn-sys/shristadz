import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { dealTransitionOk, isInSet, DEAL_STATUSES } from "@/lib/validate";
import { dealStatusAlert, notifyUsers, type AlertInput } from "@/lib/notify";

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));
    const { ids, status } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "ids array is required" }, { status: 400 });
    }
    if (!status || !isInSet(status, DEAL_STATUSES)) {
      return NextResponse.json({ error: "Valid status is required" }, { status: 400 });
    }
    const nextStatus = status.toUpperCase();
    const cleanIds = ids
      .filter((v: unknown): v is string => typeof v === "string")
      .map((v: string) => v.trim())
      .filter(Boolean);
    if (cleanIds.length === 0) {
      return NextResponse.json({ error: "No valid ids provided" }, { status: 400 });
    }

    const { data: existing } = await admin
      .from("Deal")
      .select("id, status, title, \"brandId\"")
      .in("id", cleanIds);

    const rows = (existing ?? []) as Array<{ id: string; status: string; title: string; brandId: string }>;
    const movable = rows.filter((r) => r.status !== nextStatus && dealTransitionOk(r.status, nextStatus));

    if (movable.length === 0) {
      return NextResponse.json({ error: "No deals accept that transition" }, { status: 400 });
    }

    const { error } = await admin
      .from("Deal")
      .update({ status: nextStatus, updatedAt: new Date().toISOString() })
      .in("id", movable.map((r) => r.id));
    if (error) throw error;

    const alerts: AlertInput[] = [];
    for (const row of movable) {
      const alert = dealStatusAlert(nextStatus, row.title);
      if (alert) {
        alerts.push({
          userId: row.brandId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data: { kind: "deal", dealId: row.id, status: nextStatus },
        });
      }
    }
    if (alerts.length > 0) await notifyUsers(alerts);

    await logAdminAction({
      action: "deal.bulk.status",
      resourceType: "Deal",
      resourceId: movable.map((r) => r.id).join(","),
      before: rows.map((r) => ({ id: r.id, status: r.status })),
      after: { status: nextStatus },
      request,
    });

    return NextResponse.json({ ok: true, updated: movable.length });
  } catch (error) {
    console.error("Admin deals bulk error:", error);
    return NextResponse.json({ error: "Failed to update deals" }, { status: 500 });
  }
}
