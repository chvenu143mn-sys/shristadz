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

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email.length > 4 ? `${email.slice(0, 2)}***` : "***";
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

const ALERT_TYPES = new Set(["rate_limit_blocked", "admin_login_failed", "gate_failed"]);

const EVENT_TITLES: Record<string, string> = {
  rate_limit_blocked: "Rate limit blocked",
  admin_login_failed: "Admin login failed",
  gate_failed: "Gate key failed (probing without access key)",
};

function alertSummary(type: string, key: string, detail: Record<string, unknown>): string {
  const bits = Object.entries(detail ?? {}).map(([k, v]) => `${k}: ${String(v)}`);
  return `Key \`${key}\` — ${bits.length ? bits.join(" · ") : "no detail"}`;
}

// Discord wants { embeds: [...] }, Slack wants { attachments/text }. Auto-detect
// by URL so the same env var works for either platform.
function alertPayload(type: string, key: string, detail: Record<string, unknown>): Record<string, unknown> {
  const url = process.env.ALERT_WEBHOOK_URL ?? "";
  const title = EVENT_TITLES[type] ?? type;
  const summary = alertSummary(type, key, detail);
  const at = new Date().toISOString();

  if (url.includes("discord.com/api") || url.includes("discordapp.com/api")) {
    return {
      username: "Getnayi Admin Security",
      embeds: [
        {
          title: `🔴 ${title}`,
          description: summary,
          color: type === "admin_login" ? 0x2ecc71 : 0xe74c3c,
          footer: { text: "admin.getnayi.com security feed" },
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
        footer: "Getnayi Admin Security",
        ts: Math.floor(Date.now() / 1000),
      },
    ],
  };
}

async function alertIfNeeded(type: string, key: string, detail: Record<string, unknown>): Promise<void> {
  if (!ALERT_TYPES.has(type)) return;
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(alertPayload(type, key, detail)),
      signal: AbortSignal.timeout(3000),
    }).catch((err) => {
      console.error("[security-log] alert webhook failed:", err instanceof Error ? err.message : String(err));
    });
  } catch (err) {
    // never break the caller — but a failed ops alert must leave a trace
    console.error("[security-log] alert webhook failed:", err instanceof Error ? err.message : String(err));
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
