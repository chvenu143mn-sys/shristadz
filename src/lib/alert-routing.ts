export type AlertSeverity = "critical" | "warning" | "info";

export type AlertPayload = {
  severity: AlertSeverity;
  summary: string;
  details?: Record<string, unknown>;
};

export type AlertResult = { sent: true } | { sent: false; reason: "disabled" | "no-webhook" | "delivery-failed" };

export async function routeAlert(
  payload: AlertPayload,
  env: Record<string, string | undefined> = process.env,
): Promise<AlertResult> {
  if (env.ALERT_ROUTING_ENABLED !== "1") return { sent: false, reason: "disabled" };
  const urls = [...new Set([env.ALERT_WEBHOOK_URL, payload.severity === "critical" ? env.ALERT_PHONE_WEBHOOK_URL : undefined]
    .filter((url): url is string => Boolean(url)))];
  if (urls.length === 0) return { sent: false, reason: "no-webhook" };
  const results = await Promise.allSettled(urls.map((url) =>
    fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    })
  ));
  const sent = results.every((result) => result.status === "fulfilled" && result.value.ok);
  return sent ? { sent: true } : { sent: false, reason: "delivery-failed" };
}
