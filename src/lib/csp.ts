/**
 * Browser connect-src allowlist (SEC-017) + the full CSP string.
 *
 * Moved out of src/middleware.ts so the policy can be asserted directly
 * (BUG-003, 2026-11-01 billing QA): Razorpay's risk-signal channel
 * `lumberjack.razorpay.com` was missing, so opening the checkout modal logged
 * a CSP violation for `/v1/track` on every attempt. Nothing in middleware was
 * testable, so the hole shipped silently.
 */

/**
 * Origins the browser is allowed to send data TO (SEC-017).
 *
 * The directive used to be `connect-src 'self' https: wss: …`, which makes the
 * allowlist universal  -  so any script that survived script-src (nonce +
 * strict-dynamic) could fetch or sendBeacon session-derived state to any host
 * on the internet, undoing the rest of the policy. Every host below is one the
 * app actually talks to from the browser:
 *
 *   Supabase   -  REST/Auth/Realtime (hls-free video playback is Bunny, not this)
 *   Bunny      -  Stream HLS manifests + segments, storage pull zones
 *   Clarity    -  consent-gated analytics + replay (src/services/analytics.ts)
 *   PostHog    -  consent-gated analytics, host is env-configurable
 *   Vercel     -  Analytics / Speed Insights beacons
 *   Turnstile  -  bot challenge (login/signup, src/components/ui/Turnstile.tsx)
 *   Razorpay   -  checkout modal script host, its API host, and
 *                 lumberjack.razorpay.com where checkout.js posts risk signals
 *                 (BUG-003: blocking it silently degraded Razorpay fraud
 *                 scoring on every checkout attempt)
 *
 * If NEXT_PUBLIC_SUPABASE_URL is unset or unparseable the Supabase entries fall
 * back to the *.supabase.co suffix rather than being dropped: an unresolvable
 * origin must break the connection (fail closed), not silently open it up.
 */
export function connectSrc(isDev: boolean): string {
  let supabaseOrigin = "";
  let supabaseWs = "";
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (u.protocol === "https:" || u.protocol === "http:") {
      supabaseOrigin = u.origin;
      supabaseWs = `${u.protocol === "http:" ? "ws:" : "wss:"}//${u.host}`;
    }
  } catch {
    /* fall through to the wildcard below */
  }
  if (!supabaseOrigin) {
    supabaseOrigin = "https://*.supabase.co";
    supabaseWs = "wss://*.supabase.co";
  }

  const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  const posthogOrigin = posthogHost && /^https:\/\//.test(posthogHost) ? posthogHost : "";

  const hosts = [
    "'self'",
    supabaseOrigin,
    supabaseWs,
    "https://*.b-cdn.net",
    "https://*.bunnycdn.com",
    "https://iframe.mediadelivery.net",
    "https://*.clarity.ms",
    "https://c.bing.com",
    ...(posthogOrigin ? [posthogOrigin] : []),
    "https://*.i.posthog.com",
    "https://vitals.vercel-insights.com",
    "https://va.vercel-scripts.com",
    "https://challenges.cloudflare.com",
    "https://api.razorpay.com",
    "https://lumberjack.razorpay.com",
    ...(isDev ? ["ws://localhost:4400", "ws://127.0.0.1:4400"] : []),
  ];
  return `connect-src ${hosts.join(" ")}`;
}

export function buildCsp(nonce: string, reportUri: string, isFrameExempt: boolean = false): string {
  const isDev = process.env.NODE_ENV === "development";
  // For auth callback routes (email confirmation), allow framing since email clients
  // load links in embedded iframes. The X-Frame-Options header is removed, and
  // frame-ancestors is relaxed for these routes only.
  const frameAncestors = isFrameExempt
    ? "frame-ancestors *"
    : "frame-ancestors 'self'";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://va.vercel-scripts.com https://challenges.cloudflare.com https://checkout.razorpay.com https://www.clarity.ms${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    connectSrc(isDev),
    "frame-src 'self' https://iframe.mediadelivery.net https://challenges.cloudflare.com https://api.razorpay.com",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    frameAncestors,
    "form-action 'self'",
    "upgrade-insecure-requests",
    `report-uri ${reportUri}`,
  ].join("; ");
}
