import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const LIMIT = 500;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;

    const admin = createAdminClient();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: events, error } = await admin
      .from("security_events")
      .select("id, event_type, scope, key, detail, count, created_at")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(LIMIT);
    if (error) throw error;

    const rows = (events ?? []).map((e) => ({
      id: String(e.id),
      time: e.created_at,
      event_type: e.event_type,
      scope: e.scope,
      key: e.key,
      count: Number(e.count ?? 1),
      detail: e.detail ?? {},
    }));

    const stats = {
      blocked24h: rows
        .filter((r) => r.event_type === "rate_limit_blocked")
        .reduce((sum, r) => sum + r.count, 0),
      gateFailed24h: rows
        .filter((r) => r.event_type === "gate_failed")
        .reduce((sum, r) => sum + r.count, 0),
      loginFailed24h: rows
        .filter((r) => r.event_type === "admin_login_failed")
        .reduce((sum, r) => sum + r.count, 0),
      mfaFailed24h: rows
        .filter((r) => r.event_type === "mfa_verify_failed")
        .reduce((sum, r) => sum + r.count, 0),
      logins24h: rows
        .filter((r) => r.event_type === "admin_login")
        .reduce((sum, r) => sum + r.count, 0),
    };

    return NextResponse.json({ entries: rows, stats, total: rows.length, limit: LIMIT });
  } catch (error) {
    console.error("Admin security events API error:", error);
    return adminError(request, "Failed to fetch security events", 500);
  }
}
