# GETNAYI — PAGE INVENTORY

- **Date**: 2026-11-06
- **Mode**: READ-ONLY audit. No code/migration/env/production changes.
- **Scope**: main app (`src/app/`) + admin app (`apps/admin/src/app/`).

## 1. Stack facts

| Item | Value |
|---|---|
| Main app Next.js | `^15.5.21` (installed 15.5.x). **Middleware**: `src/middleware.ts` (Next 15 convention; `src/proxy.ts` is dead code on Next 15 — confirmed by comment at middleware.ts:25-27). |
| Admin app Next.js | `^16.4.0` (installed 16.4.x). **Proxy**: `apps/admin/src/proxy.ts` (`export async function proxy` — Next 16 convention). Root dir `apps/admin`. |
| Runtime | main middleware runs `runtime: "nodejs"` (middleware.ts:821). Admin proxy runs Edge (no runtime specified). |
| Session | `@supabase/ssr`; `createServerClient` (server.ts), `createBrowserClient` (client.ts), service-role `createAdminClient` (admin.ts, `server-only`), `updateSession` (middleware.ts). |
| Auth | GoTrue (Supabase Auth): email/password + Google OAuth; MFA TOTP + email OTP; email OTP login fallback. |

## 2. Route groups

| Group | Path prefix | Guard | Notes |
|---|---|---|---|
| `src/app/(auth)/` | `/login /signup /forgot-password /reset-password /account/* /delete-account /onboarding` | no auth guard; `(auth)/layout.tsx` sets `robots: noindex`; individual pages redirect signed-in users via `resolveDestination` | `login/page.tsx` guards signed-in users; `/onboarding` → redirect `/feed` |
| `src/app/(main)/` | feed-adjacent surfaces except `/feed` | `(main)/layout.tsx` runs `enforceFlow()` (single flow gate) | SideNav + bottom nav; `data-flow-guarded="1"` |
| `src/app/feed/` | `/feed` | `feed/layout.tsx` runs its own `enforceFlow()` (top-level, outside `(main)`) | |
| `src/app/legal/` | `/legal/*` | `legal/layout.tsx` (public legal pages) | |
| `src/app/auth/` | `/auth/*` (callback, verify-email, verified, email-verified) | callback: no auth guard (exchange code); verify-email: public; verified: public | |
| `src/app/api/` | `/api/*` | middleware origin/CORS + MFA gate + rate limits; per-route `requireAuth()` | |
| `src/app/admin` | `/admin*` (main domain) | middleware `adminRedirectTarget` → 307 to admin subdomain; 404 when env unset | |
| `src/app/maintenance` | `/maintenance` | rewrite target when maintenance on | |
| `src/app/offline` | `/offline` | public | |
| `apps/admin/src/app/(panel)/` | admin panel routes | admin `proxy.ts`: gate cookie → session → admin role → MFA → idle | ~48 panel pages |
| `apps/admin/src/app/api/` | admin API | admin proxy + service-role client | ~60 routes |
| `apps/admin/src/app/{login,login/mfa,gate/unlock}` | admin auth | proxy PUBLIC_PATHS / MFA_PATHS / gate | 4  |

## 3. Main-app public routes

| Route | File | Rendering | Public? |
|---|---|---|---|
| `/` (feed entry) | `src/app/page.tsx` | Server | yes (guest sees feed) |
| `/feed` | `src/app/feed/page.tsx` | Server (+client feed) | yes |
| `/search`, `/search/results` | `(main)/search/*` | Server | yes |
| `/discover` | `(main)/discover` | Server | yes |
| `/trending` | `(main)/trending` | Server | yes |
| `/video/[id]`, `/video/[id]/comments` | `(main)/video/*` | Server + client | yes |
| `/product/[id]` | `(main)/product/*` | Server + client | yes |
| `/u/[username]` | `(main)/u/[username]` | Server | yes |
| `/creator/[id]` | `(main)/creator/[id]` | Server | yes |
| `/brand/[id]` | `(main)/brand/[id]` | Server | yes |
| `/deals` | `(main)/deals` | Server | yes |
| `/pricing` | `(main)/pricing` | Server | yes (static-ish) |
| `/category/[id]`, `/categories`, `/hashtags`, `/h/[tag]` | `(main)/category|categories|hashtags|h` | Server | yes |
| `/best/[slug]` | `(main)/best/[slug]` | Server | yes (SEO landing) |
| `/about`, `/contact`, `/privacy`, `/security`, `/help` | `(main)/about|contact|privacy|security|help` | Server | yes |
| `/legal/*` | `src/app/legal/*` | Server | yes |
| `/offline` | `src/app/offline` | Server | yes |
| `/maintenance` | `src/app/maintenance` | Server | when maintenance |
| `/waitlist` | (api only) | — | API-only |

## 4. Auth routes

| Route | Guard | Notes |
|---|---|---|
| `/login` | signed-in → resolveDestination | `LoginClient` → `LoginForm` (password + Google + OTP fallback tab) |
| `/login/mfa` | MFA pending ticket | `MfaChallengeClient` |
| `/signup` | signed-in → resolveDestination | `CreateAccount` |
| `/forgot-password` | public | separate form |
| `/reset-password` | public (recovery link) | `ResetPasswordForm` |
| `/auth/callback` | public (code exchange) | also MFA ticket promotion |
| `/auth/verify-email` | public | `VerifyEmailGate` auto-detect + resend |
| `/auth/verified` | public | email-verified screen |
| `/account/pending` | signed-in (lifecycle) | purge grace window |
| `/account/reactivate` | signed-in (lifecycle) | deactivated |
| `/delete-account` | `requireAuthOrRedirect` | `DeleteAccountClient` |
| `/onboarding` | → redirect `/feed` | removed |

## 5. Protected personal routes

| Route | Guard | Notes |
|---|---|---|
| `/settings` | `(main)` flow + `settings/layout.tsx` `requireAuthOrRedirect` | hub |
| `/settings/billing` | `enforceFlow` + `getCurrentUser` | `BillingClient` (creator/brand/plan) |
| `/settings/account`, `/settings/security`, `/settings/notifications`, `/settings/privacy`, `/settings/blocked`, `/settings/legal`, `/settings/legal/consent`, `/settings/feedback`, `/settings/media`, `/settings/media/[id]/analytics` | `settings/layout.tsx` | subpages |
| `/profile`, `/profile/edit`, `/profile/followers`, `/profile/following` | `profile/layout.tsx` `requireAuthOrRedirect` | |
| `/saved` | `saved/layout.tsx` `requireAuthOrRedirect` | |
| `/upload` | `upload/layout.tsx` `requireAuthOrRedirect` + `hasCreatorCapability` | |
| `/activity`, `/alerts` | `(main)` flow | |
| `/creator/setup` | `enforceFlow` (CREATOR_SETUP_REQUIRED) | |
| `/creator/workspace` | `enforceFlow` (CREATOR_ACTIVE) + `hasCreatorCapability` | |
| `/brand/application` | `getCurrentUser` + path state | |
| `/become-creator` | → redirect `/settings/billing?intent=creator` | legacy |

## 6. Admin routes

- Auth: `/login` (password+Turnstile+OTP fallback), `/login/mfa` (authenticator/recovery), `/gate/unlock` (ADMIN_ACCESS_KEY → 24h cookie).
- Panel (`(panel)/`): dashboard, applications (brand/creator/elite), users, videos, uploads, moderation, comments, reports, deals, brands, creators, catalog, categories, deal-categories, pricing, promotions, referrals, analytics, cohorts, scaling, intent, search-misses, notifications (overview/queue/devices), campaigns, pilots, legal (+pending/versions), cms, feature-flags, settings, maintenance, storage, backup, health, push-health, audit-logs, security (+rate-limits), api-keys, waitlist, profile, brand-dashboard, support.
- API (`api/`): ~60 service-role routes (users, videos, uploads, apps, deals, brands, creators, catalog, categories, legal, notifications, campaigns, pilots, analytics, reports, audit-logs, security-events, feature-flags, settings, maintenance, storage, backup, health, counts, me, webhooks, referrals, search-misses, inbox, moderation, promotions, pricing, scaling, cohorts, push-health, admin-rate-limits, deal-categories, comments, waitlist, etc.).

## 7. Confirmed defects / observations

1. **`src/proxy.ts` dead file** on main (Next 15): harmless but should be removed to avoid confusion.
2. **`/feed` outside `(main)`** forces a duplicated `enforceFlow` (feed/layout.tsx). Works, but is a deliberate fork of the guard.
3. **Two demo `loading.tsx` sets**: every main route has one (consistent). Admin uses Suspense instead.
4. **Missing pages** (per Phase 2 list): no `/settings/preferences` (preferences live inside `/settings` cards? verified: settings subpages exist, no standalone preferences page); no standalone `/settings/help` (help is `/help` public). No `/settings/data` — privacy covers it.
5. **`/admin*` on main domain** → 404 locally (env unset), 307 when `NEXT_PUBLIC_ADMIN_URL` set. Confirmed correct by middleware `adminRedirectTarget`.
6. No `/brand/setup` or `/brand/manage` separate route: brand profile completion is inside `/brand/application` (APPROVED_HOLDING state) — acceptable, documented.
7. No duplicate creator routes: `/creator/setup`, `/creator/workspace`, `/creator/[id]` are distinct. `/become-creator` is a legacy redirect.
8. `/waitlist` has no page (API-only) — matches the data-only waitlist note in AGENTS.
9. **CreatorApplication screening fields (2026-11-06)**: migration `202611060001_creator_application_fields.sql` adds nullable `audienceSize`, `contentLanguages`, `contentFormats`, `publishFrequency`, `productExperience`, `motivation`, `equipment`; a **second, new overload** of `submit_creator_application` (18 params) is created alongside the original 11-param function (back-compat for deployed clients); route validates via `validateCreatorApplicationFields` (allowlists); admin review sheet groups fields into readable sections via `application-fields.ts`. TS↔SQL allowlist sync is enforced by a consistency test.
