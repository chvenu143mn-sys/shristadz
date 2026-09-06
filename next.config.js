/** @type {import('next').NextConfig} */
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
  },
  async headers() {
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "connect-src 'self' https: wss:",
      "frame-src 'self' https://iframe.mediadelivery.net",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
      "form-action 'self'",
    ];
    if (siteUrl) {
      csp.push(`report-uri ${siteUrl}/api/csp-report`);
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
