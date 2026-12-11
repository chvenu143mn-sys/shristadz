# Getnayi — Video-First Social Commerce (Phase 1)

## Stack
- Next.js 15 (App Router) + TypeScript + Tailwind CSS
- Supabase Postgres + Supabase Auth (email/password + Google OAuth)
- Bunny.net Stream (video upload, transcode, HLS delivery)
- Vercel (hosting)
- Supabase Postgres via `supabase/migrations/` + `@supabase/ssr` clients (Prisma fully removed 2026-09-05)

## Repo layout (two Vercel projects, one repo)
- `/` — main app → getnayi.com (Vercel Root Directory = `/`)
- `apps/admin/` — standalone admin app → admin.getnayi.com (Vercel Root Directory = `apps/admin`)
  - Next.js 16, own package.json/env; Supabase service-role client for all admin reads/writes (Prisma-free)
  - Runs on port 3001 locally (`npm run dev` in `apps/admin`); uses the same Supabase project + auth as the main app
  - Session cookie is per-domain: admin app has its own `/login`; non-admins bounced to the main site
  - Next.js 16 renamed `middleware` → `proxy`: the admin gate lives in `apps/admin/src/proxy.ts` with `export async function proxy` (NOT `middleware.ts`)

## Commands
- `npm run dev` — start dev server (main app, :3000)
- `npm run build` — production build
- `npm run typecheck` — type check
- `npm run lint` — lint
- `npm run verify:css` — CSS structural gate (strict brace/paren scan over all tracked stylesheets; also runs in pre-commit on staged CSS + in CI — tsc/eslint do not parse CSS, this is what catches Vercel-only stylesheet breakage)
- `npm run verify:illustrations` — illustration gate. Enforces the "no custom illustrations" rule below, which no compiler or linter checks. Fails on: illustration-named files under `src/`/`public/`, raster art under `src/`, non-metadata `.svg` under `src/`, Lottie/undraw-style deps, and CSS `background-image` pointing at a local art file. Lucide icons, brand marks, favicons/PWA icons, `public/splash/`, and real content imagery (posters/avatars/product photos) are all allowed. Also runs in pre-commit + CI.
- `npm run verify:crons` — cron-plan gate (also pre-commit + CI)
- `npm run verify:deploys` — production deploy-drift check: compares the latest production deployment's commit to `origin/main` and names undeployed commits. Needs network + a Vercel token, so it is manual-only (not pre-commit/CI). See "Silent deploy skips" below.
- `npm run deploy:now` — force a production deployment of the current `origin/main` tip by git source (recovery for the silent-skip mode; `--dry-run` to preview)
- `npm run verify:lib-fork` — **DEBT-003 lib-fork drift gate.** `apps/admin` is a separate Vercel project (Root Directory `apps/admin`, own package.json/tsconfig/next.config) that carries its own copy of every `src/lib` module. Cross-app imports (`../../../src/lib/...`) read outside the admin build root and will break the admin deploy, so shared modules are NOT a workspace package — the two copies must stay byte-identical and this gate enforces it. It fails when a module present in both `lib/` trees diverges, and on a stale ledger entry. **Editing a module that exists in both trees means editing both in the same commit**; if the two must genuinely differ, add an entry with a reason to `INTENTIONAL_FORKS` in `scripts/verify-lib-fork.mjs` (that edit is reviewed in the same diff, so it cannot happen silently). Also runs in `npm test` (via `src/lib/lib-fork-drift.test.ts`) and in the pre-commit hook.
- `npm run test:visual` — screenshot-diffing over static routes (mobile + desktop baselines in `visual/*.spec.ts-snapshots/`). COMPULSORY after any change that can affect rendering (CSS, design tokens, layout, components, fonts, brand): run it and do not report the work complete until it passes. After an intentional redesign ONLY: run `npm run test:visual:update`, inspect every changed PNG, and commit the new baselines together with the code. NEVER run `:update` to silence a diff you did not intend — an unexpected diff is a regression, not a stale baseline.
- Schema changes: hand-authored files in `supabase/migrations/`, applied via Supabase SQL editor / MCP. Never run ORM-style pushes — unmodeled tables (`VideoUpload`, `security_events`, `push_delivery_queue`, …) would be dropped by schema-sync tooling.
- SP1 migrations `202610060001-0004` (brand application, creator capability/IDOR, deal post profile gate, deal role+profile gate) are hand-applied via SQL editor (same rule as existing migrations).
- Subscription pending-state migrations applied programmatically 2026-10-18 via `scripts/apply-atomic-pending-migration.mjs` (pg driver + `DATABASE_URL`, idempotent, self-verifying — re-runnable to re-check): `2026-09-23-0001` + `20261005` (pending columns), `202610180001` (atomic `apply_subscription_event_with_pending_clear()` — camelCase columns must stay double-quoted in the function body), `202610180002` (stale-pending sweep inside `reconcile_subscriptions`, additive `stalePendingCleared` key; rides the existing 04:00 cron). The sweep cleared the 2 real stuck checkouts (naveenyadav, qamanual) the day it shipped.
- `cd apps/admin && npm run dev` — admin app dev server (:3001)
- Admin typecheck/lint: `cd apps/admin && npm run typecheck` / `npm run lint`

## Architecture
- `src/app/(main)/` — public app routes (feed, search, profile, upload)
- `src/app/(auth)/` — auth routes (login, signup, forgot-password, reset-password, onboarding)
- `src/app/api/` — REST API routes (main app, user-session Supabase client)
- `src/components/` — shared React components
- `src/features/feed/` — feed components + mappers (no mock data — all real API data)
- `src/lib/` — supabase clients, session, constants, api helpers
- `src/lib/account-paths.ts` — SP1 status contract (`getAccountPaths` + `GET /api/me/account-paths`) · `/brand/application` self-serve route · admin `/applications` review console
- **SP1 capability rule**: `hasCreatorCapability = role∈{CREATOR,ADMIN} OR (BRAND ∧ EXISTS approved CreatorApplication)` — every creator gate keys off it; roles change only via review RPCs; `brand_profile_complete()` gates deal self-posting (route + RLS)
- `apps/admin/src/app/(panel)/` — admin pages (dashboard, videos, users, moderation, …)
- `apps/admin/src/app/api/` — admin REST API routes (service-role Supabase client, server-only)
- `apps/admin/src/lib/supabase/admin.ts` — `createAdminClient()` (service-role, `server-only` guard)
- `apps/admin/src/lib/supabase/actions.ts` — signInAsAdmin / signOutAdmin server actions
- `apps/admin/src/proxy.ts` — Next.js 16 proxy (middleware) that gates every admin route; no session → `/login`, non-admin → main site. Also enforces the gate ticket, TOTP MFA, and idle timeout.

## Env (admin app, apps/admin/.env.local)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_MAIN_SITE_URL=https://getnayi.com` — main app origin; non-admins are bounced here (`src/proxy.ts:262`, `src/lib/supabase/actions.ts:249`). NOTE: the admin app has **no** `NEXT_PUBLIC_SITE_URL` — a previous value existed here and on the Vercel project but was read by zero admin code (the auth callback derives its origin from the live request, `src/app/auth/callback/route.ts:5`), so it was removed from all four places on 2026-10-18. Do not re-add it: if the admin ever needs its own absolute origin (sitemap/canonical), add a `siteUrl()` helper mirroring `src/lib/site.ts` in the same commit that first reads it.
- `ADMIN_ACCESS_KEY` — SECRET gate key. The admin app returns 404 to anyone without the HttpOnly gate cookie. Unlock: `POST /gate` with header `Authorization: Bearer <ADMIN_ACCESS_KEY>` (key never appears in a URL) → 303 to `/gate?token=<one-time>` → that GET sets the 24-hour `gn_admin_gate` cookie and redirects to `/dashboard`. Generate with `openssl rand -hex 32`. Also protects the panel from crawlers (the app is `noindex` + robots disallow already). The same key signs the MFA cookies.
- `ADMIN_IDLE_TIMEOUT_SECONDS` — idle timeout (default 28800 = 8h); proxy force-ends sessions and clears `sb-` cookies.
- `ALERT_WEBHOOK_URL` — optional webhook fired on security events (rate-limit blocks, failed admin logins) from `src/lib/security-log.ts`.
- `CORS_ALLOWED_ORIGINS` — comma-separated extra origins allowed to call `/api` (default: same-origin only, enforced in proxy).
- Main app: `NEXT_PUBLIC_ADMIN_URL` gates a `/admin*` → subdomain redirect in `src/middleware.ts` (`adminRedirectTarget`, line ~155). It IS in `.env.example` but is **not set in `.env.local`**, so locally the helper returns null and `/admin*` falls through to 404 — which is why the redirect looks absent. When set: origin comes from config only (never user input), scheme is restricted to http(s), a same-host loop guard applies, and now an `target.origin === base.origin` guard (added in the 2026-09-26 QA pass) as defence in depth against a network-path `rest`. Path + query are preserved and the `/admin` prefix is stripped (`/admin/users` → `<admin>/users`).

## Env (main app, .env.local — security)
- `BUNNY_WEBHOOK_ALLOWED_IPS` — comma-separated IP allowlist for the Bunny Stream webhook route (empty = allow all).
- `MAINTENANCE_MODE` — set to "true" to force 503 maintenance mode from `src/proxy.ts` (also reads `AppSetting` key `maintenance_mode`).
- `CORS_ALLOWED_ORIGINS` — comma-separated extra origins allowed to call `/api`.
- Cloudflare Turnstile (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`) — OPT-IN; when both are set, login/signup server actions verify the token via `src/lib/turnstile.ts`.
- `FEEDBACK_EMAIL` — optional recipient for Settings → Send feedback (defaults to support@getnayi.com). `NEXT_PUBLIC_POSTHOG_KEY` + `NEXT_PUBLIC_POSTHOG_HOST` (US region: `https://us.i.posthog.com`) — opt-in PostHog analytics/session replay. Key missing → SDK, banner and consent sync are all inert. Key present → banner gates capture; see the consent section below.

## Email — Zoho ZeptoMail (migrated from Resend 2026-09-29)
- App transactional mail (subscription alerts): `src/lib/email.ts` → REST `https://cpaas.zoho.in/v1.1/email`, header `Authorization: Zoho-enczapikey <key>`. The env value may include the `Zoho-enczapikey` prefix (that's how the dashboard copy button gives it) — the code strips it, so paste as-is.
- Env: `ZEPTOMAIL_API_KEY` + `EMAIL_FROM=Getnayi <alerts@getnayi.com>` — both set in Vercel (prod+preview, Secret) and `.env.local`. Missing key → silent skip (`ok:false, skipped:true`), alerts degrade instead of crashing. Legacy `RESEND_*` vars are inert leftovers.
- Supabase Auth SMTP (login OTP, password reset): host `smtp.zeptomail.in`, port 587 TLS, username `emailapikey`, password = bare send-mail token (no prefix), sender `Getnayi <alerts@getnayi.com>`.
- **India data center**: this account is on Zoho `.in` (`cpaas.zoho.in` / `smtp.zeptomail.in`) — NOT the `.com` hosts; using `.com` fails auth.
- Live-verified 2026-09-29: REST send + SMTP reset both delivered (test subjects: "Getnayi — ZeptoMail migration live test" + password reset).
- Gotcha: GoTrue rejects `signInWithOtp` to RFC-reserved `.test` domains ("Email address … is invalid") — e2e `@getnayi.test` accounts can never receive OTP codes; real domains unaffected.
- Response shape (live-probed 2026-09-30): an accepted send answers **201** with `{"data":[{"code":"EM_104","message":"Email request received"}],"request_id":...}` — an ACCEPTANCE receipt only: an unroutable recipient got the identical 201/EM_104. Delivery/bounce dispositions are async via ZeptoMail's webhook (NOT wired — Phase 1 has no bounce handling); `sendEmail` logs any non-EM_104 code on a 2xx as `[email] zeptomail non-accept disposition:` without failing the send.

## Admin MFA (2.6)
- TOTP per admin, columns on `User`: `totpSecret`, `totpEnabled`, `totpConfirmedAt` (migration `202608200003_admin_mfa.sql`).
- Two-step login: password → pending cookie (`gn_admin_mfa_pending`, 5-min) → `/login/mfa` code check → verified cookie (`gn_admin_mfa`, 30-day, HMAC-signed). The proxy gates every panel route on the verified cookie when `totpEnabled`.
- TOTP lib: `apps/admin/src/lib/totp.ts` (RFC 6238, HMAC-SHA1, 6 digits). Enrollment UI on the admin `/security` page.

## Data consent & analytics gating (PostHog)
- **Default = declined (opt-out)**: no PostHog init, cookies or requests until the user explicitly grants. The banner (`src/features/legal/ConsentBanner.tsx`, two buttons: Accept all / Only necessary) renders only while `NEXT_PUBLIC_POSTHOG_KEY` exists; it is hidden on `/login` `/signup` `/forgot-password` `/reset-password` `/auth/*` `/onboarding`, shows after 700ms, and sits at `--z-header` (30) — above the bottom nav on mobile, a 380px bottom-right card on desktop.
- Two purposes: `ANALYTICS` (events) + `OPTIONAL_TRACKING` (masked session replay, `disable_session_recording` stays true until both granted). Store: `src/lib/consent-client.ts` (`getnayi-consent:*` localStorage, 3-state unknown/granted/declined) → `src/providers/consent-provider.tsx` (server `user_consents` rows win on merge; guest grants mirror up best-effort, 401 ignored).
- SDK gating funnels through `applyAnalyticsConsent()` (`src/services/analytics.ts`): unknown → nothing loads, declined → `opt_out_capturing()` + recording stop, granted → init (autocapture/pageviews OFF, explicit input masking) + `opt_in_capturing()` + `startSessionRecording()` iff replay granted. `AnalyticsTracker` (`src/components/AnalyticsTracker.tsx`) captures manual `$pageview` (pathname ONLY — never query strings) + `identifyUser` from `GET /api/me`. All 6 sign-out sites call `resetAnalytics()`.
- **Microsoft Clarity rides the SAME gate** (added 2026-10-05): `NEXT_PUBLIC_CLARITY_PROJECT_ID` (missing = inert, same toggle pattern as the PostHog key). `startClarity()` in `analytics.ts` injects `https://www.clarity.ms/tag/<id>` only from the granted branch of `applyAnalyticsConsent()` — no request before Accept all; a later withdraw calls `clarity("consentv2", denied)` (Clarity's no-consent mode: no cookies, per-page id) instead of unloading. `identifyUser()` also calls `clarity("identify", userId)` (hashed client-side), so recordings are filterable by account; there is NO web reset API, so `resetAnalytics()` cannot clear the Clarity identity — the next `identify` on that browser overwrites it. CSP: `https://www.clarity.ms` is allowlisted in `script-src` (`src/middleware.ts` `buildCsp`) — `connect-src`/`img-src` already allow `https:`. `CLARITY_GRANTED` sends `ad_Storage: "denied"` + `analytics_Storage: "granted"`: Getnayi runs no advertising, and granting ad storage is what makes Clarity set Microsoft's ad cookies (`_uetvid`/`_uetmsclkid` + a `c.bing.com` sync pixel) — denying keeps both legal docs' "no advertising cookies" claims true, heatmaps/replay are `analytics_Storage` so nothing is lost. Disclosure: privacy policy **v2.1** (published 2026-10-05, non-blocking `requires_reacceptance=false` + `requires_notification=true`) names Microsoft Clarity as a processor + documents the consent gating, hashed account id and withdrawal path; the static Cookie Policy page (`src/app/legal/cookies/CookiesClient.tsx`) lists the `ph_*`/`_clck`/`_clsk` cookies. NOTE: the DB `cookie-tracking-policy` doc v2.0 is **PUBLISHED** (published 2026-11-07; live-verified 2026-11-09 — the published version's "DRAFT FOR LEGAL REVIEW" paragraph was removed from v2.0). It predates the PostHog disclosure — a future version should document it.
- Grant/withdraw: `POST /api/legal/consent` `{purpose, action: "grant"|"withdraw"}` (default withdraw = back-compat) → `grant_consent` / `withdraw_consent` RPCs. Guard is intentionally TWO-way (migration `202610010003_grant_consent.sql` — consent must be as easy to give as withdraw); both transitions write AuditLog `GRANT_CONSENT`/`WITHDRAW_CONSENT`. UI: Settings → Legal & policies → Privacy & consent (two live switches — Analytics + Session replay; settings uses `syncLocal` after the server confirms, never a double-POST).
- Funnel events (no PII): `signup_submitted` (CreateAccount), `signup_completed`, `onboarding_completed`, `first_watch` (first credited heartbeat, one-shot in `analytics.ts`), `product_tap` (FeedNextClient both product-sheet openers). Privacy policy v2.0 (published 2026-10-01) discloses the PostHog cookies + processor; v2.1 (2026-10-05, same non-blocking flags) adds Microsoft Clarity.
- e2e: `tests/e2e/consent.spec.ts` — settings/API round-trip runs always; banner block self-skips without the key. To exercise the banner: `$env:NEXT_PUBLIC_POSTHOG_KEY='phc_...'; npx playwright test tests/e2e/consent.spec.ts` (next dev inherits the process env, so bundle and skip-check always agree).
- **Consent & Preferences Center (2026-10-06, revised 2026-11-26)**: `PreferencesDialog` (root class `.lg-consent`, replaces `ConsentBanner`) shows once per undecided state — locked "Strictly necessary" reasons + Analytics/Session-replay switches only. This dialog is tracking-only and always dismissible; it does NOT render a `Policies to accept` list and does NOT act as an accept-wall. Legal policy acceptance lives in signup/checkout/`PolicyUpdateManager`/`DeclinedContractBanner`. The dialog hides on credential pages + its own `/settings/legal/consent` page, defers to `PolicyUpdateManager` while `hasBlockingReacceptance`, and saves tracking choices (source `POPUP`). Signup checkbox → `recordSignupAcceptances()` (source `SIGNUP`); Settings shows switches + `acceptances[]` history from `GET /api/legal/status`; Cookie Policy page switches write the same store. No new tables.

## Deploy notes
- SP2 "App Performance & Hygiene" campaign (2026-10-08) CLOSED — all findings FIXED/WAIVED with evidence in the master ledger `.superpowers/sdd/2026-10-08-perf-hygiene/progress.md` (+ G1–G7 results); plan `docs/superpowers/plans/2026-10-08-app-performance-hygiene.md`; shipped: chrome request-storm cut (~20 rounds → ≤6), prod 9-page loads 175–898ms (was 14–30s), one-feed-realtime/windowed feed, DB pagination fixes (migrations `202610080001`–`202610080006`), hls.js dynamic import — `npm run test:visual` must stay at ZERO baseline updates after any rendering change.
- `service_role` was granted SELECT/INSERT/UPDATE/DELETE on all 15 public tables (migration `grant_service_role_admin_tables`) — required for admin API routes; keep service-role confined to server code in `apps/admin` only
- Old `/admin*` routes were removed from the main app; the 307 redirect to `NEXT_PUBLIC_ADMIN_URL` **is implemented** (`src/middleware.ts:294-304` + `adminRedirectTarget` at `:155`). Earlier notes (2026-09-20) said it did not exist because the var was missing from `.env.example` at the time — it is present now (`.env.example:98`) but still unset in `.env.local`, so `/admin*` 404s locally and only redirects where the var is configured.
- OneDrive `.next` EINVAL: build in a temp copy (`C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`) — proven approach. Same corruption 500s `next dev` mid-run (`MODULE_NOT_FOUND`/`ENOENT` under `.next/server`, surfacing as the AppBoot "couldn't reach Getnayi" overlay) — for local dev, robocopy the repo to `C:\Users\venug\AppData\Local\Temp\opencode\dev` (exclude `.next`/`node_modules`/`.git`), junction `node_modules`, and run `npm run dev` there.
- OneDrive `.next` is junctioned to `%LOCALAPPDATA%\getnayi\next-cache\{root|admin}\build` by `scripts/ensure-next-cache.mjs` (predev/prebuild, win32+OneDrive only). A `node_modules` back-link at the cache root (`...\next-cache\{root|admin}\node_modules`) is REQUIRED — Node realpath-resolves the junction, so bare `require()` from build output walks up from %LOCALAPPDATA%; the link sits OUTSIDE the build dir because the dev server wipes `distDir\node_modules` at compiler creation. If `.next` is ever a real dir again, re-run the script with the dev server stopped; if it reports CORRUPT, `Remove-Item -Recurse -Force .next` and restart.
- **Scheduled posting does NOT exist** (audit 2026-10-11, TODO-001). `Video.scheduledAt` + `idx_video_scheduled_due` ship in `202609250005_scheduled_posts.sql` and `publish_video` still takes `p_scheduled_at` (default null), but no worker/cron ever flips `PENDING → PUBLISHED`, so a scheduled post would sit in Settings → Media forever. The picker, the `scheduledAt` form field, the route's parsing and the `/help` FAQ entry were removed; `/api/videos` now passes `p_scheduled_at: null` explicitly so nothing can create that state. Do not re-add the UI without shipping the publisher.
- **Landing / waitlist / A-B are data-only** (TODO-010/011/012). The landing page is gone (`src/app/page.tsx` IS the feed); `WeeklyStrip`, `ABGate`, both waitlist forms and `landing.css` were deleted. `POST /api/waitlist` (main app; POST-only) and `GET /api/weekly` still exist but have **no in-app caller**, and the admin `Waitlist` console reads historical rows only — do not treat it as live. The admin `Landing A/B` console was DELETED on 2026-11-01 in the duplicate-code audit (page, `GET /api/landing-tests`, sidebar link and registry entry removed; the DB `landing_tests` table keeps its historical rows, and migration `202611010001` drops the orphaned `landing-tests` row from `admin_rate_limit_policies`). The `landing_view`/`waitlist_started`/`weekly_click` client event types were REMOVED on 2026-10-28 (BUG-011 re-verification): they never actually reached `interaction_events` — the GUID validator and the `record_events_batch_trusted` allowlist both dropped them — so the claim that the pipeline "worked end-to-end" was false. The admin Waitlist console still queries those event types for historical rows; do not re-add a producer without also extending the validator (non-GUID target branch) AND the RPC allowlist (new migration).
- `DELETE /api/me/delete` is a **permanent** 410 tombstone (TODO-021), not a temporary one: a stale PWA bundle or script must not reach the hard-delete path and bypass the 30-day grace window.
- **Direct Supabase auth deletions are swept daily** (migration `202611130001`): `park_orphaned_profiles()` (service-role, called from the existing `/api/cron/account-cleanup` 03:00 cron) finds `User` rows whose `auth.users` row no longer exists, soft-deletes their videos, anonymizes the row (email/username → `deleted_<id12>@getnayi.invalid`, `accountStatus=DELETED`), records the original email in `deleted_email_tombstones`, and writes `AuditLog`. One-off application: `node scripts/apply-park-orphans.mjs` (needs `pg` — `npm i --no-save pg`). This is what prevents a Google re-signup from resurfacing old data after a dashboard-level auth deletion.
- Cron plan rule: `vercel.json` always reflects the CURRENT Vercel plan (Hobby = each cron ≤ once/day; Pro = per-minute). `npm run verify:crons` enforces it in pre-commit + CI (default strict Hobby; `VERCEL_PLAN=pro` only while really on Pro). Hobby violators don't fail visibly — Vercel skips the deployment with no dashboard record (Oct 2026: two pushes lost). Profiles + incident in `docs/CRON_JOBS.md`.
- **Silent deploy skips on the main `shristadz` project (incident 2026-11-02)** — the same "push succeeds, nothing deploys" class as the cron rule above, but from the git webhook rather than a rejected schedule. Between 13:06Z and 14:18Z the main project created **ZERO deployments for 6 consecutive pushes** (`f7eb5ca5`, `86aa1f37`, `213cb794`, `8ddda5b4`, `9747f5f3`, `a9c5f3a5`); production stayed on `5f6d04a4` the whole time. Nothing failed — push 200, webhook looked delivered, no dashboard error, no `SKIPPED` deployment record. It was only found by probing production by hand: a merged SEO fix (`9747f5f3`, the `/temp-splash` noindex) sat undeployed while prod kept serving the old build. Decisive evidence: the **admin** project (`shristadz-ti2y`) deployed the *same* pushes at 13:28Z/13:53Z, so the repo, credential and webhook path were fine — only main dropped them. Account-wide that day: 116 deployments against Hobby's 100/day cap (max 74 in any rolling hour vs 100; max 40 per 5 min vs 60) — a likely contributor, **not** a confirmed cause of the skip. Recovery that worked: trigger by **git source** (`repoId` + `ref` + `sha`) via `POST /v13/deployments`, which built READY and re-aliased `www.getnayi.com` — `vercel redeploy` is NOT the fix, it rebuilds the previous (stale) deployment. **Correction (2026-11-02, measured):** the git-source path is *not* exempt from the Hobby cap — at 14:51Z the same `POST /v13/deployments` (via `npm run deploy:now`) was rejected with **`402 api-deployments-free-per-day`** while the rolling-24h count stood at **121** (61 main + 60 admin). So the earlier "it works while over the cap" reading was a coincidence of the window not yet crossing 100, not an exemption. The two-project repo burns the shared account cap twice per push; the cap genuinely blocks recovery once the rolling 24h crosses 100, and capacity then returns only as old deployments age out (≈ the timestamp of the 100th-newest deployment + 24h).
  - Detect: **`npm run verify:deploys`** (`scripts/verify-deploys.mjs`) compares the latest production deployment's commit to `origin/main` and names the undeployed commits. Exits 1 only on a real stale/no-deployment; "inconclusive" (deployed SHA no longer in main's ancestry after a rebase/force-push) passes silently, so it never cries wolf. **"building" is only reported when a deployment FOR THE PUSHED COMMIT exists and is fresh** — the age of the newest production deployment does *not* count, because on 2026-11-02 a fresh re-deploy of the *old* commit made the naive version claim "still building" for a push that had no deployment at all (false negative, reproduced by a test in `src/lib/deploy-drift.test.ts`). Needs network + a Vercel token (reads `auth.json`, or `VERCEL_TOKEN`) — deliberately NOT in pre-commit/CI. `--json`, `--ref <r>`, `--project <name>`.
  - Recover: **`npm run deploy:now`** (`scripts/deploy-now.mjs`, `--dry-run` to preview, `--yes` to skip the prompt) forces a production deployment of the current `origin/main` tip by git source and waits for READY.
  - Because detection is manual, **treat "pushed" as unproven**: after any push that must be live, run `npm run verify:deploys` (or confirm the commit on the Vercel dashboard) rather than assuming the webhook fired.

### Playbook — if this happens again (how to spot, verify, recover)

**Signals that a push may have been silently skipped:**
- The commit is on `origin/main`, CI is green, but the Vercel dashboard/API shows no deployment for it (latest production deployment's `sha` ≠ `origin/main` tip).
- `npm run verify:deploys` exits 1 and names undeployed commits.
- Comparing `GET /repos/{owner}/{repo}/deployments?per_page=30`: environment `Production – shristadz` has no row for recent SHAs while `Production – shristadz-ti2y` (admin) does — repo/credentials/webhook are fine; the main project dropped the webhook.
- `https://www.getnayi.com/api/version` build digest unchanged across the pushes.

**Verify first (never jump to recovery):**
1. `git fetch origin` and confirm `origin/main` is what you expect.
2. `npm run verify:deploys` — it distinguishes real staleness (exit 1) from "building" / "inconclusive" (pass), so it won't cry wolf after a force-push/rebase.
3. Cross-check the Vercel deployment list for the main project (see above).

**Recover (the supported fix):**
- `npm run deploy:now -- --yes` — force-deploys the current `origin/main` tip **by git source** (`POST /v13/deployments` with `repoId` + `ref: "main"` + `sha`), waits for READY, and re-aliases `www.getnayi.com`.
- **Do NOT use `vercel redeploy`** — it rebuilds the *previous* (stale) deployment and will never bring the missing commits forward.
- It is **not** exempt from the Hobby 100/day deployment cap: on 2026-11-02 the git-source path itself returned `402 api-deployments-free-per-day` once the rolling-24h count crossed 100 (122 that day: 61 main + 60 admin). The earlier recovery succeeded only because the window had not yet crossed. If `deploy:now` returns 402, the cap is the blocker — use the **deploy-hook recovery** below.
- **Over-cap recovery — a deploy hook (the lever that worked, 2026-11-02).** `api-deployments-free-per-day` counts **API-created** deployments only; a **git-triggered** build is not counted. A deploy hook is exactly that, so it deploys while the API path is 402. Verified that day: the admin project built the same commit `src=git` *while over the cap*, and triggering a hook on main produced `BUILDING → READY <sha> src=git`. Bounded procedure (create → trigger → **delete**):
  1. `npx --yes vercel@latest deploy-hooks create tmp-recovery --git-branch main`
  2. `npx --yes vercel@latest deploy-hooks list --json` → copy the `url` for `tmp-recovery` (the create response echoes the *project*, not the hook — the list is the source of truth)
  3. `curl.exe -s -X POST <hook-url>` → expect `{"job":{"id":"…","state":"PENDING"}}`
  4. **Delete it immediately:** `npx --yes vercel@latest deploy-hooks delete <hookId> --yes` (the id, not the url). A hook URL is an unauthenticated deploy trigger — never leave one behind; confirm `deploy-hooks list --json` reports `"hooks": []`.
  - Poll `npm run verify:deploys` (or the project's deployment list) until the pushed SHA is `READY`. The hook adds no cron/CI wiring, so there is nothing to keep in the repo.
  - Do NOT reach for `vercel deploy --prebuilt` or an alias swap as a dodge: the preview *target* returns the same 402.

**Confirm success:**
- `npm run verify:deploys` reports `production is current on shristadz (<sha>)`.
- `https://www.getnayi.com/api/version` returns a *new* build digest (the old one is opaque; it only matters that it changed).
- `https://www.getnayi.com/` returns 200.

**Last-resort only:** if even the deploy-hook path fails (hook creation unavailable, or the git webhook itself is disabled at the repo level), wait ~24h (the cap's `reset` timestamp from the 402 body, e.g. `1793719061807` → `2026-11-03T15:17:41Z`) and re-run; the code on `origin/main` is still safe — production remains functionally complete unless the missing commits are non-devDependency changes.
- **CI was red on every commit until 2026-10-18** — all three workflows (`ci.yml`, `visual.yml`, `secret-scan.yml`) had **zero green runs in the last 120 runs**. Two structural causes, fixed in `c709ab89`: (1) `npm test` is `vitest run && vitest run --config apps/admin/vitest.config.ts`, i.e. it runs the admin suite too, and that suite resolves `class-variance-authority` out of `apps/admin/node_modules` (only `apps/admin/package.json` declares it — the root lockfile does not carry it at all), but the admin `npm ci` ran on the step AFTER `npm test`, so the directory did not exist when the tests executed → install now precedes the tests it feeds; (2) `visual.yml` ran `ubuntu-latest` while every committed baseline is `-win32.png`, so all 10 cases failed with "A snapshot doesn't exist … writing actual". `visual.yml` is now **on-demand only** (`workflow_dispatch`), because hosted runners cannot reproduce local pixels: `windows-latest` finds the `-win32` baselines but still differs ~92-98% (its font/DPI stack), whereas the same suite run locally with env withheld diffs only 4-11% — proving the gap is the renderer, not the code and not the missing Supabase env. Re-baselining in CI was rejected: it would make LOCAL runs fail instead. `npm run test:visual` locally remains the authoritative gate (see Completion gate). `secret-scan` is also a false red: gitleaks logs "no leaks found" every run and the job dies only on GitHub's artifact quota — 154 artifacts / 706.5 MB against the 500 MB free cap, all deleted 2026-10-18; usage is recalculated every 6-12 h, so that workflow can keep reporting the quota for a while after.

## Responsive composition (UNIVERSAL — 3 device classes, never mixed)

One layout system across the whole app; feed is NOT special-cased anymore.

- **Mobile (<768px)**: immersive base. BottomNav (`sh-nav` / feed `fn-nav`), in-video ProductDock (`fn-dock`), 520px `sh-main`. Never show sidebar/panels here.
- **Tablet (768–1023px)**: SAME system as desktop — `SideNav` (232px) on every page incl. `/feed`; bottom nav hidden (`chrome-bottom` display:none ≥768px, PersistentChrome measures height 0). Feed = SideNav + 440px stage; the `.fn-dt-right` product rail is **container-driven** (M17): it renders when the feed row has ≥720px of content (viewport ≥952px with the 232px sidebar), otherwise products return to the in-video `fn-dock` (rail hidden <952px content). `deriveFeedGeometry` suppresses the dock exactly when `hasRail` is true (CSS `@container fn-feed` is the single source of the rail's visibility).
- **Desktop (≥1024px)**: same SideNav system, plus —
  - Feed: `.fn-root` flex row = 440px video stage + `.fn-dt-right` product panel (max 340px) right of stage; `fn-dock` hidden via CSS; `deriveFeedGeometry` desktop flag releases dock/nav reservations
  - Browse pages: TWO universal measures only — `960px` wide (discover/search/trending/category/product/static/upload) and `720px` narrow (profile/settings/activity/alerts/saved/brand/creator). Grids max 4 columns. Do NOT re-introduce 1120px or 5-col grids — they read "giant cards".
  - `/video/[id]`: capped stage `max-width: (100dvh-48px)*9/16`, 16px rounded frame, centered in content column
  - Viewport-fixed chrome clears the sidebar at ≥768px: `fn-sheet`/`ui-sheet-panel`/`ui-toast-wrap`/`vp-cm-composer-wrap` all use `left: 232px`
  - `--sh-navcol: 232px` fallback matters: `.sh-sidenav` renders OUTSIDE `.sh-root` on /feed, so never remove the `var(--sh-navcol, 232px)` fallback
- Breakpoints are 768 (tablet) and 1024 (desktop) everywhere — no other ad hoc breakpoints for page composition.

## Design (locked — see DESIGN.md; tokens live in src/design-system/)
- **Fonts: Bricolage Grotesque (display) + Instrument Sans (body)** via `next/font/google` `var(--font-display)` / `var(--font-body)` `display:swap` — `src/design-system/typography.ts` + `src/app/layout.tsx` + `src/app/globals.css` + `src/features/feednext/feednext.css`. System stack is FALLBACK only: `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto` — never primary. FONT INVARIANT: `next/font/google` import + `html className` carrying `displayFont.variable` + `bodyFont.variable` + `typography.fontFamily.sans[0]==var(--font-body)` + `typography.fontFamily.display[0]==var(--font-display)` + `globals.css var(--font-body)` — break any → fix or update `DESIGN.md Typography invariant` + guards.
- Pure black canvas: `#000000`; SOLID charcoal surfaces `#111318` / `#18191F` (no translucent white fills)
- One accent: vermillion `#E8491D` (filled CTA `#C93E17`) on the single primary CTA of a surface ONLY (Upload, Sign in, Post, Save changes). Legacy orange `#FF6A00` is banned (fails contrast) — see DESIGN.md.
- Like `#FE2C55` pink, Verified `#D7D9DE` neutral gray (conventional; no blue anywhere)
- Radius: rmd `12px` on buttons/cards/inputs; pill `full` reserved for chips, toggles, avatars
- Tokens only: `colors`, `spacing`, `typography`, `zIndex` from `src/design-system/` — no raw hex, no ad hoc utilities
- Empty/loading/error states use monochrome Lucide icons + title + body — no custom illustrations (enforced by `npm run verify:illustrations`)
- Frosted glass overlays on video: `rgba(255,255,255,0.12)` + `backdrop-filter: blur(20px)`
- No glassmorphism on solid bg, no uppercase labels, no colored CTAs on product cards

## Completion gate (mandatory — no exceptions)

- After ANY change that can affect rendering, `npm run test:visual` MUST pass before the task is reported complete. "It should be identical" is a claim; the suite is the proof.
- Refactor/token/CSS work that must be pixel-identical (e.g. design-token aliasing): `test:visual` must pass with ZERO updated snapshots. If it fails, fix the code — never touch the baselines.
- `:update` is allowed ONLY for an intentional redesign, and only with: (1) every changed PNG inspected, (2) new baselines committed in the same commit as the code. Forgetting the PNGs breaks CI for the next run — treat missing baselines as an incomplete task.
- The full gate before sign-off: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual` (+ `npm run build` in the temp copy for structural CSS/token changes).

## Conventions
- Server components by default; `"use client"` only when needed
- Mobile-first, snap-scroll feed
- No comments in code unless asked
- No checkout/cart/payments in Phase 1 — external links only

## Secrets & pushing to GitHub (mandatory)
- **No sensitive data is ever pushed.** Read `docs/security/GITHUB-PUSH-GUIDELINES.md` before any `git add`/`git commit`. If it authenticates to a service, it belongs in `.env.local` (gitignored) or Vercel env — never in tracked files.
- Pre-commit guard is installed: `.githooks/pre-commit` (active via `core.hooksPath=.githooks`) + `.github/workflows/secret-scan.yml` (gitleaks on push/PR). If the hook blocks, do not bypass.
- `.env.vercel`, env backups/stale copies, `opencode-venu.json`, `pentest-reports/` are gitignored. Never reference secret values in docs/AGENTS.
- Known history incident: Google API key in `opencode.json` @ `5058ac07` — rotation + history purge per `pentest-reports/GETNAYI-FINDINGS.md` F-01.

## PWA
- Install prompt is engagement-gated (`src/lib/pwa/engagement.ts`): shows after 3 videos watched or first like, never on a timer. Suppressed forever after install (`getnayi-pwa-installed` key).
- Unread count syncs to the home-screen icon badge via `AppBadge` (navigator.setAppBadge).
- Manifest has `share_target` → `POST /upload/share` redirects to `/upload` and prefills the caption.
- Bunny uploads are resumable (tus) — do not regress this; it is the native-parity trust feature for creators.
- Brand system: ONE master mark (pure SVG geometry, no fonts) in `public/brand/` — `getnayi-mark.svg`, `getnayi-logo.svg`, `getnayi-wordmark.svg`, `notification-icon.svg`, `splash-logo.svg`. Rasters in `public/icons/`, favicons, `apple-touch-icon`, `public/splash/`, `public/social/og-image.png` are shipped assets — already correct, never regenerate.
- `npm run pwa:brand` (`scripts/render-brand.mjs`) is RETIRED (DESIGN-003, 2026-10-13): the generator's glyph geometry and splash/OG compositions predate the current masters, so running it would overwrite correct assets with stale output. The script refuses to run without `--allow-master-rewrite`, which exists only for a future full re-authoring — never for routine use. Do not "fix" the guard by deleting it; re-author the generator first.
- Push notification badge uses the monochrome glyph (`/icons/notification-monochrome.png`); Android tints it automatically.
- iOS PWA limits are accepted: push needs the two-step opt-in, no background sync. Re-engagement fallback for iOS is WhatsApp, don't try to engineer around Safari.

## Bunny Image CDN (pull zones — PARTIALLY ACTIVE)
- `src/lib/image.ts` rewrites avatar/thumbnail URLs through Bunny Optimizer pull zones ONLY when `NEXT_PUBLIC_BUNNY_{STORAGE,STREAM}_IMAGE_CDN` are set; otherwise all URLs pass through unchanged.
- ACTIVE (switched 2026-11-25 to the Bunny account also used by `mole`): `getnayi-images.b-cdn.net` (pull zone id 7032840, storage zone `getnayi-storage` id 2065395, region DE) serves avatars with the Image Optimizer ENABLED. `NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN=getnayi-images.b-cdn.net` in `.env.local` and in Vercel as Config — `NEXT_PUBLIC_*` vars cannot be Secrets. Its referer allowlist includes `getnayi.com, www.getnayi.com, localhost:3000, 127.0.0.1` plus the staging hosts.
- Transforms use Bunny's Dynamic Images API — QUERY params, NOT path segments: `?width=100&height=100&aspect_ratio=1:1&quality=85&format=webp` (path-style `/width=100/...` is legacy and 404s). `fit: "cover"` maps to `aspect_ratio=W:H` (center crop).
- **Stream and Storage are separate surfaces — do not assume one CDN's referer rules cover the other:**
  - STREAM: library `812262`, CDN `vz-4d93701c-b4b.b-cdn.net` (`BUNNY_STREAM_CDN_HOSTNAME`, mirrored to `NEXT_PUBLIC_BUNNY_STREAM_CDN_HOSTNAME` at build time). Stream keys come from `mole`'s env. Playback URLs are unsigned here (`NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN` is empty); any referer protection is configured in the Bunny dashboard, not in this repo.
  - STORAGE: zone `getnayi-storage` (id 2065395, region DE), optimizer-enabled pull zone `getnayi-images.b-cdn.net` (id 7032840). `BUNNY_STORAGE_API_KEY` is the zone password — `mole`'s env does not contain it; read it from `GET https://api.bunny.net/storagezone/2065395` with the account API key.
  - Retired 2026-11-25: old library `714270` / `vz-7dd18b9a-902.b-cdn.net`, old storage zones `onelasttry` / `ONELASTTRY.b-cdn.net` and `shristyz.b-cdn.net` (pull zones 6223755 / 6295025). The old pull zone is unconfigured and its files are gone, so no media migration was possible or performed.
- Stream thumbnails stay native: `NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN` is EMPTY, so signed `?token=&expires=` thumbnail URLs pass through unchanged. Signed URLs are inert-but-harmless. Bunny Stream video status 4 = ENCODING FINISHED (5+ = failed).
- Webhook IPs: `BUNNY_WEBHOOK_ALLOWED_IPS=188.114.96.0/20,2a06:4840::/30` set in `.env.local` (verified via API 2026-09-21).
- `next.config.js` mirrors server-side `BUNNY_*_CDN_HOSTNAME` → `NEXT_PUBLIC_BUNNY_*_CDN_HOSTNAME` at build time so `image.ts` (client-safe) can match origin hostnames.
- Dashboard/API access: account API key + Stream keys live in `mole`'s env / conversation only (NOT in repo). To re-verify the optimizer: `GET https://api.bunny.net/pullzone/7032840` with `AccessKey` header → `OptimizerEnabled: true`.

## Rate-limit store (Upstash)
- `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set in Vercel env and `.env.example`. When unreachable (QA-6 audit 2026-09-13), `src/lib/rate-limit-store.ts` silently falls back to per-process memory — limits still enforce per-instance but NOT globally across warm serverless instances. If logs show `[rate-limit] Upstash unavailable, using in-memory fallback`, check the REST URL/token first; do not treat the fallback itself as the bug.

## Creator funnel & Elite grants (shipped 2026-10-16/17)
- **Capability rule** (`hasCreatorCapability`, `src/lib/entitlements.ts`): `role∈{CREATOR,ADMIN} OR (BRAND AND EXISTS approved CreatorApplication)`. Every creator gate keys off it. There is **no** `has_creator_capability()` Postgres function — SQL that needs the rule inlines the same predicate rather than calling an RPC that does not exist.
- **Application form is intent-gated**: the creator form renders ONLY under `/settings/billing?intent=creator`, and that route hides `ComparisonTable` + `EliteStrip` so a surface never shows two plan lists.
- **Elite is requested, never sold.** `checkout` 404s on `ELITE` by design and must keep doing so. Funnel: creator `POST /api/creator/elite {action:"request"}` → admin approves with a **chosen duration** (1-3660 days, no charge) →
  - holder on **FREE**: applied immediately (`state=ACTIVE`, `apply_plan_event` `MANUAL_GRANT` with `p_renews_at` = grant end)
  - holder on **PRO/GOLD**: `state=OFFERED` and their plan is **untouched** until they personally accept
  - **accept** is the ONLY action that can end a paid plan. It warns "no gold or silver will be now longer available" behind an acknowledgement checkbox, and best-effort cancels the Razorpay subscription immediately (`cancelSubscriptionAtCycleEnd(id, {immediate:true})`) — reading `providerRef` BEFORE the RPC, because the old sub id is unrecoverable once the plan has flipped. A Razorpay failure must never undo the accepted switch; it logs loudly and still returns 200.
  - **reject** requires feedback and is never a dead end — a new request may be filed.
- `apply_plan_event` is the only writer of `User.plan`/`planStatus` (`protect_user_plan` invariant), so Elite must not become a second writer. Plan 2 added an optional 9th arg `p_renews_at` (default `null` = the original 30-day logic), reserved to `MANUAL_GRANT`/`MANUAL_REVOKE`. The migration **drops the 8-arg signature AFTER creating the 9-arg one**: a 9th parameter is a NEW signature, so `create or replace` alone would only have added an overload and left every existing caller silently resolving the old body.
- **Expiry rides the existing cron.** `reconcile_subscriptions` gained an Elite sweep that runs FIRST (so a row is never double-processed) and an additive `eliteExpired` return key; `checked`/`expired` keep their original names and meaning because the cron route reads them with `?? 0`.
- `EliteGrant` (RLS read-own, one open row per user via a partial unique index) stores the request/grant. Its `feedback` column doubles as the admin's approval note, so the API exposes it as `rejectionReason` only when `state='REJECTED'` — otherwise the sheet would show an approval note under a "Rejection reason" heading.
- Admin console: `POST /api/applications/elite/[id]` → `decide_elite_request`, approve requires `durationDays` (400 without). **Both** types files must be updated together — `src/types/database.types.ts` and `apps/admin/src/types/database.types.ts` are byte-identical copies, and the two apps cannot import across each other's build roots.

## Design Taste Skill (MANDATORY)

Every agent MUST load and use the `design-taste-frontend` skill before generating UI components or pages. This skill enforces premium, anti-slop frontend engineering standards including:

- Brief inference before touching code (reading page kind, vibe words, references, audience, brand assets, quiet constraints)
- Three dials configuration (DESIGN_VARIANCE, MOTION_INTENSITY, VISUAL_DENSITY) with baseline 8/6/4
- Proper design system selection from official packages (Fluent UI, Material Web, Carbon, Radix Themes, shadcn/ui, Tailwind v4)
- Typography rules (no Inter default, preferred Geist/Outfit/Cabinet Grotesk/Satoshi, serif discipline for editorial/luxury only)
- Color calibration (max 1 accent color <80% saturation, NO purple/blue neon glows "LILA rule", one palette per project, LILAC RULE, premium-consumer palette bans)
- Layout discipline (hero viewport fitting, max 2-line headlines, section-layout-repetition ban, eyebrow restraint - max 1 per 3 sections, zigzag alternation cap, bento cell count rule, no split-header)
- Image asset strategy (image-gen tool priority, real photos second, banned div-based fake screenshots)
- Content density discipline (short headlines ≤8 words, subtext ≤25 words, no data-dump sections, copy self-audit mandatory, fake-precise numbers flagged)
- Motion guidelines (GSAP canonical patterns for sticky-stack and horizontal-pan, forbidden animation patterns like window.addEventListener scroll listeners)
- Performance & accessibility guardrails (animate transform+opacity only, reduced motion honor, dark mode dual-mode, Core Web Vitals targets)
- AI tells list (NO neon glows, NO pure #000000, NO oversaturated accents, NO custom cursors, Inter as non-default, oversized H1s)

Load via: `[skill]({"name": "design-taste-frontend"})`

**Precedence:** DESIGN.md + `src/design-system/` tokens + these locked rules WIN over the skill's generic rules. The project deliberately locks pure `#000000`, system fonts, and the orange accent — the skill's AI-tell list is a smell check, not a brand override. Redesigns are audit-first (run the skill's brief inference on the current surface before touching code).

Before outputting any UI code, state your "Design Read" in one line: **"Reading this as: \<page kind> for \<audience>, with a \<vibe> language, leaning toward \<design system or aesthetic family>."**

## Knowledge graph (graphify) — OPTIONAL

- The repo knowledge graph lives at `graphify-out/graph.json` (scope: `src/` + `apps/admin/` only; `.graphifyignore` is authoritative for the corpus).
- **The checked-in graph is stale (verified 2026-10-13):** `graph.json` still carries nodes and import edges for files that no longer exist — `src/app/(main)/profile/ProfileClient.tsx`, deleted in the `ProfileNext` migration, is one (see DEBT-022 in `docs/audits/tech-debt.md`) — because `graphify update .` has not been re-run since. Prefer `grep`/`glob` for file-level questions until someone with the CLI rebuilds the graph, then delete this note.
- **Graphify is a convenience, not a gate.** If the `graphify` CLI is available on PATH, you MAY use it to orient quickly:
  - `graphify query "<question>"` — scoped subgraph (BFS from matched nodes); add `--budget 4000` for more output
  - `graphify path "<Symbol A>" "<Symbol B>"` — how two nodes connect
  - `graphify explain "<concept>"` — focused concept breakdown
- **If graphify is NOT installed or fails, do NOT wait for it or try to install it.** Immediately fall back to standard exploration: `grep`, `glob`, `read`, and the `task` tool (explore subagent). Never block a task on graphify availability.
- **New/changed files join automatically** (when graphify is installed): git hooks (`graphify hook install`) do an incremental AST rebuild after every commit (log: `~/.cache/graphify-rebuild.log`). After a real refactor run `graphify update .` manually (AST-only, no LLM cost).
- Never index vendored/skill directories — if the corpus scope needs to change, edit `.graphifyignore`, never delete it.

> **Hand-maintained note (2026-10-13, DEBT-021):** the block below is verbatim template output. The only copy of its generator in this repo ships with the admin app — `apps/admin/node_modules/next/dist/server/lib/generate-agent-files.js` (Next 16.3.1); the root app is on Next 15.5.26, which has no such file, so the bare `node_modules/next/...` path inside the block does not resolve from this directory. `hasCurrentAgentRules()` currently returns true for both `.` and `./apps/admin`, so an upsert rewrites nothing — edit **outside** the markers (here) and never inside them, because that mismatch is the only thing that makes the generator write.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
