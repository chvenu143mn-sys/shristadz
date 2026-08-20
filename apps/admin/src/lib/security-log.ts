import { createClient } from "@supabase/supabase-js";

const loggedWindows = new Map<string, number>();

function shouldLog(type: string, key: string, windowMs: number): boolean {
  const bucket = Math.floor(Date.now() / windowMs);
  const mapKey = `${type}:${bucket}:${key}`;
  const at = loggedWindows.get(mapKey);
  if (at !== undefined && Date.now() - at < windowMs) return false;
  loggedWindows.set(mapKey, Date.now());
  if (loggedWindows.size > 5000) loggedWindows.clear();
  return true;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email.length > 4 ? `${email.slice(0, 2)}***` : "***";
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

const ALERT_TYPES = new Set(["rate_limit_blocked", "admin_login_failed"]);

async function alertIfNeeded(type: string, key: string, detail: Record<string, unknown>): Promise<void> {
  if (!ALERT_TYPES.has(type)) return;
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: type,
        scope: "admin",
        key,
        detail,
        at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {});
  } catch {
    // never break the caller
  }
}

export async function logSecurityEvent(
  type: "rate_limit_blocked" | "gate_failed" | "admin_login_failed" | "admin_login",
  scope: "main" | "admin",
  key: string,
  detail: Record<string, unknown> = {},
  windowMs = 60_000
): Promise<void> {
  if (!shouldLog(type, key, windowMs)) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;

  try {
    await createClient(url, serviceKey).rpc("security_event_log", {
      p_event_type: type,
      p_scope: scope,
      p_key: key,
      p_detail: detail,
    });
    await alertIfNeeded(type, key, detail);
  } catch {
    // logging must never break the request it runs on
  }
}
