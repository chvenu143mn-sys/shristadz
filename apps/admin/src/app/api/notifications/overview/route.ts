import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

/**
 * Notification ops overview — the "control room" headline numbers.
 *
 * All numbers are read from the real Supabase tables (service role). Nothing
 * here is fabricated: FCM shows 0 / "not configured" until credentials exist.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const [
      notifCount,
      notifDay,
      queueByStatus,
      ledgerByState,
      ledgerRetry,
      webSubs,
      devices,
      fcmEnabled,
      configHealth,
    ] = await Promise.all([
      admin.from("Notification").select("id", { count: "exact", head: true }),
      admin.from("Notification").select("id", { count: "exact", head: true }).gte("createdAt", dayAgo),
      admin.from("push_delivery_queue").select("status, count").gt("created_at", dayAgo),
      admin.from("notification_deliveries").select("state, count").gte("created_at", dayAgo),
      admin.from("notification_deliveries").select("id", { count: "exact", head: true }).eq("state", "RETRY_PENDING"),
      admin.from("push_subscriptions").select("id", { count: "exact", head: true }),
      admin.from("device_registrations").select("platform, status, count"),
      admin.from("app_setting").select("value").eq("key", "fcm_enabled").maybeSingle(),
      admin.rpc("notification_configuration_health"),
    ]);

    const queueMap = new Map<string, number>();
    for (const row of (queueByStatus.data ?? []) as { status: string; count: number }[]) {
      queueMap.set(row.status, (queueMap.get(row.status) ?? 0) + Number(row.count ?? 0));
    }

    const ledgerMap = new Map<string, number>();
    for (const row of (ledgerByState.data ?? []) as { state: string; count: number }[]) {
      ledgerMap.set(row.state, (ledgerMap.get(row.state) ?? 0) + Number(row.count ?? 0));
    }

    const deviceRows = (devices.data ?? []) as { platform: string; status: string; count: number }[];
    const androidActive = deviceRows.filter((d) => d.platform === "ANDROID" && d.status === "active")
      .reduce((s, d) => s + Number(d.count ?? 0), 0);
    const iosActive = deviceRows.filter((d) => d.platform === "IOS" && d.status === "active")
      .reduce((s, d) => s + Number(d.count ?? 0), 0);

    const fcmConfigured = (fcmEnabled.data as { value?: string } | null)?.value === "true";

    // The RPC returns nested `{ webPush, nativeFcm }`, but the overview page
    // reads flat booleans. Map nested → flat here so the page keeps its
    // contract (fallback below mirrors the old app_setting-only read).
    const rawHealth = configHealth.data as {
      webPush?: { healthy?: boolean };
      nativeFcm?: { enabled?: boolean; projectConfigured?: boolean };
    } | null;

    const provider =
      rawHealth !== null && rawHealth !== undefined
        ? {
            fcmConfigured: rawHealth.nativeFcm?.projectConfigured === true,
            fcmEnabled: rawHealth.nativeFcm?.enabled === true,
            webPushConfigured: rawHealth.webPush?.healthy === true,
            rawHealth,
          }
        : { fcmConfigured, fcmEnabled: fcmConfigured, webPushConfigured: false };

    return NextResponse.json({
      notifications: { total: notifCount.count ?? 0, last24h: notifDay.count ?? 0 },
      queue: {
        pending: queueMap.get("pending") ?? 0,
        processing: queueMap.get("processing") ?? 0,
        sent: queueMap.get("sent") ?? 0,
        failed: queueMap.get("failed") ?? 0,
        dead: queueMap.get("dead") ?? 0,
        skipped: queueMap.get("skipped") ?? 0,
      },
      ledger: {
        byState: Object.fromEntries(ledgerMap),
        retryPending: ledgerRetry.count ?? 0,
      },
      webSubscriptions: webSubs.count ?? 0,
      nativeDevices: { androidActive, iosActive, total: deviceRows.reduce((s, d) => s + Number(d.count ?? 0), 0) },
      provider,
    });
  } catch (error) {
    console.error("Admin notifications overview error:", error);
    return adminError(request, "Failed to fetch notification overview", 500);
  }
}
