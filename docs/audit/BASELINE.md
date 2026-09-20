# BASELINE — Getnayi Repository Audit

## Summary

| Item | Value |
|---|---|
| Repository root | `C:\Users\venug\OneDrive\Desktop\SHRISTY` |
| Package manager | npm |
| Git repo | yes |
| Main app | Next.js **15.5.21** |
| Admin app | Next.js **16.3.1** (middleware renamed `proxy` in 16) |

## Framework conventions (verified against shipped docs)

- **Main app (Next 15)**: middleware is `src/middleware.ts`, `export async function middleware` — **active**.
- **Admin app (Next 16)**: middleware is `apps/admin/src/proxy.ts`, `export async function proxy` — **active**. (Next 16 renamed middleware → proxy.)

## AGENTS.md discrepancies (confirmed)

1. Main app version: AGENTS.md says 14, actual 15.5.21.
2. Admin app version: AGENTS.md says 15, actual 16.3.1.
3. Admin middleware: AGENTS.md says `middleware.ts`; actual `proxy.ts` (correct for Next 16).
4. Admin redirect: AGENTS.md says `/admin*` 307-redirects to `NEXT_PUBLIC_ADMIN_URL`; no such code exists and the var is absent from `.env.example`.
5. Auth routes: AGENTS.md says `register`; actual route is `signup`.

## Genuinely missing from migrations (live-vs-migrations drift)

| Function | Live? | In migrations? | Action |
|---|---|---|---|
| `get_my_auth_profile()` | yes | **no** | reproduced in `202609200001_reproduce_missing_rpcs.sql` |
| `find_user_by_plan_ref(text)` | yes | **no** | reproduced in same migration |
| `apply_plan_event(...)` | yes | yes (`202609160003`) | none |
| `config_for_plan` | n/a | n/a | **TypeScript function, not an RPC** |

## Test infrastructure

- Playwright e2e: `tests/e2e/` — 5 specs, chromium, no mobile e2e, no admin tests
- Visual: `visual/` — mobile (iPhone 13) + desktop
- Unit: Vitest
- Auth fixture: `loginAsFreshUser` (real Supabase user via service-role, session-cookie injection)

## Already-mitigated items (were reported as gaps; verified present)

- CSP + full security headers in **both** apps' `next.config.js`
- Bunny webhook: HMAC + optional IP allowlist + replay guard + duration ceiling
- All 10 iOS splash assets present in `public/splash/`
- Alerts page + API present with UI

## Real gaps carried into the plan

- P0: missing-function migrations (written)
- P1: product Q&A UI missing (API exists)
- P1: push subscription endpoint hygiene (URL/scheme/key validation)
- P2: watch-history / continue-watching surface
- Explicit: creator-earnings + affiliate-tracking removal
- Optional: `/admin*` redirect (dormant by design)
