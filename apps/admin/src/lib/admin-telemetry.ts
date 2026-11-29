/**
 * Failure reporter for the admin panel (L-1).
 *
 * Before this, a failed fetch in the panel ended at `console.error` in the
 * operator's own browser, so a screen that broke for one admin left no trace
 * anywhere the team looks. `reportAdminError` forwards the failure to
 * `POST /api/security-events`, which records an `admin_client_error` row
 * through the service-role security sink the /security console already reads.
 *
 * Two rules keep this safe to call from anywhere:
 *  - telemetry never changes what the page does — every path is wrapped and the
 *    request is fire-and-forget, so a failed report cannot fail a render;
 *  - server components import this file too, where there is no beacon to send,
 *    so it degrades to the `console.error` line it replaced.
 */

const DEDUPE_MS = 60_000;
const reported = new Map<string, number>();

export type AdminErrorKind = "fetch" | "render" | "action";

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  if (typeof err === "string") return err;
  return "unknown error";
}

function errorDigest(err: unknown): string | undefined {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest ? digest : undefined;
}

/**
 * Records a client-side failure in `security_log` and keeps the console line.
 * A retry loop on the same page would otherwise write one row per attempt, so
 * repeats of the same kind+context+message collapse into a 60-second window.
 */
export function reportAdminError(
  err: unknown,
  context: string,
  kind: AdminErrorKind = "fetch"
): void {
  console.error(`[admin:${context}]`, err);
  if (typeof window === "undefined") return;

  const message = errorMessage(err);
  const label = `${kind}:${context}:${message}`;
  const now = Date.now();
  const last = reported.get(label);
  if (last !== undefined && now - last < DEDUPE_MS) return;
  reported.set(label, now);
  if (reported.size > 200) {
    const oldest = reported.keys().next().value;
    if (oldest !== undefined) reported.delete(oldest);
  }

  const payload = JSON.stringify({
    kind,
    context,
    path: window.location.pathname,
    message: message.slice(0, 500),
    digest: errorDigest(err),
  });

  try {
    const body = new Blob([payload], { type: "application/json" });
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/security-events", body)) {
      return;
    }
    void fetch("/api/security-events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // the reporter is never the reason a page fails
  }
}
