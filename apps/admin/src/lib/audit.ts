import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AdminAuditInput = {
  action: string;
  resourceType?: string;
  resourceId?: string;
  before?: unknown;
  after?: unknown;
  request?: Request;
};

function extractClientIp(request?: Request): string | null {
  if (!request) return null;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? request.headers.get("cf-connecting-ip");
}

async function resolveAdminId(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch (error) {
    console.error("[admin-audit] failed to resolve admin id:", error);
    return null;
  }
}

export async function logAdminAction({
  action,
  resourceType,
  resourceId,
  before,
  after,
  request,
}: AdminAuditInput): Promise<void> {
  // M3: `.view` actions were silently dropped, so read access was invisible.
  // Views are not sensitive like mutations, but they still belong in the
  // trail (an audit trail that hides reads cannot prove who saw what).
  // Gate it only to avoid flooding on high-frequency views.
  if (action.endsWith(".view") && !isViewWorthLogging(action)) return;
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("admin_audit_log").insert({
      admin_id: await resolveAdminId(),
      action,
      resource_type: resourceType ?? null,
      resource_id: resourceId ? String(resourceId) : null,
      before: before ?? null,
      after: after ?? null,
      ip: extractClientIp(request),
      request_id: crypto.randomUUID(),
    });
    if (error) throw error;
  } catch (error) {
    console.error("[admin-audit] failed to write audit log:", error);
  }
}

// Sensitive-view allowlist: only record the views that carry compliance or
// abuse-review weight, not routine dashboard pings.
const VIEW_ACTIONS = new Set([
  "user.view",
  "payment.view",
  "subscription.view",
  "refund.view",
  "earnings.view",
  "billing.view",
  "reports.view",
  "security-events.view",
]);

function isViewWorthLogging(action: string): boolean {
  return VIEW_ACTIONS.has(action);
}
