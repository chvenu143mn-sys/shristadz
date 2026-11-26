import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ipKey } from "@/lib/rate-limit";
import type { Json } from "@/types/database.types";

export type AdminAuditInput = {
  action: string;
  resourceType?: string;
  resourceId?: string;
  before?: unknown;
  after?: unknown;
  request?: Request;
  /**
   * Caller-supplied admin id. Without it `resolveAdminId()` does a
   * `auth.getUser()` round-trip per write, which is fine for one mutation and
   * not fine for a bulk judgement that writes one row per video
   * (200 videos = 200 auth calls). Routes that already ran
   * `requireAdminWithRateLimit` pass `auth.user.id` and skip the lookup.
   */
  adminId?: string | null;
};

/**
 * DEBT-004: this used to return the LEFTMOST `X-Forwarded-For` entry, which is
 * client-controlled  -  anyone could write a forged address into `admin_audit_log`
 * and then point an investigator at an innocent host. Use the same
 * trust-order derivation proxy.ts / rateLimitGuard / session.ts use (see
 * commit ee90b56): x-real-ip, then x-vercel-forwarded-for, then the RIGHTMOST
 * x-forwarded-for hop, each format-validated.
 *
 * Fails closed: an absent or malformed header resolves to the deterministic
 * string "unknown", never to "no restriction". `null` is reserved for the case
 * where there is no HTTP request at all (server-side / RPC-authored rows), so a
 * reader can tell "no request context" apart from "request context we could not
 * attribute".
 */
function extractClientIp(request?: Request): string | null {
  if (!request) return null;
  return ipKey(request);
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

function toJson(value: unknown): Json | null {
  if (value === undefined) return null;
  return JSON.parse(JSON.stringify(value) ?? "null") as Json | null;
}

export async function logAdminAction({
  action,
  resourceType,
  resourceId,
  before,
  after,
  request,
  adminId,
}: AdminAuditInput): Promise<void> {
  // M3: `.view` actions were silently dropped, so read access was invisible.
  // Views are not sensitive like mutations, but they still belong in the
  // trail (an audit trail that hides reads cannot prove who saw what).
  // Gate it only to avoid flooding on high-frequency views.
  if (action.endsWith(".view") && !isViewWorthLogging(action)) return;
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("admin_audit_log").insert({
      admin_id: adminId !== undefined ? adminId : await resolveAdminId(),
      action,
      resource_type: resourceType ?? null,
      resource_id: resourceId ? String(resourceId) : null,
      before: toJson(before),
      after: toJson(after),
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
  "billing.view",
  "reports.view",
  "security-events.view",
]);

function isViewWorthLogging(action: string): boolean {
  return VIEW_ACTIONS.has(action);
}
