import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { extractClientIp } from "@/lib/audit";
import { moderationReason } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { DAILY_UPLOAD_LIMIT, planVideoLimit } from "@/lib/upload-policy";

const TRUST_ACTIONS = new Set(["grant", "revoke", "lift-hold", "extend-hold"]);

const ERROR_STATUS: Record<string, number> = {
  REASON_REQUIRED: 400,
  DAYS_REQUIRED: 400,
  UNKNOWN_ACTION: 400,
  NO_HOLD: 409,
  NOT_FOUND: 404,
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;
    const admin = createAdminClient();

    // SQL has no plan-to-limit map and the admin app cannot import the main
    // tree, so the two required limit arguments are read here from the shared
    // policy copy. A missing user is the RPC's answer, not a route 404.
    const { data: user } = await admin.from("User").select("plan").eq("id", id).maybeSingle();

    const { data, error } = await admin.rpc("admin_creator_trust", {
      p_user_id: id,
      p_plan_limit: planVideoLimit((user as { plan?: string | null } | null)?.plan),
      p_daily_limit: DAILY_UPLOAD_LIMIT,
    });
    if (error) throw error;

    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error("Admin creator trust read error:", error);
    return adminError(request, "Failed to load creator trust", 500);
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    const parsed = moderationReason(body.reason);
    if (parsed.invalid || !parsed.reason) {
      return adminError(request, "A reason is required", 400);
    }

    const action = body.action;
    if (typeof action !== "string" || !TRUST_ACTIONS.has(action)) {
      return adminError(request, "Invalid action", 400);
    }

    let days: number | null = null;
    if (action === "extend-hold") {
      // Same 1..3660 ceiling as the Elite grant, so both admin durations share
      // one bound.
      if (!Number.isInteger(body.days) || body.days < 1 || body.days > 3660) {
        return adminError(request, "days must be an integer between 1 and 3660", 400);
      }
      days = body.days as number;
    }

    // No logAdminAction here: the RPC writes the admin_audit_log row in the
    // same transaction as the state change, and receives the IP and request id
    // so that single row keeps the fields the helper would have captured.
    const { data, error } = await createAdminClient().rpc("admin_set_creator_trust", {
      p_admin_id: auth.user.id,
      p_user_id: id,
      p_action: action,
      p_reason: parsed.reason,
      p_days: days,
      p_ip: extractClientIp(request),
      p_request_id: crypto.randomUUID(),
    });
    if (error) throw error;

    const reply = data as { ok?: boolean; error?: string } | null;
    if (reply?.ok !== true) {
      const code = reply?.error ?? "";
      return adminError(
        request,
        code === "NO_HOLD" ? "This creator has no live hold" : "Creator trust action failed",
        ERROR_STATUS[code] ?? 500
      );
    }

    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error("Admin creator trust write error:", error);
    return adminError(request, "Failed to update creator trust", 500);
  }
}
