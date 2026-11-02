# ADMIN AUTH — Getnayi

## Status: WORKING (the supplied audit's "dead code" claim was REFUTED)

Next.js 16 renamed middleware to **proxy**. Official docs shipped in this repo:

> "Starting with Next.js 16, Middleware is now called Proxy… The functionality remains the same."
> "The `middleware` file convention is deprecated and has been renamed to `proxy`."

The admin app correctly uses `apps/admin/src/proxy.ts` with `export async function proxy` + `export const config`. This is the active Next.js 16 convention, **not dead code**.

## Three-layer design (implemented)

1. **Secret gate** — `POST /gate` with `Authorization: Bearer <ADMIN_ACCESS_KEY>` mints a single-use, UA-bound, 120s token and 303s to `/gate?token=…`; that GET consumes the token (atomic GETDEL), issues the HMAC `gn_admin_gate` ticket cookie (24h, device-bound via UA hash) and redirects to `/dashboard`. The key itself never appears in a URL.
2. **Password login** — `/login` verifies Supabase auth + admin role.
3. **MFA** — `/login/mfa` verifies TOTP (RFC 6238) and issues the `gn_admin_mfa` cookie (30-day, HMAC-signed).
4. **Idle timeout** — `ADMIN_IDLE_TIMEOUT_SECONDS` (default 28800 = 8h); proxy clears `sb-` cookies on expiry.

## Enforcement chain in `proxy.ts`

```
ADMIN_ACCESS_KEY set? (prod → 503 if not)
  → /api CORS same-origin + rate limit (120/min)
  → /gate bypass
  → gate ticket verify (HMAC, UA-bound, expiry)
     invalid → 404 (hides the app)
  → "/" → /dashboard
  → /login, /auth/callback bypass
  → Supabase session → /login if none
  → User.isAdmin / role === ADMIN → main site if not
  → totpEnabled → MFA cookie verify → /login/mfa if missing
  → idle timeout → clear cookies + /login
  → refresh idle cookie
```

## Components

| Component | File | Status |
|---|---|---|
| Proxy (middleware) | `apps/admin/src/proxy.ts` | ACTIVE (Next 16 convention) |
| Gate handler | `apps/admin/src/app/gate/route.ts` | working |
| Login | `apps/admin/src/app/login/page.tsx` | working |
| MFA challenge | `apps/admin/src/app/login/mfa/page.tsx` | working |
| TOTP lib | `apps/admin/src/lib/totp.ts` | working |
| Server actions | `apps/admin/src/lib/supabase/actions.ts` | working |
| Service-role client | `apps/admin/src/lib/supabase/admin.ts` | working (server-only guard) |

## VERIFIED (static)

- Gate ticket is HMAC-signed, device-bound, server-verified; raw key never reaches the browser.
- MFA cookie is HMAC-signed over `userId.exp` and user-bound.
- Role/isAdmin read from the DB (single source of truth), not from cookies.
- Idle timeout clears auth cookies (not an open redirect).
- Non-admin → main site; unauth → `/login`; ungated → 404.

## NOT VERIFIED (needs a running server)

- Actual redirect targets under each failure mode.
- Cookie clearing on idle expiry in the browser.
- MFA enforcement against a TOTP-enabled admin account.

These require a live dev server + seeded admin; recorded as blocked in TEST_RESULTS.md.

## Recommended (not required)

- Add a defence-in-depth `requireAdminOrResponse` check in every `/api/*` route (already the pattern in `apps/admin/src/lib/session.ts`) so a proxy bug can never expose data.
