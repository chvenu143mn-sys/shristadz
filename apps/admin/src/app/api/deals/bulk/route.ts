import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { dealTransitionOk, DEAL_STATUSES } from "@/lib/validate";
import { dealStatusAlert, notifyUsers, type AlertInput } from "@/lib/notify";
import { parseBulkRequest } from "@/lib/bulk";

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));

    const parsed = parseBulkRequest(body, "status", DEAL_STATUSES, "Valid status is required");
    if (!parsed.ok) return parsed.error;
    const { ids: cleanIds, value: nextStatus } = parsed;

    const { data: existing } = await admin
      .from("Deal")
      .select("id, status, title, \"brandId\"")
      .in("id", cleanIds);

    const rows = (existing ?? []) as Array<{ id: string; status: string; title: string; brandId: string }>;
    const movable = rows.filter((r) => r.status !== nextStatus && dealTransitionOk(r.status, nextStatus));

    if (movable.length === 0) {
      return adminError(request, "No deals accept that transition", 400);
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
    return adminError(request, "Failed to update deals", 500);
  }
}
