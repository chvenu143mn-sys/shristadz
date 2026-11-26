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
  // The Next.js dev badge renders at a fixed corner and makes pixel baselines
  // nondeterministic (it can be expanded/collapsed between runs). Visual runs
  // set VISUAL_TEST_MODE=1; normal dev keeps the indicator.
  ...(process.env.VISUAL_TEST_MODE === "1" ? { devIndicators: false } : {}),
  outputFileTracingRoot: __dirname,
  poweredByHeader: false,
  experimental: {
    // Client router cache for dynamic (auth-gated, RSC) page payloads, in
    // seconds. Repeat/back navigation to a route already visited returns from
    // this cache (~0ms) instead of re-requesting a full server render, which
    // measured 400ms warm and 2.45s cold on Settings.
    //
    // SECURITY: only *page render payloads* are cached. Auth state never is —
    // every route is force-dynamic and re-verifies the session server-side on
    // each render. A mutation that must not be seen stale calls router.refresh(),
    // which invalidates the ENTIRE client router cache (see Next's
    // refresh-reducer: mutable.prefetchCache = new Map()), so the next
    // navigation is served by a fresh render. 15s is deliberately tight: this
    // is an account/plan surface, not a social feed, so freshness wins over
    // the last few ms of repeat-nav speed.
    staleTimes: { dynamic: 15 },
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
    // Mirror Bunny CDN hostnames into NEXT_PUBLIC_* so src/lib/image.ts (client-safe)
    // can rewrite avatar/thumbnail URLs through the Image Optimizer pull zones.
    // Empty string disables rewriting (URLs pass through unchanged).
    NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOSTNAME:
      process.env.NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOSTNAME ||
      process.env.BUNNY_STORAGE_CDN_HOSTNAME ||
      "",
    NEXT_PUBLIC_BUNNY_STREAM_CDN_HOSTNAME:
      process.env.NEXT_PUBLIC_BUNNY_STREAM_CDN_HOSTNAME ||
      process.env.BUNNY_STREAM_CDN_HOSTNAME ||
      "",
    NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN:
      process.env.NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN ||
      process.env.BUNNY_STORAGE_IMAGE_CDN ||
      "",
    NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN:
      process.env.NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN ||
      process.env.BUNNY_STREAM_IMAGE_CDN ||
      "",
  },
  async headers() {
    // CSP is set per-request by src/middleware.ts (nonce-based, so script-src
    // no longer needs 'unsafe-inline'). It is NOT set here: a static header
    // would conflict with the per-request nonce.
    //
    // NOTE (2026-11-08): anonymous HTML edge-caching (public s-maxage) was
    // attempted here and in middleware, but Next.js dynamic SSR always emits
    // `Cache-Control: private, no-cache, no-store…` last, overriding both.
    // Edge-caching would require ISR/static generation, which conflicts with
    // the per-request CSP nonce. Cold-start mitigation therefore relies on
    // Phase A + warmers (+ Pro minimum-instances if chosen).
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Cross-Origin-Resource-Policy", value: "same-site" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
