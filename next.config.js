/** @type {import('next').NextConfig} */
// Canonical origin is pinned for production builds: a mis-set
// NEXT_PUBLIC_SITE_URL (e.g. left pointing at a preview deployment) can never
// leak into canonical/OG/sitemap/CSP report-uri output deployed to prod.
const CANONICAL_SITE_URL = "https://www.getnayi.com";
function resolveSiteUrl() {
  if (process.env.VERCEL_ENV === "production") return CANONICAL_SITE_URL;
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (!raw) return CANONICAL_SITE_URL;
  try {
    const u = new URL(raw);
    if (u.hostname !== "localhost" && u.protocol !== "https:") return CANONICAL_SITE_URL;
    return u.origin;
  } catch {
    return CANONICAL_SITE_URL;
  }
}
const SITE_URL = resolveSiteUrl();

const nextConfig = {
  outputFileTracingRoot: __dirname,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.b-cdn.net" },
      { protocol: "https", hostname: "*.supabase.co" },
    ],
  },
  env: {
    // Inlined at build time so the client NEVER needs a network fetch for the
    // VAPID public key between the Enable tap and pushManager.subscribe().
    // Public keys are safe to embed. The matching private key stays server-side.
    NEXT_PUBLIC_VAPID_PUBLIC_KEY:
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
      "BBNPzCJpoOGRVIr7U4UVcK3rCV9RdLZ41PW-OnRkbpWlFr9yIygqd1VSmdHJWiqe0yo5F1i7MuSxHZP7jbAGdPY",
    // Pin the inlined site URL through the same guard so client-side code
    // (share.ts) can never see a preview/origin-mismatched value in prod.
    NEXT_PUBLIC_SITE_URL: SITE_URL,
  },
  async headers() {
    const csp = [
      "default-src 'self'",
      // Turnstile (challenges.cloudflare.com) must be allowed in script-src,
      // frame-src and connect-src or the widget is blocked by our own CSP.
      // Turnstile is opt-in (enabled only when both keys are set), but the
      // policy must permit it whenever it is switched on.
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "connect-src 'self' https: wss: https://vitals.vercel-insights.com https://challenges.cloudflare.com",
      "frame-src 'self' https://iframe.mediadelivery.net https://challenges.cloudflare.com",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
      "form-action 'self'",
    ];
    if (SITE_URL) {
      csp.push(`report-uri ${SITE_URL}/api/csp-report`);
    }
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp.join("; ") },
          // Phase 0 toward a strict policy: report-only mirror of the enforced
          // header. Collects violation telemetry via /api/csp-report without
          // blocking anything; required before any tightening (Next.js needs
          // inline scripts unless a nonce architecture is built first).
          { key: "Content-Security-Policy-Report-Only", value: csp.join("; ") },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-site" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
