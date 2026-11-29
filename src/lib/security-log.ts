import { createClient } from "@supabase/supabase-js";

/**
 * Shared security-event sink for BOTH app trees. This body is byte-identical in
 * `src/lib/` and `apps/admin/src/lib/` (DEBT-003) and guarded by
 * `npm run verify:lib-fork`, because a security primitive that exists twice is
 * a primitive that gets patched once.
 *
 * The alert allow-list is keyed by `scope`, not shared: the consumer app pages
 * the operator for money events, the admin panel pages for authentication
 * abuse. Collapsing them into one set would either spam operators over a
 * blocked login or hide a payment mismatch, so the sets stay explicit here
 * instead of drifting apart across two files.
 */

const loggedWindows = new Map<string, number>();

// Money/security events worth paging the operator for. Everything else stays
// DB-only. ALERT_WEBHOOK_URL is optional  -  unset means log-only.
const ALERT_TYPES: Record<"main" | "admin", ReadonlySet<string>> = {
  main: new Set([
    "webhook_signature_invalid",
    "payment_mismatch",
    "payment_disputed",
    "plan_transition_rejected",
  ]),
  admin: new Set(["rate_limit_blocked", "admin_login_failed", "gate_failed"]),
};

// Only the admin panel's event types have friendly titles; anything else falls
// back to the raw event type, which is exactly what the consumer app rendered.
const EVENT_TITLES: Record<string, string> = {
  rate_limit_blocked: "Rate limit blocked",
  admin_login_failed: "Admin login failed",
  gate_failed: "Gate key failed (probing without access key)",
};

const FEED_LABEL: Record<"main" | "admin", string> = {
  main: "getnayi.com security feed",
  admin: "admin.getnayi.com security feed",
};

const FEED_NAME: Record<"main" | "admin", string> = {
  main: "Getnayi Security",
  admin: "Getnayi Admin Security",
};

/** Identifies the caller in logs/alerts without storing the raw address. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email.length > 4 ? `${email.slice(0, 2)}***` : "***";
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

function alertSummary(key: string, detail: Record<string, unknown>): string {
  const bits = Object.entries(detail ?? {}).map(([k, v]) => `${k}: ${String(v).slice(0, 120)}`);
  return `Key \`${key}\`  -  ${bits.length ? bits.join(" · ") : "no detail"}`;
}

// Discord wants { embeds: [...] }, Slack wants { text/attachments }. Auto-detect
// by URL so the same env var works for either platform.
function alertPayload(
  type: string,
  scope: "main" | "admin",
  key: string,
  detail: Record<string, unknown>
): Record<string, unknown> {
  const url = process.env.ALERT_WEBHOOK_URL ?? "";
  const title = EVENT_TITLES[type] ?? type;
  const summary = alertSummary(key, detail).slice(0, 2000);
  const at = new Date().toISOString();

  if (url.includes("discord.com/api") || url.includes("discordapp.com/api")) {
    return {
      username: FEED_NAME[scope],
      embeds: [
        {
          title: `🔴 ${title}`,
          description: summary,
          color: type === "admin_login" ? 0x2ecc71 : 0xe74c3c,
          footer: { text: FEED_LABEL[scope] },
          timestamp: at,
        },
      ],
    };
  }

  // Slack incoming-webhook format (also fine for generic JSON consumers).
  return {
    text: `🔴 *${title}*\n${summary}`,
    attachments: [
      {
        color: "#e74c3c",
        footer: FEED_NAME[scope],
        ts: Math.floor(Date.now() / 1000),
      },
    ],
  };
}

async function alertIfNeeded(
  type: string,
  scope: "main" | "admin",
  key: string,
  detail: Record<string, unknown>
): Promise<void> {
  if (!ALERT_TYPES[scope].has(type)) return;
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(alertPayload(type, scope, key, detail)),
      signal: AbortSignal.timeout(3000),
    }).catch((err) => {
      console.error("[security-log] alert webhook failed:", err instanceof Error ? err.message : String(err));
    });
  } catch (err) {
    // never break the caller  -  but a failed ops alert must leave a trace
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
    // clearing all  -  clearing re-enables spam that the limiter was suppressing.
    const firstKey = loggedWindows.keys().next().value;
    if (firstKey !== undefined) loggedWindows.delete(firstKey);
  }
  return true;
}

export type SecurityEventType =
  | "rate_limit_blocked"
  | "gate_failed"
  | "admin_login_failed"
  | "admin_client_error"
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
  | "subscription_cancelled"
  | "subscription_reconciled";

/** Every event type `logSecurityEvent` can emit, in console filter order. */
export const SECURITY_EVENT_TYPES: readonly SecurityEventType[] = [
  "rate_limit_blocked",
  "gate_failed",
  "admin_login_failed",
  "admin_client_error",
  "admin_login",
  "new_device_login",
  "password_changed",
  "email_changed",
  "identity_linked",
  "identity_unlinked",
  "mfa_enabled",
  "mfa_disabled",
  "mfa_verify_failed",
  "webhook_signature_invalid",
  "payment_mismatch",
  "payment_disputed",
  "plan_transition_rejected",
  "subscription_activated",
  "subscription_denied",
  "subscription_cancelled",
  "subscription_reconciled",
];

/** Friendly titles for the admin security console filters/labels. */
export const SECURITY_EVENT_LABELS: Record<SecurityEventType, string> = {
  rate_limit_blocked: "Rate limit blocked",
  gate_failed: "Gate blocked",
  admin_login_failed: "Login failed",
  admin_client_error: "Client error",
  admin_login: "Login success",
  new_device_login: "New device login",
  password_changed: "Password changed",
  email_changed: "Email changed",
  identity_linked: "Account linked",
  identity_unlinked: "Account unlinked",
  mfa_enabled: "MFA enabled",
  mfa_disabled: "MFA disabled",
  mfa_verify_failed: "MFA verify failed",
  webhook_signature_invalid: "Webhook signature invalid",
  payment_mismatch: "Payment mismatch",
  payment_disputed: "Payment disputed",
  plan_transition_rejected: "Plan transition rejected",
  subscription_activated: "Subscription activated",
  subscription_denied: "Subscription denied",
  subscription_cancelled: "Subscription cancelled",
  subscription_reconciled: "Subscription reconciled",
};

export async function logSecurityEvent(
  type: SecurityEventType,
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
    await alertIfNeeded(type, scope, key, detail);
  } catch (err) {
    // logging must never break the request it runs on  -  but a lost security
    // event must be visible in runtime logs, not silently discarded.
    console.error(
      "[security-log] failed to record event:",
      type,
      err instanceof Error ? err.message : String(err)
    );
  }
}