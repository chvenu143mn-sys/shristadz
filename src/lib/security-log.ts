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

export async function logSecurityEvent(
  type:
    | "rate_limit_blocked"
    | "gate_failed"
    | "admin_login_failed"
    | "admin_login"
    | "new_device_login"
    | "password_changed",
  scope: "main" | "admin",
  key: string,
  detail: Record<string, unknown> = {},
  windowMs = 60_000
): Promise<void> {
  if (!shouldLog(type, key, windowMs)) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return;

  try {
    await createClient(url, anonKey).rpc("security_event_log", {
      p_event_type: type,
      p_scope: scope,
      p_key: key,
      p_detail: detail,
    });
  } catch {
    // logging must never break the request it runs on
  }
}
