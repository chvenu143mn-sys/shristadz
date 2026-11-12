import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const [{ count: totalEvents }, { count: unresolved }, { data: recent }] = await Promise.all([
      admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("source", "razorpay"),
      admin.from("webhook_events").select("id", { count: "exact", head: true }).eq("source", "razorpay").eq("resolved", false),
      admin
        .from("webhook_events")
        .select("id, source, payload, error_message, resolved, created_at")
        .eq("source", "razorpay")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    const events = (recent ?? []).map((e: any) => {
      let eventType = "unknown";
      let orderId: string | null = null;
      let amountPaise: number | null = null;
      try {
        const p = typeof e.payload === "object" ? e.payload : JSON.parse(e.payload ?? "{}");
        eventType = p?.event ?? "unknown";
        const payload = p?.payload ?? p;
        orderId = payload?.payment?.order_id ?? payload?.subscription?.id ?? null;
        amountPaise = payload?.payment?.amount ?? null;
      } catch {
        /* malformed payload - keep defaults */
      }
      return {
        id: e.id,
        eventType,
        orderId,
        amountPaise,
        resolved: Boolean(e.resolved),
        errorMessage: e.error_message ?? null,
        createdAt: e.created_at,
      };
    });

    return NextResponse.json({
      events,
      total: totalEvents ?? 0,
      unresolved: unresolved ?? 0,
    });
  } catch (error) {
    console.error("Admin payments API error:", error);
    return adminError(request, "Failed to fetch payment events", 500);
  }
}
