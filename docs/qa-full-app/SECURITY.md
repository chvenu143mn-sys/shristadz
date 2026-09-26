# Security

Phase 15. Items are marked `VERIFIED` (exercised at runtime) or
`STATICALLY REVIEWED` (read in source, not attacked).

## Authentication & session — `VERIFIED`

- Session cookies are **HttpOnly** — `document.cookie` cannot read them; a probe of
  `/api/session` without the `path` query returns the framework 404 page, and the
  real reads (`/api/session?path=…`, `/api/flow/state?path=…`) require the cookie.
- Sign-out really clears the session: `POST /settings 303` → `/login`, and the
  subsequent page load has no session (verified by navigating again).
- Protected surfaces use `requireAuth` → `/login?redirect=<pathname>`:
  `/settings`, `/profile`, `/saved`, `/upload` (+ sub-pages).
- `?redirect` is validated by `isSafeRedirectPath` on the way in (login only) — an
  authenticated `/login?redirect=…` is ignored and sent to `/feed`.

## User enumeration — `VERIFIED`

A wrong password returns exactly **`Invalid email or password.`** — the same
generic string for unknown-user and wrong-password. Username availability is
deliberately public on onboarding (by design; see F2).

## MFA — `VERIFIED`

TOTP enrolment is real: a secret is issued, a live code is accepted
(`PATCH /api/auth/mfa 200`), and afterwards sign-in requires `/login/mfa`.
Recovery codes are issued once (8) with a copy affordance. The generate action is
gated on a valid 6-digit code.

## Rate limiting / brute force — `VERIFIED`

See `RATE.md`: login 5/min + 20/h + 100/day, observed firing on the 6th attempt
inside one bucket with a `role="alert"` message; signup 3/h + 5/day per IP;
search/categories/global proxy buckets all present; Upstash-backed with a
documented in-memory fallback.

## Transport & headers — `STATICALLY REVIEWED`

- CSP with a per-request **nonce** is injected by `src/middleware.ts`, and a
  `POST /api/csp-report` endpoint exists — observed reporting 200 during the audit,
  i.e. the policy is live and something is being violated (worth reading the report
  body in a follow-up).
- Cross-origin `POST`s to `/api/*` are blocked unless the `Origin` is in
  `CORS_ALLOWED_ORIGINS`.
- Maintenance mode (`MAINTENANCE_MODE` / `AppSetting.maintenance_mode`) → 503.
- Webhooks: Bunny is IP-allowlisted (`BUNNY_WEBHOOK_ALLOWED_IPS`), Razorpay is
  signature-verified.

## Secrets — `VERIFIED (process)`

- Nothing secret was written to this repo during the audit: no TOTP secret, no
  account password, no API keys, no cookie values in `docs/qa-full-app/*`.
- `git status` after the pass shows only source edits; no `.env*`, no auth state,
  no test artifacts staged.

## Findings

| # | Severity | Finding |
|---|---|---|
| S1 | MEDIUM | **Not-found pages return HTTP 200.** `/creator/<username>` and `/brand/<garbage>` render *"Creator not found"* / *"Brand not found"* with status **200** (soft 404). Crawlers will index error pages. |
| S2 | LOW | **`/admin*` redirect — resolved.** `AGENTS.md` claimed no redirect existed; `src/middleware.ts:294-304` + `adminRedirectTarget()` implement one. Probed live: the var is in `.env.example` but **unset in `.env.local`**, so locally `/admin*` falls through to 404 (the origin of the stale claim), and `/admin//evil.com` → `308 /admin/evil.com` (Next normalises `//` before the helper runs). The helper's origin comes from config only, scheme is http(s)-restricted and a same-host loop guard exists — but it had **no origin check of its own**. Added `target.origin !== base.origin → null` as defence in depth, and corrected both stale `AGENTS.md` bullets. |
| S3 | LOW | `requireAuth` **throws** for an expected unauthenticated visit, producing `⨯ Error: Unauthorized` + an error-boundary digest on every cold hit of a guarded page. |
| S4 | LOW | Four public reads with no first-party caller (`GET /api/users/[id]`, `/api/users/[id]/liked`, `/api/products`, `/api/products/[id]`, `/api/brands*`) widen the anonymous surface for no product benefit — see `FEATURE_GAP.md`. |
| S5 | INFO | Dev reticle HUD (`reticle-dev.tsx`) early-returns unless `NODE_ENV === 'development'`; confirmed absent from production markup. |

## Not tested in this pass

- SQL injection / parameterised-query audit beyond the RPC layer review
- CSRF beyond Next's server-action origin checks
- XSS fuzzing of user-generated captions/comments
- Admin app (`apps/admin`) gate, TOTP and idle timeout — out of scope here
- Password-reset token replay / expiry
