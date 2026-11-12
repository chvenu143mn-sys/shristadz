import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit } from "@/lib/validate";

/**
 * Delivery queue / ledger monitor — per-device delivery states.
 *
 * Reads `notification_deliveries` (per-device ledger) and the legacy
 * `push_delivery_queue` backlog. Read-only: any operator action (retry,
 * replay) is a separate endpoint with audit.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { searchParams } = new URL(request.url);
    const state = (searchParams.get("state") ?? "all").toUpperCase();
    // Ledger `provider` values are stored lowercase (`web-push`/`fcm`); the
    // page sends uppercase labels (`WEB_PUSH`/`FCM`), so normalize the param
    // to match storage (underscores → hyphens, then lowercase).
    const provider = (searchParams.get("provider") ?? "all").replace(/_/g, "-").toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 50);
    const offset = (page - 1) * limit;

    let query = admin
      .from("notification_deliveries")
      .select(
        "id, notification_id, user_id, kind, provider, state, attempts, last_error, provider_status, provider_message_id, accepted_at, created_at, updated_at, next_attempt_at, final_failure_reason",
        { count: "exact" }
      )
      .order("updated_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (state !== "ALL") query = query.eq("state", state);
    if (provider !== "all") query = query.eq("provider", provider);

    const { data, count, error } = await query;
    if (error) throw error;

    const [queueBacklog, queueFailed, queueDead] = await Promise.all([
      admin.from("push_delivery_queue").select("id", { count: "exact", head: true }).eq("status", "pending"),
      admin.from("push_delivery_queue").select("id", { count: "exact", head: true }).eq("status", "failed"),
      admin.from("push_delivery_queue").select("id", { count: "exact", head: true }).eq("status", "dead"),
    ]);

    const rows = (data ?? []).map((r) => ({
      id: r.id,
      notificationId: r.notification_id,
      userId: r.user_id,
      kind: r.kind,
      provider: r.provider,
      state: r.state,
      attempts: r.attempts,
      lastError: r.last_error,
      providerStatus: r.provider_status,
      providerMessageId: r.provider_message_id,
      nextAttemptAt: r.next_attempt_at,
      acceptedAt: r.accepted_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      finalFailureReason: r.final_failure_reason,
    }));

    return NextResponse.json({
      deliveries: rows,
      total: count ?? 0,
      page,
      limit,
      queueBacklog: queueBacklog.count ?? 0,
      queueFailed: queueFailed.count ?? 0,
      queueDead: queueDead.count ?? 0,
    });
  } catch (error) {
    console.error("Admin queue API error:", error);
    return adminError(request, "Failed to fetch delivery queue", 500);
  }
}
