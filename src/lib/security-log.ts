import { createClient } from "@supabase/supabase-js";

const loggedWindows = new Map<string, number>();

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
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const clientKey = serviceKey ?? anonKey;
  if (!url || !clientKey) return;

  try {
    await createClient(url, clientKey).rpc("security_event_log", {
      p_event_type: type,
      p_scope: scope,
      p_key: key,
      p_detail: detail,
    });
  } catch {
    // logging must never break the request it runs on
  }
}
