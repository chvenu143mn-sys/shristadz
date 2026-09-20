# CSP AND SECURITY HEADERS — Getnayi

Status: **CONFIGURED** in both apps (the supplied audit's "missing CSP" claim was REFUTED).

## Main app (`next.config.js`)

Headers applied to `/:path*` via `async headers()`:

- `Content-Security-Policy` (enforced) **and** `Content-Security-Policy-Report-Only`
  (Phase-0 mirror) with `report-uri ${SITE_URL}/api/csp-report`.
  - `default-src 'self'`
  - `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://challenges.cloudflare.com`
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data: blob: https:`
  - `media-src 'self' blob: https:`
  - `connect-src 'self' https: wss: https://vitals.vercel-insights.com https://challenges.cloudflare.com`
  - `frame-src 'self' https://iframe.mediadelivery.net https://challenges.cloudflare.com`
  - `font-src 'self' data:`
  - `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, `form-action 'self'`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=()`
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-site`

Canonical origin is pinned: production always uses `https://www.getnayi.com`, so a
mis-set `NEXT_PUBLIC_SITE_URL` cannot leak into CSP `report-uri` or canonical output.

## Admin app (`apps/admin/next.config.js`)

Equivalent header set including `frame-ancestors 'self'`, HSTS, `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP.

## Reporting

- `src/app/api/csp-report/route.ts` accepts browser reports.
- `public.csp_reports` table (append-only audit) — ~2330 rows live, confirming the
  pipeline receives telemetry.

## Known tradeoff (not a defect)

`script-src` includes `'unsafe-inline'` (and `'unsafe-eval'` in dev). Next.js injects
inline bootstrap scripts; removing this requires a nonce architecture. The report-only
mirror exists precisely to collect violation data before tightening. Tracked as P2.

## Turnstile

When enabled (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`), the Cloudflare
Turnstile origins are already permitted in `script-src`, `frame-src`, and `connect-src`,
so the widget is not blocked by our own policy.
