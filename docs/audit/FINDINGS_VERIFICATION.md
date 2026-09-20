# FINDINGS VERIFICATION — Getnayi

Verified against the live codebase and live Supabase schema on 2026-09-20.
The supplied audit was treated as claims to verify, not proof.

## Method

- Read actual source files at the paths named
- Read official Next.js 16 docs shipped in `apps/admin/node_modules/next/dist/docs/` before judging framework conventions
- Queried the live Supabase project for actual function definitions (`pg_get_functiondef`) and grants

## Classification Legend

- **CONFIRMED** — reproduced in code/live DB
- **REFUTED** — the claim is false; the code already does what the audit says is missing
- **PARTIALLY CONFIRMED** — real but narrower/different than described
- **NEEDS RUNTIME TEST** — static read inconclusive; requires a running server

---

## Bridge 1 — Admin authentication middleware

### SUPPLIED CLAIM
> `apps/admin/src/proxy.ts` is dead code because Next.js 16 middleware must be `middleware.ts` with an `export default`.

### VERDICT: **REFUTED**

Official Next.js 16 documentation shipped in this repo states:

> "Starting with Next.js 16, Middleware is now called Proxy to better reflect its purpose. The functionality remains the same."
> ("middleware file convention is deprecated and has been renamed to proxy")

Next.js 16 convention: create `proxy.ts` at the same level as `app` (here `apps/admin/src/proxy.ts`) and export a function named `proxy` (or a default export). The file in the repo:

```ts
// apps/admin/src/proxy.ts
export async function proxy(request: NextRequest) { ... }
export const config = { matcher: [...] };
```

This is **exactly** the Next.js 16 convention. The proxy is active, not dead.

**AGENTS.md is wrong** — it claims the file is `middleware.ts`. The supplied audit repeated that stale assumption.

The chain implemented and (statically) intact in `proxy.ts`: gate ticket verification → Supabase session → admin role check → TOTP MFA cookie → idle timeout. All logic is present and reachable.

### Residual risk
Static reading cannot prove runtime behaviour. A runtime test against a dev server is still required (documented in TEST_RESULTS.md).

---

## Bridge 2 — Main-domain `/admin*` redirect

### SUPPLIED CLAIM
> `/admin*` does not redirect to `NEXT_PUBLIC_ADMIN_URL`.

### VERDICT: **CONFIRMED (but currently intentional)**

`src/middleware.ts` handles `/`, API CORS, rate limiting, and markdown rewrites. There is **no** `/admin` branch. `NEXT_PUBLIC_ADMIN_URL` is absent from `.env.example`.

AGENTS.md states the var is "unset in dev/prod until admin is deployed" — so the redirect is deliberately dormant. But there is also no code path that would activate it if the var were set. This is a gap between the documented architecture and the implementation.

**Impact:** visiting `/admin` on the main domain returns 404 rather than redirecting. Low severity while the admin subdomain isn't promoted.

---

## Bridge 3 — Database reproducibility

### SUPPLIED CLAIM
> `get_my_auth_profile` exists live but is missing from migrations.

### VERDICT: **CONFIRMED**

Live definition retrieved (do not alter semantics):

```sql
CREATE OR REPLACE FUNCTION public.get_my_auth_profile()
RETURNS TABLE(id text, email text, username text, name text, image text, role text, "isAdmin" boolean, "isVerified" boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  select u."id", u."email", u."username", u."name", u."image",
         u."role", u."isAdmin", u."isVerified"
  from public."User" u
  where u."id" = auth.uid()::text
$$;
```

Grants (live): `authenticated`, `service_role`.

Callers: `src/lib/session.ts` (`getCurrentUser`), `apps/admin/src/lib/session.ts`.

### Also confirmed missing from migrations: `find_user_by_plan_ref`

```sql
CREATE OR REPLACE FUNCTION public.find_user_by_plan_ref(p_provider_ref text)
RETURNS TABLE(user_id text, plan text, status text, renews_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp'
AS $$
  select u.id, u.plan, u."planStatus", u."planRenewsAt"
  from public."User" u where u."planRef" = p_provider_ref limit 1;
$$;
```

Grants (live): `service_role`. Caller: `src/lib/subscriptions.ts`.

### CORRECTION — `config_for_plan` is NOT a missing RPC

`config_for_plan` is a TypeScript function in `src/lib/subscriptions.ts` (reads env-configured Razorpay plan catalog). It is not a database RPC and was never supposed to be in migrations. The supplied audit conflated it with a missing RPC.

### CORRECTION — `apply_plan_event` IS defined

Defined in `202609160003_tier2_plan_transitions.sql`. Present live. Not missing.

### Fix applied
`supabase/migrations/202609200001_reproduce_missing_rpcs.sql` reproduces both genuine missing functions with their live definitions and grants.

---

## CSP and security headers

### SUPPLIED CLAIM
> CSP is missing or incomplete; security headers not configured.

### VERDICT: **REFUTED**

Both apps configure a full header set in `next.config.js` `async headers()`:

**Main app (`next.config.js`):**
- `Content-Security-Policy` (enforced) + `Content-Security-Policy-Report-Only` with `report-uri .../api/csp-report`
- `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`
- `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-site`
- Turnstile origins allowlisted in script/frame/connect-src

**Admin app (`apps/admin/next.config.js`):** equivalent header set with `frame-ancestors 'self'`.

The `/api/csp-report` route and `csp_reports` table (2330 live rows) confirm reporting is wired and receiving telemetry.

### Residual
`script-src` includes `'unsafe-inline'` (Next.js requirement without a nonce architecture). Documented tradeoff, not an omission. Tightening requires a nonce build — a future task.

---

## Bunny webhook security

### SUPPLIED CLAIM
> The Bunny webhook IP allowlist may be optional.

### VERDICT: **REFUTED (controls present; allowlist is one of several)**

`src/app/api/webhooks/bunny/route.ts` implements, in order:
1. `BUNNY_STREAM_READ_ONLY_API_KEY` required (503 if unset — fail closed)
2. Optional IP allowlist (`BUNNY_WEBHOOK_ALLOWED_IPS`) as a second factor
3. Signature-version + algorithm header check
4. Rate limit before HMAC (bounds CPU on bad-signature floods)
5. HMAC-SHA256 over raw body with `timingSafeEqual` (hex-safe)
6. Replay guard via `fingerprint` unique index (`upsert ignoreDuplicates`)
7. Playability + max-duration (600s) verification before resolving

The allowlist being optional is a deliberate layering choice, and HMAC is the primary control. Empty allowlist ≠ unauthenticated.

### Residual
If the HMAC secret leaks, and the allowlist is empty, an attacker who also passes the signature-version headers could forge events. Recommend setting `BUNNY_WEBHOOK_ALLOWED_IPS` in production — an ops action, not a code fix.

---

## iOS PWA splash assets

### SUPPLIED CLAIM
> Ten splash paths referenced, only five files exist.

### VERDICT: **REFUTED**

`src/app/layout.tsx` references ten `apple-touch-startup-image` paths. `public/splash/` contains all ten:
`1320x2868, 1290x2796, 1284x2778, 1170x2532, 1179x2556, 1125x2436, 1242x2688, 828x1792, 750x1334, 2048x2732` — all `.png`.

---

## Push subscription endpoint

### SUPPLIED CLAIM
> `/api/push/subscribe` accepts insufficiently validated endpoint strings.

### VERDICT: **PARTIALLY CONFIRMED**

`src/app/api/push/subscribe/route.ts`:
- Rate limited (20/min/IP)
- Requires authenticated user
- Requires `endpoint`, `p256dh`, `auth` present
- Caps `endpoint` length at 2048

**Genuine gap:** the endpoint is not parsed/validated as a URL and the `https:` scheme is not enforced; `p256dh`/`auth` are not format-validated. The values are handed to the `upsert_push_subscription` RPC.

**Impact:** low — malformed values simply fail to deliver later. Not a privilege or injection issue since the RPC parameterises the insert. Worth tightening for hygiene.

---

## Creator earnings / affiliate removal

### VERDICT: **CONFIRMED — real removal work required**

Live DB confirms `creator_earnings` and `creator_100` tables exist (0 rows). Full inventory in `FEATURE_REMOVAL_INVENTORY.md`.

Important distinction verified in code: `ProductLink.isAffiliate` and the "Affiliate link — the creator may earn a commission" label are **product-discovery disclosure labels**, not a commission-tracking system. They are retained. The removal target is the affiliate click-tracking infrastructure (`/api/r/affiliate`, `affiliate_clicks`) and the creator-earnings ledger/admin UI.

---

## Product Q&A UI

### SUPPLIED CLAIM
> `product_questions` exists but lacks a complete UI.

### VERDICT: **CONFIRMED**

- `product_questions` table exists (live, RLS on)
- `src/app/api/products/[id]/questions/route.ts` — GET (public, 120/min) + POST (auth, 10/min, 5–500 chars) → **API exists**
- `ProductDetailClient/` has no Q&A component → **UI missing**
- API tolerates a missing relation (graceful `{ questions: [] }`)

This is a genuine "API exists, UI missing" gap.

---

## Watch history / continue watching

### VERDICT: **PARTIALLY PRESENT**

`watch_progress` table exists live (28 rows). Whether a UI/continue-watching surface exists needs a UI search — deferred to P2.

---

## Summary table

| # | Claim | Verdict | Severity |
|---|---|---|---|
| 1 | Admin proxy is dead code | REFUTED (Next 16 = proxy) | — |
| 2 | `/admin*` redirect missing | CONFIRMED (dormant by design) | Low |
| 3 | `get_my_auth_profile` missing from migrations | CONFIRMED | High (reproducibility) |
| 4 | `find_user_by_plan_ref` missing from migrations | CONFIRMED | Medium |
| 5 | `config_for_plan` missing RPC | REFUTED (TS function) | — |
| 6 | `apply_plan_event` missing | REFUTED (defined 202609160003) | — |
| 7 | CSP/headers missing | REFUTED (configured both apps) | — |
| 8 | Bunny allowlist optional/insecure | REFUTED (HMAC primary) | — |
| 9 | Splash assets missing | REFUTED (all 10 exist) | — |
| 10 | Push endpoint under-validated | PARTIALLY CONFIRMED | Low |
| 11 | Creator earnings/affiliate present | CONFIRMED (removal scope) | Explicit |
| 12 | Product Q&A UI missing | CONFIRMED | Medium |
| 13 | User settings DB-backed missing | CONFIRMED (no settings table/API) | Low |

## What this changes about the plan

The supplied audit's top-priority item (admin auth) is **not a defect**. The real P0 is database reproducibility — the two missing-function migrations — which I have written. Most other high-severity claims were already mitigated in the code. This is why findings were verified before implementation rather than acted on directly.
