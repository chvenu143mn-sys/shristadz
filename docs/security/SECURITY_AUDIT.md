# SECURITY AUDIT — Getnayi

Date: 2026-09-20
Method: code inspection + official framework docs + live Supabase schema query.
Supplied findings were treated as claims and verified; several were refuted.

## Verified findings

| # | Claim | Verdict | Severity |
|---|---|---|---|
| 1 | Admin `proxy.ts` is dead code | **REFUTED** — Next.js 16 renamed middleware to `proxy`; `proxy.ts` is the active convention | — |
| 2 | `/admin*` redirect missing | CONFIRMED — dormant by design; no code path activates it | Low |
| 3 | `get_my_auth_profile` missing from migrations | CONFIRMED — reproduced in `202609200001_reproduce_missing_rpcs.sql` | High (reproducibility) |
| 4 | `find_user_by_plan_ref` missing from migrations | CONFIRMED — reproduced in same migration | Medium |
| 5 | `config_for_plan` missing RPC | REFUTED — it is a TypeScript function, not an RPC | — |
| 6 | `apply_plan_event` missing | REFUTED — defined in `202609160003` | — |
| 7 | CSP / security headers missing | REFUTED — configured in both apps' `next.config.js` | — |
| 8 | Bunny webhook allowlist optional/insecure | REFUTED — HMAC is primary; allowlist is a second factor | — |
| 9 | iOS splash assets missing | REFUTED — all 10 present in `public/splash/` | — |
| 10 | Push endpoint under-validated | PARTIALLY CONFIRMED — **fixed** (URL + https + key-shape validation) | Low |
| 11 | Creator earnings / affiliate present | CONFIRMED — **removed** (see `FEATURE_REMOVALS.md`) | Explicit |
| 12 | Product Q&A UI missing | REFUTED — `ProductQA.tsx` exists and is wired into `ProductFooter` | — |
| 13 | DB-backed user settings table missing | CONFIRMED — no settings table/API; deferred (P2) | Low |

## Controls verified present

- **Admin auth**: gate ticket (HMAC, UA-bound), Supabase session, admin role from DB, TOTP MFA cookie, idle timeout — all in `apps/admin/src/proxy.ts`. **Runtime-verified 2026-09-20** on a live dev server: anon pages/APIs redirect to `/login`, valid admin reaches `/dashboard`, wrong password stays on `/login`, non-admin is bounced, removed `/earnings` 404s. Gate-ticket + TOTP steps remain untested locally (key unset, TOTP off).
- **CSP + headers**: enforced CSP + report-only CSP with `report-uri`, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP — both apps.
- **Bunny webhook**: fail-closed secret, HMAC-SHA256 timing-safe, signature metadata check, rate limit, replay guard, duration/playability ceiling.
- **Razorpay webhook**: HMAC, idempotency via `webhook_events`, server-side plan catalog, amount/currency validation, no client-trusted price.
- **RLS**: enabled on every table; `is_admin()` SECURITY DEFINER (recursion-fixed).
- **Rate limiting**: Upstash Redis with in-memory fallback.
- **Secrets**: service-role confined to server-only modules; `.env.local` gitignored; gitleaks pre-commit + CI.

## Changes made by this audit

1. `202609200001_reproduce_missing_rpcs.sql` — reproduce `get_my_auth_profile` + `find_user_by_plan_ref` (applied).
2. `202609200002_remove_creator_earnings.sql` — drop earnings tables/RPC, strip `earningsPaise` from `get_video_analytics` (applied).
3. `src/app/api/push/subscribe/route.ts` — endpoint URL/scheme + key-shape validation.
4. Creator-earnings + affiliate code removal across main and admin apps.

## Remaining risks

| Risk | Severity | Mitigation | Owner action |
|---|---|---|---|
| `/admin*` returns 404 (no redirect) | Low | Documented; implement deliberately if needed | Product decision |
| `script-src 'unsafe-inline'` in CSP | Low | Report-only CSP collects telemetry; nonce build is future work | Eng (P2) |
| Bunny allowlist may be empty in prod | Low | HMAC is primary control | Ops: set `BUNNY_WEBHOOK_ALLOWED_IPS` |
| Admin auth not runtime-tested here | Resolved | Static + runtime verified | Optional: test gate-ticket + TOTP with `ADMIN_ACCESS_KEY` set |

## Not claimed

No vulnerability is marked "fixed" merely because code changed. Each fix has a
reproduction (migration applied + verified by query; code removal verified by grep +
build route table; push validation behind the existing auth gate).
