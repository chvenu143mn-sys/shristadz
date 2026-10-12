import { createClient } from "@supabase/supabase-js";

const loggedWindows = new Map<string, number>();

// Money/security events worth paging the operator for. Everything else stays
// DB-only. ALERT_WEBHOOK_URL is optional — unset means log-only (same as before).
const ALERT_TYPES = new Set([
  "webhook_signature_invalid",
  "payment_mismatch",
  "payment_disputed",
  "plan_transition_rejected",
]);

async function alertIfNeeded(type: string, key: string, detail: Record<string, unknown>): Promise<void> {
  if (!ALERT_TYPES.has(type)) return;
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    const bits = Object.entries(detail ?? {})
      .map(([k, v]) => `${k}: ${String(v).slice(0, 120)}`)
      .join(" · ");
    const text = `🔴 *${type}*\nKey \`${key}\` — ${bits || "no detail"}`;
    const payload = url.includes("discord.com/api") || url.includes("discordapp.com/api")
      ? {
          username: "Getnayi Security",
          embeds: [
            {
              title: `🔴 ${type}`,
              description: `Key \`${key}\` — ${bits || "no detail"}`.slice(0, 2000),
              color: 0xe74c3c,
              footer: { text: "getnayi.com security feed" },
              timestamp: new Date().toISOString(),
            },
          ],
        }
      : { text };
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    }).catch((err) => {
      console.error("[security-log] alert webhook failed:", err instanceof Error ? err.message : String(err));
    });
  } catch (err) {
    // never break the caller — but a failed ops alert must leave a trace
    console.error("[security-log] alert webhook failed:", err instanceof Error ? err.message : String(err));
  }
}

function shouldLog(type: string, key: string, windowMs: number): boolean {
  const bucket = Math.floor(Date.now() / windowMs);
  const mapKey = `${type}:${bucket}:${key}`;
  const at = loggedWindows.get(mapKey);
  if (at !== undefined && Date.now() - at < windowMs) return false;
  loggedWindows.set(mapKey, Date.now());
  if (loggedWindows.size > 5000) {
    // Evict the OLDEST window (Map iterates in insertion order) rather than
    // clearing all — clearing re-enables spam that the limiter was suppressing.
    const firstKey = loggedWindows.keys().next().value;
    if (firstKey !== undefined) loggedWindows.delete(firstKey);
  }
  return true;
}

export async function logSecurityEvent(
  type:
    | "rate_limit_blocked"
    | "gate_failed"
    | "admin_login_failed"
    | "admin_login"
    | "new_device_login"
    | "password_changed"
    | "email_changed"
    | "identity_linked"
    | "identity_unlinked"
    | "mfa_enabled"
    | "mfa_disabled"
    | "mfa_verify_failed"
    | "webhook_signature_invalid"
    | "payment_mismatch"
    | "payment_disputed"
    | "plan_transition_rejected"
    | "subscription_activated"
    | "subscription_denied"
    | "subscription_reconciled",
  scope: "main" | "admin",
  key: string,
  detail: Record<string, unknown> = {},
  windowMs = 60_000
): Promise<void> {
  if (!shouldLog(type, key, windowMs)) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // security_event_log is service_role-only (SEC-012): the anon key can no
  // longer write to it, so an absent service key drops the event rather than
  // making a call that is guaranteed to be denied.
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("[security-log] no service key configured, dropping event:", type, key);
    return;
  }

  try {
    await createClient(url, serviceKey).rpc("security_event_log", {
      p_event_type: type,
      p_scope: scope,
      p_key: key,
      p_detail: detail,
    });
    await alertIfNeeded(type, key, detail);
  } catch (err) {
    // logging must never break the request it runs on — but a lost security
    // event must be visible in runtime logs, not silently discarded.
    console.error(
      "[security-log] failed to record event:",
      type,
      err instanceof Error ? err.message : String(err)
    );
  }
}
