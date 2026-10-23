# Changelog

## 0.3.5 — 2026-10-23 — Onboarding redesign (4-screen read-first flow)

**Onboarding** — The slide-deck client is replaced by a server-fed, 4-screen read-first flow. **Welcome** renders the ink-cropped `getnayi-wordmark-tight.svg` (mark → text fallback) above three creator lanes drawn from a daily-random pool (published-video creators deduped and Fisher–Yates-shuffled on a UTC-day seed — nothing hardcoded, degrades to decorative tiles when the pool is empty). **Interests** shows only live `Category` rows (min-3 gate, gradient fallback for tiles without photos, graceful empty state — no seeded fallback list). **Username** probes `/api/username/availability` on a 300ms debounce with green "Available!" / red reason states and safe suggestions reusing `isReservedUsername`. **Intent** offers three explicit exits — Launch Discovery Feed → `/feed`, Create & earn → `/settings/billing?intent=creator`, Feature your brand on Deals — and never elevates a role. Every step checkpoints `set_my_onboarding_step` so the flow resumes where the user left off.

**Platform** — `complete_my_onboarding(...)` grows a 4th executable param `p_categories text[]` (column `preferredCategories`; migration `202610230001_onboarding_categories.sql`, applied idempotently and self-verifying; only slugs that survive sanitisation cross the wire). The legacy `OnboardingClient` slide deck and its tests are deleted; the old slides CSS is peeled except classes still consumed by creator setup/application surfaces; the welcome fallback asset `getnayi-mark-v2.svg` snaps its dot from legacy `#FF6A00` to the locked `#E8491D`. Visual baselines for `/onboarding` re-baselined (mobile + desktop, everything else zero-diff).

**Responsive shell (post-ship fix)** — The shell adopts the mobile-first centered-card strategy across all three device tiers: mobile (<768px) stays full-bleed `100dvh` with `max()`-enabled safe-area insets on the topbar/progress/footer (44px chrome rows, 20px side padding, bottom CTA never clipped by the browser toolbar area); tablet (768–1023px) and desktop (≥1024px) center a floating elevated card — 480px/670px-mind, radius 28px, hairline border, double-elevation shadow — with 28px/32px inner padding and the progress rows finally sharing the card column (the full-bleed 1280px topbar is gone). The centering root cause was structural: the flow's keyed re-mount wrapper was a plain `<div>` inside the flex body, so the screen's `flex: 1` resolved against a content-height parent and every screen anchored to the top with dead space below — the wrapper is now `.au-onbStep` (flex chain intact) and screens center both axes; `au-onbStage` loses its flex-grow so the whole group centers (verified 186px/187px split on mobile). Interests tiles scale 96px mobile → 112px tablet → 116px desktop with a lighter radial sheen for the null-photo gradient fallback; welcome lanes scale 64×96 on the card.

**Tests** — Unit: suggestions, shell, and the three screens land 25+ new cases across 7 files (flow completion asserted as the exact 4-arg RPC call). e2e: both onboarding walkers ported to the new DOM (`Get started` → first three tiles → `Continue` → username → intent), creator-billing and viewer-exit assertions retained; onboarding-facing suite 20/20 against the real flow; the stale `path-screen.spec.ts` carousel walk (old 6-screen DOM, 3 failures after redesign) is rewritten against the mode cards + intent footer CTAs with the DB-level role/intent assertions kept; the guest-feed smoke test's instant `isVisible()` is replaced by a retrying `or()` assertion (it raced the boot splash and read a black page). Build gate: a directed `@ts-expect-error` (reason-tagged, per d10ebb88's pattern) clears the untyped-client `ensureDealCategory` insert that `next build`'s type-check could not resolve — the typed-`Database` service client remains the eventual fix.

## 0.3.4 — 2026-10-06 — Consent & preferences center

**Privacy** — one-time preferences dialog replaces the 2-button consent banner: locked "Strictly necessary" list with reasons, real switches for Analytics and Session replay only, and a `Policies to accept` list driven by `get_my_legal_status` (required + published + audience-matched). Save stays disabled until every required policy is ticked; the dialog cannot be dismissed until then and never returns once decided. Acceptances persist with version, source and IP (`POPUP`), the signup Terms/Privacy checkbox now actually records `SIGNUP`/`CHECKBOX` acceptances (it previously saved nothing — the biggest gap), Settings gains tracking switches + "Policies you've accepted" history, and the Cookie Policy page's decorative toggles now drive the live consent store (marketing/ad-partner rows removed — no such cookies exist).

## 0.3.3 — 2026-10-05 — Microsoft Clarity (consent-gated) + privacy policy v2.1

**Analytics** — Microsoft Clarity rides the same `ANALYTICS` consent as PostHog: `startClarity()` injects the official `clarity.ms/tag/<id>` stub only from the granted branch of `applyAnalyticsConsent()` (zero requests to clarity.ms before "Accept all"), a later withdraw calls `clarity("consentv2", denied)` — Clarity's no-consent mode — instead of unloading the tag, and `identifyUser()` sends `clarity("identify", <uid>)` (hashed client-side) so recordings filter by account. Clarity has no web reset API, so `resetAnalytics()` cannot clear that identity; the next identify on the browser overwrites it. `CLARITY_GRANTED` sends `ad_Storage: "denied"`: Getnayi runs no advertising, and granting ad storage is exactly what makes Clarity set Microsoft's ad cookies (`_uetvid`/`_uetmsclkid` + a `bing.com` sync pixel) — heatmaps/replay are `analytics_Storage`, so nothing is lost. Verified live: tag + `clarity.js` 200, `/collect` 204, `_clck`/`_clsk` set, zero `bing.com` requests. CSP `script-src` allowlists `https://www.clarity.ms`; env `NEXT_PUBLIC_CLARITY_PROJECT_ID` (missing = inert, same toggle pattern as the PostHog key).

**Legal** — Privacy policy **v2.1** published (non-blocking: `requires_notification=true` → 127 in-app notifications, `requires_reacceptance=false`, v2.0 superseded): Microsoft Clarity added to the section 4 processor list, plus a section 2 paragraph on the consent gating, the hashed account identifier and the withdrawal path. The static Cookie Policy page (`/legal/cookies`) now lists the cookies the app actually sets — `ph_*_posthog`, `_clck`, `_clsk` — instead of Google `_ga`/`_gid`, which it never set.

## 0.3.2 — 2026-10-04 — Consent-gated analytics, billing plan gating, SEO self-canonicals

**Consent & analytics** — PostHog is now strictly opt-in: a consent banner (Accept all / Only necessary) appears after 700ms while `NEXT_PUBLIC_POSTHOG_KEY` exists and stores two purposes (`ANALYTICS`, `OPTIONAL_TRACKING`) in localStorage, mirrored to `user_consents` rows via the two-way `grant_consent` / `withdraw_consent` RPCs (migration `202610010003_grant_consent.sql`, AuditLog on both transitions). Unknown = nothing loads; `AnalyticsTracker` captures manual `$pageview`s (pathname only) and identifies the user from `/api/me`; session replay stays off until both purposes are granted; every sign-out site calls `resetAnalytics()`. Funnel events added (no PPI): `signup_submitted`, `signup_completed`, `onboarding_completed`, `first_watch`, `product_tap`. e2e: `tests/e2e/consent.spec.ts` (banner block self-skips without the key).

**Billing** — The plans page now gates upgrade CTAs by entitlement: once entitled to PRO/GOLD the FREE and lower tiers disappear, the current plan carries a "Current plan" tag, the highest sellable tier gets a "Your highest plan" note, and ELITE renders as an invite-only strip outside the grid (1-column mobile, 2-column ≥1024px). Checkout, cancel and verify flows untouched.

**SEO** — Indexable routes emit a self-canonical URL instead of canonicalising to a redirect target; sitemap coverage extended.

**Auth & MFA** — Unified 8–128 password policy with live checklist; honest signup verification flow with a permanent duplicate-account guard; email-code ON state surfaced properly (badge, no lingering input, red destructive turn-off); recovery codes consumed via compare-and-swap (SEC-07); failed-MFA telemetry plus `security_events` repair; forced-colors fixes for the primary CTA and OTP focus ring.

**Platform** — Deploy-driven PWA updates; ZeptoMail disposition-code parsing (acceptance vs delivery documented); plan-aware cron gate (`npm run verify:crons` in pre-commit + CI — Hobby skips deployments with too-frequent crons and leaves no dashboard record); security-page email-style states; password-manager autofill and one-video-per-swipe; e2e suite green at 99/99 with a `/login/mfa` visual baseline; the visual harness now pins `NEXT_PUBLIC_POSTHOG_KEY` off so the consent banner can never flake `/offline`.

## 0.3.1 — 2026-09-30 — Resend cooldown matches Supabase's OTP window

**Sign-in** — The resend countdown on the two-factor screen now runs for **60 seconds instead of 45**, matching Supabase Auth's hard-coded 60-second per-recipient resend window (the dashboard exposes no field to lower it). Previously the first "Resend code" click could fire before Supabase would accept a second code and fail; now the button only reappears when a resend can actually succeed. Tests and the manual verification checklist updated to match.

## 0.3.0 — 2026-09-30 — ZeptoMail migration + MFA screen redesign

**Email** — Transactional mail (payment confirmations, cancellation notices, expiry reminders) now goes through **Zoho ZeptoMail** (India data center) instead of Resend: `src/lib/email.ts` posts to `cpaas.zoho.in` with a paste-tolerant API key (accepts the `Zoho-enczapikey`/`Bearer` prefixes the dashboard hands out), validates `EMAIL_FROM` and falls back to the verified `alerts@getnayi.com` sender instead of failing every send, logs rejected responses (status + body), and aborts a hung request after 5s so payment webhooks never stall. Supabase Auth SMTP (login/reset codes) moved to `smtp.zeptomail.in`. Env: `ZEPTOMAIL_API_KEY` + `EMAIL_FROM` (set in Vercel prod + preview).

**Sign-in** — The two-factor challenge screen (`/login/mfa`) was redesigned: a six-cell code display with visible keyboard focus, a recovery-code mode, a 45-second resend countdown, and the destination email shown in the copy. Refreshing the page no longer burns login-code quota — auto-send is locked per tab-session and the countdown resumes instead. Server rate-limit responses back off into the countdown, rejected actions show a retryable error instead of freezing the screen, errors clear when switching between code and recovery mode, the page loads session and MFA flags in one round-trip, and the post-verify redirect is re-validated server-side.

**Security & platform** — `next` 15.5.21 → 15.5.26 (npm audit fix); the third-party `robin` GitHub workflow pinned to a signed release commit instead of floating `@main`.

**Tests** — 37 new tests (18 for the mail transport contract, 19 for the MFA screen running under jsdom, since React 19 form actions don't fire under happy-dom); suite now 433 passing.

## 0.2.0 — 2026-08-24 — Growth loop (f3a58d4)

**Referral** — `?ref=` captured on landing (`ReferralCapture`) and auto-claimed on signup/login (`claim_referral` RPC) via `ReferralAutoClaim` in `(main)/layout`.

**Landing & trust** — `/` is a real landing (H1 500+ chars, WaitlistForm, ABGate A/B), `ABGate` stores `getnayi:ab-variant` + `landing_view` event. `/about` ~700 chars, `/contact` ~500 chars + trust disclosure, JSON-LD Organization + WebSite + SoftwareApplication, `viewport maximumScale:5`.

**Upload & categories** — Category & audience cover always visible, cover under Video, dual photos (store `imageUrl` + required `realImageUrl`), disclosure chip `SELF_PURCHASED/AFFILIATE/PAID_PARTNERSHIP`, `imageUrl text`, Bunny upload `products/{userId}/{ts}{ext}` + admin transfer `POST /api/categories/[id]/transfer`.

**Agentic** — `proxy.ts` `Vary: User-Agent, Accept` (merged with `rsc` vary), `Accept: text/markdown` → `/api/markdown`, `/llms.txt`, `/opengraph-image`, `/404` markdown.

**Growth — 14 routes**
- SEO: `lib/bestQueries.ts` 8 slugs, `GET /api/products/[id]/dupes` (60/min, revalidate 120), `DupesSection` “Same vibe, kam daam”, `/best/[slug]` `revalidate 3600`, `sitemap.ts` bestRoutes.
- Q&A: `ProductQA` + `POST/GET /api/products/[id]/questions` on `product_questions` (42P01-safe).
- Alerts: `POST /api/alerts` + `DELETE /api/alerts/[id]` on `saved_product_alerts`, `/alerts` page, Profile → Price alerts.
- Compare: `compareStore.ts` (`getnayi:compare`, max 3), `CompareTray` in layout, `/compare?ids=` + `CompareClient` verdict grid.
- Affiliate: `GET /api/r/affiliate?to=` (adds `src=getnayi aff_ref` + 302, logs `affiliate_clicks`→`referral_events` fallback), `ProductDetailClient` Shop CTA via it.
- Weekly: `GET /api/weekly` (last 7d top 10), `WeeklyStrip` “Is hafte ka before-you-buy” on discover, now emits `weekly_click` via `batch-events`.
- Cohorts: `GET /api/cohorts/d7` (main + admin service-role) cohort 7–8d ago vs `interaction_events` 24h → `apps/admin/(panel)/cohorts`.
- A/B: `ABGate` + `GET /api/landing-tests` (views/waitlists/conv from `interaction_events`) → `apps/admin/(panel)/landing-tests`.
- Brand: `GET /api/brand-dashboard` (ProductLink.viewCount + `referral_events:affiliate_click` 30d) → `apps/admin/(panel)/brand-dashboard`, grouped under Growth in `AdminSidebar`.
- Watermark: `GET /api/videos/[id]/watermark`.
- Hygiene: `tsconfig.json` excludes `apps/admin` + `supabase/functions`, junk clean (GETNAYI war-room, feed preview pngs, design-preview, venu files).

**Fix** — `proxy.ts` Vary merge fix; `batch-events.ts` + `events/batch` now accept `weekly_click`/`landing_view`.

## 0.1.0 — initial
