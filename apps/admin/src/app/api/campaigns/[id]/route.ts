import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const RPC_ACTIONS: Record<string, (admin: ReturnType<typeof createAdminClient>, id: string) => PromiseLike<{ error: unknown }>> = {
  submit: (admin, id) => admin.rpc("submit_notification_campaign", { p_campaign_id: id }),
  approve: (admin, id) => admin.rpc("approve_notification_campaign", { p_campaign_id: id }),
  cancel: (admin, id) => admin.rpc("cancel_notification_campaign", { p_campaign_id: id }),
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const action = body?.action as string;

    if (action === "schedule") {
      const scheduleAt = body?.scheduleAt as string | null;
      if (!scheduleAt || Number.isNaN(Date.parse(scheduleAt))) {
        return adminError(request, "scheduleAt required", 400);
      }
      const admin = createAdminClient();
      const { error } = await admin.rpc("schedule_notification_campaign", {
        p_campaign_id: id,
        p_schedule_at: scheduleAt,
        p_timezone: (body?.timezone as string) || "UTC",
      });
      if (error) throw error;
      await logAdminAction({ action: "campaign.schedule", resourceType: "notification_campaigns", resourceId: id, after: { scheduleAt }, request });
      return NextResponse.json({ ok: true });
    }

    const fn = RPC_ACTIONS[action];
    if (!fn) return adminError(request, "invalid action", 400);

    const admin = createAdminClient();
    const { error } = await fn(admin, id);
    if (error) throw error;

    await logAdminAction({ action: `campaign.${action}`, resourceType: "notification_campaigns", resourceId: id, request });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin campaign action error:", error);
    return adminError(request, "Failed to update campaign", 500);
  }
}
