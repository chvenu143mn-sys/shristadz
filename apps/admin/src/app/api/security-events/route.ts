import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSecurityEvent, maskEmail } from "@/lib/security-log";
import { requireAdminOrResponse, requireAdminWithRateLimit } from "@/lib/session";

const LIMIT = 500;

const CLIENT_ERROR_KINDS = new Set(["fetch", "render", "action"]);

function clip(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Client failure sink (L-1). `apps/admin/src/lib/admin-telemetry.ts` beacons
 * here when a panel fetch or render fails, because a browser-side error was
 * otherwise invisible to everyone except the admin who saw it.
 *
 * Always answers 202 once the caller is an authenticated admin: the beacon is
 * fire-and-forget, and an error response would only make the reporter retry a
 * request that already could not be recorded.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    // an aborted beacon has nothing to record  -  accept it rather than 400
    return NextResponse.json({ ok: true }, { status: 202 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ ok: true }, { status: 202 });

  const kind = typeof body.kind === "string" && CLIENT_ERROR_KINDS.has(body.kind) ? body.kind : "fetch";
  const context = clip(body.context, 80) || "unknown";
  const path = clip(body.path, 200) || context;
  const message = clip(body.message, 400) || "no message";
  const digest = clip(body.digest, 80);

  await logSecurityEvent("admin_client_error", "admin", `${path}:${kind}`, {
    context,
    kind,
    message,
    ...(digest ? { digest } : {}),
    admin: maskEmail(auth.user.email),
  });

  return NextResponse.json({ ok: true }, { status: 202 });
}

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
