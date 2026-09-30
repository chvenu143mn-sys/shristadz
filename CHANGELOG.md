# Changelog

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
