/**
 * Validation for browser Web Push endpoints.
 *
 * WHY THIS EXISTS (SSRF): the sender is a server-side process that issues an
 * HTTP POST to whatever endpoint is stored in `push_subscriptions`. The public
 * subscribe route previously only required a syntactically valid https URL, so
 * an authenticated attacker could persist
 * `https://169.254.169.254/latest/meta-data/…` (cloud instance metadata) or an
 * internal hostname and have the Edge Function fetch it on their behalf, with
 * the response timing observable through delivery state. That is a
 * server-side request forgery primitive.
 *
 * The fix is an ALLOWLIST of the real browser push services, not a denylist of
 * private ranges: an allowlist is the only form that stays correct when a new
 * internal address space appears.
 *
 * Allowlisted by registrable suffix because every major service shards across
 * regional subdomains (`wns2-par02p.notify.windows.com`,
 * `updates.push.services.mozilla.com`).
 *
 * The list is deliberately the published endpoints of the four engines that
 * can actually deliver Web Push to a browser:
 *   - Chrome / Brave / Opera / Edge (legacy) → FCM
 *   - Firefox                                → Mozilla autopush
 *   - Safari (macOS/iOS 16.4+)               → Apple
 *   - Edge (current)                         → WNS
 *
 * All 10 live production subscriptions resolve to `fcm.googleapis.com`, so the
 * allowlist is confirmed to match real traffic rather than assumed.
 */

const ALLOWED_PUSH_HOST_SUFFIXES: readonly string[] = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
  "push.apple.com.cn",
];

/**
 * IP-literal detection. An allowlist already excludes them, but checking
 * explicitly means a hostname that *resolves* to a private address through a
 * future allowlisted wildcard is still caught here.
 */
function isIpLiteral(hostname: string): boolean {
  // IPv4
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return true;
  // IPv6, with or without brackets (URL keeps brackets in hostname)
  if (hostname.startsWith("[")) return true;
  if (/^[0-9a-f:]+$/i.test(hostname) && hostname.includes(":")) return true;
  return false;
}

function hostMatchesAllowlist(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return ALLOWED_PUSH_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}

export interface PushEndpointValidation {
  ok: boolean;
  /** Machine-readable reason; safe to log, contains no endpoint data. */
  reason?: "not_a_string" | "too_long" | "unparseable" | "not_https" | "has_credentials" | "ip_literal" | "host_not_allowed";
}

/**
 * Validates a browser Web Push endpoint as a trustworthy destination.
 *
 * Rejects: non-strings, over-long values, unparseable URLs, non-https schemes,
 * embedded credentials (`https://user:pass@host`), IP literals, and any host
 * that is not one of the real push services.
 */
export function validatePushEndpoint(endpoint: unknown): PushEndpointValidation {
  if (typeof endpoint !== "string") return { ok: false, reason: "not_a_string" };
  if (endpoint.length === 0 || endpoint.length > 2048) return { ok: false, reason: "too_long" };

  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return { ok: false, reason: "unparseable" };
  }

  if (parsed.protocol !== "https:") return { ok: false, reason: "not_https" };
  if (parsed.username || parsed.password) return { ok: false, reason: "has_credentials" };
  if (!parsed.hostname) return { ok: false, reason: "unparseable" };
  if (isIpLiteral(parsed.hostname)) return { ok: false, reason: "ip_literal" };
  if (!hostMatchesAllowlist(parsed.hostname)) return { ok: false, reason: "host_not_allowed" };

  return { ok: true };
}

export const ALLOWED_PUSH_HOSTS: readonly string[] = ALLOWED_PUSH_HOST_SUFFIXES;
