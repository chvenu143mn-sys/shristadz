# Getnayi — Video-First Product Discovery PWA (Design Draft)

*   **Author:** chvenu143mn-sys
*   **Status:** Draft
*   **Date:** 2026-11-16

--------------------------------------------------------------------------------

## Overview

Getnayi is a new, standalone, installable web app (PWA) where shoppers discover products through short videos that blend shopping and entertainment. Creators publish product videos carrying their own affiliate links (from their own memberships: Meesho, Flipkart, Amazon India), and the platform runs an admin-curated Deals hub with external affiliate links plus paid sponsored placements. The platform is deliberately **not** a seller or marketplace: it does not handle payments, refunds, delivery, or disputes — purchases happen on third-party merchant sites.

This is a pure greenfield build: a separate new codebase with no shared code with the legacy Getnayi app. The product is India-first (INR, accepted merchants Meesho/Flipkart/Amazon India, physical consumer goods only), web-only PWA, targeting 200k MAU (~20–40k DAU) in year one.

The design document follows the EGM pipeline: this draft is built section-by-section from the finalized `concepts_brief.md` (2026-11-16), which resolved the seven-lens Goldfish review plus a full refinement pass.

## The Problem

Shoppers in India (especially Gen Z and Millennials) discover products through short-form video, but mainstream video entertainment platforms that added shopping (TikTok Shop, etc.) embed commerce as a secondary feature, while marketplaces (Amazon, Flipkart, Meesho) treat video as an accessory to a catalog. Neither is a *discovery-first* surface where video is the product and the creator is the trusted recommender.

Creators already run affiliate programs with major Indian e-commerce platforms and want a venue that showcases their videos and links without the platform taking a cut of their affiliate income. No existing Indian app offers creators 100% of their own affiliate commissions plus an audience-building surface.

Getnayi solves both sides: shoppers get a video-first discovery feed with transparent, admin-vetted deals; creators get a venue that keeps their affiliate earnings fully theirs (100% commission, no platform cut, no payout rails), with real analytics and an audience.

Monetization for the platform is two rails: (1) the admin-curated Deals hub (affiliate links), and (2) hub sponsorship (brands pay to feature deals inside the hub, labeled as sponsored). A unit-economics skeleton is in the brief; base case roughly breaks even on infrastructure, so the economics are a tracked risk, not an assumed outcome.

## Goals

*   Ship a web-only, installable PWA whose primary surface is a full-screen vertical swipe feed of 15–60s product videos with autoplay, in-video product entry (bottom sheet on mobile/browser, persistent rail on desktop), and a "product opens" north-star metric.
*   Let creators apply, get admin approval, upload videos with their own validated affiliate links (merchant allowlist), and see per-video + total analytics — with the platform never taking a cut of their affiliate earnings.
*   Run an admin-curated Deals hub (price-discount predicate: current price, reference price, ≥10% off, validity window, external destination) with full lifecycle (draft→approved→live→expired/archived), automatic expiry, link-health checks, and hub-only sponsored placements that are clearly labeled.
*   Protect trust: pre-publish admin review of every video, creator verified badges, real counts, transparent prices, report flow with auto-hide threshold, and a clear platform-boundary legal stance (we are not the seller).
*   Design for 200k MAU with a scale-aware architecture: edge-cached feed, analytics event stream separated from the transactional store, capped video pipeline (50MB/15–60s/1080p source, adaptive delivery, 90-day cold storage, 12-month deletion), and a documented unit-economics model.
*   Follow the research-locked design language: dark immersive feed chrome, light transactional surfaces, single vermillion accent per surface, Geist typography, thumb-zone compliance, and attention/law-driven layout (see `design-research.md`).

## Non-Goals

*   Native iOS/Android apps (web-only PWA by constraint).
*   In-app checkout, cart, wallet, or any payment handling (external merchant checkout only).
*   Creator payouts or platform-issued affiliate links — creators earn from their own external affiliate programs; the platform issues no links and pays no commissions.
*   Sponsored video content, in-feed sponsored units, or banners outside the Deals hub in v0.1 (hub sponsorship only).
*   Recommendation algorithms beyond the rules-based feed scoring (behavioral signals + diversity rules; ML-ready data model but no ML model in v0.1).
*   DMs and social graph (follow and comments are in the v0.1 MVP; DMs are not).
*   Multi-currency, multi-language (INR + English only in v0.1), or non-physical products.
*   Community moderation automation beyond the auto-hide report threshold (all final moderation decisions are admin-made).

## Open Questions

*   **Question 1**: Vercel plan at launch — Hobby has a 100-deployments/day cap and one-cron/day limit; the two-project layout doubles deploy burn. Plan: start on a plan whose limits cover both projects, or accept Hobby + drift-check discipline? (Decision deferred to implementation phase; brief documents the risk.)
*   **Question 2**: Sponsor rate card exact figures (₹1,500/wk featured slot, ₹5,000/wk carousel) are placeholders pending audience proof — confirm before selling the first slot.
*   **Question 3**: Domain handover — the legacy Getnayi build currently occupies `getnayi.com`; the replacement decision (repurpose vs. migrate vs. coexist) must be planned before go-live.
*   **Question 4**: Exact auto-hide window mechanics (3+ distinct reports within 72h) — confirm the "distinct reporter" definition (per-user dedupe already locked) and whether auto-hidden content is fully hidden from the reporter or all users pending admin review.

## Critical User Journeys (CUJs)

### CUJ 1: Guest discovers and opens a product

*   **Given**: A guest opens the app (no account) on mobile. The feed shows approved videos.
*   **When**: The guest swipes the vertical feed and taps a product surface on a video.
*   **Then**: A bottom sheet opens with product image, name, price, merchant, and a "View deal →" CTA; the guest can open the full product page; the "product opens" event is recorded; outbound clicks route through the `/r/{id}` redirect with allowlist validation.

### CUJ 2: Creator applies, gets approved, uploads a video

*   **Given**: A signed-in shopper wants to become a creator.
*   **When**: They open "Become a creator" (profile/settings CTA or in-feed banner), complete the native application form (creator info + affiliate source/program), and submit.
*   **Then**: The application lands in the admin approval queue. Admin approves with a note → role flips to creator. The creator uploads a video (merchant allowlist link, tips, declaration checkbox) → video enters pre-publish review → admin approves → video goes live; creator sees status and later per-video analytics.

### CUJ 3: Deals hub browsing with sponsored separation

*   **Given**: Any user opens the Deals hub from the bottom nav.
*   **When**: The hub renders.
*   **Then**: The organic deal list shows full deal cards (image, title, current + strikethrough price, discount badge, countdown, merchant, save heart, "View deal"). The top carousel is labeled "Sponsored deals" and every sponsored card carries a "Sponsored" badge. Expired deals disappear; saved deals show "Expired" state.

### CUJ 4: Report → auto-hide → admin decision

*   **Given**: A signed-in user sees a suspicious video or brand.
*   **When**: They report it (reason + limited free text).
*   **Then**: The report enters the admin queue. If 3+ distinct reports arrive within 72h, the content is auto-hidden pending admin review. The admin decides keep/remove/suspend; every action is audit-logged.

## Technical Plan (Architecture)

### Stack (locked in brief)

- **Frontend/app:** Next.js (App Router) + TypeScript + Tailwind CSS — two Vercel projects in one repo: the public app (`app.getnayi.com`) and a separate admin app (`apps/admin`, service-role client, MFA, proxy-gated).
- **Data:** Supabase Postgres + Auth (email/password + Google OAuth). Hand-authored SQL migrations; Row-Level Security on every table; no ORM schema sync.
- **Video:** Bunny Stream (managed upload/transcode/HLS). Direct-to-storage resumable uploads (tus-style), fixed rendition ladder (≤1080p source → 720p/480p delivery), signed/expiring URLs, webhook lifecycle.
- **Images:** Bunny optimizer pull zone for avatars/deal/category images (width/format params; never serve raw uploads).
- **Hosting:** Vercel (previews per branch, protected production branch, drift-check script).
- **Events:** append-only analytics stream (bunched writes, 90-day raw retention, forever aggregates) separate from the transactional DB.
- **Cache:** edge-cached feed JSON (60s TTL) + purge on status changes; public deal pages via static/ISR with 60s TTL.

### High-level architecture

```text
                 ┌─────────────────────────────────────────────┐
                 │                 User browser (PWA)           │
                 │  Feed · Deals hub · Product sheets · Saved   │
                 └───────────────┬───────────────┬─────────────┘
                                 │               │
                    /api (user-session)   public deal pages (SEO)
                                 │               │
                 ┌───────────────▼───────────────▼─────────────┐
                 │  Next.js API routes (edge/server)           │
                 │  · auth (Supabase SSR)                      │
                 │  · /r/{id} redirect (allowlist, async log)  │
                 │  · feed (edge-cached JSON)                  │
                 │  · video status webhooks (Bunny)            │
                 └───────────────┬───────────────┬─────────────┘
                                 │               │
                 ┌───────────────▼───────────────▼─────────────┐
                 │  Supabase Postgres + Auth (RLS everywhere)  │
                 │  users · videos · deals · merchants         │
                 │  saves · follows · comments · reports       │
                 │  notifications · audit_log · sponsorships   │
                 └───────────────┬───────────────┬─────────────┘
                                 │               │
                 ┌───────────────▼───────────────▼─────────────┐
                 │  Analytics event stream (append-only)       │
                 │  video_view · product_open · outbound_click │
                 │  save · like · follow · comment · search    │
                 │  creator_application_submitted/approved     │
                 └───────────────┬───────────────┬─────────────┘
                                 │
                 ┌───────────────▼───────────────┬─────────────┐
                 │  Bunny Stream (video)         │  Bunny CDN  │
                 │  upload/transcode/HLS         │  images     │
                 └───────────────────────────────┴─────────────┘

                 Cron jobs (vercel.json, plan-gated)
                 ├─ deal expiry sweep  LIVE → EXPIRED (daily)
                 ├─ pre-expiry alert scan (24h, saved deals)
                 ├─ link-health check (HEAD, alerts)
                 ├─ creator-pipeline reminders (pending >7d)
                 └─ cleanup/archival (incl. 90d cold / 12mo delete)
```

### Key data flows

1. **Feed:** precomputed scored candidate list (rules-based: category affinity, follows, recency, diversity penalty) cached at edge; JSON served to swipe feed with windowed/keyset pagination; counters materialized (never live `COUNT(*)`).
2. **Creator upload:** client uploads direct to Bunny Stream (tus) → webhook → `videos` row created with `status=pending_review` → admin approval flips to `live` → feed cache purge.
3. **Outbound click:** all merchant links route through `GET /r/{dealId|videoId}` → validate target against merchant allowlist → async log click event → 302 to merchant URL (edge-served; open-redirect guard; audit of resolved target).
4. **Deal lifecycle:** admin creates deal (auto-checks: approved merchant, reference>current, future expiry, duplicate detection) → `draft` → `approved` → live at start of validity → daily cron flips `expired` → purge edge cache.
5. **Analytics:** event writes go to the append-only stream (batch flush ~10s/500 events); daily aggregates materialized into the DB for dashboards/sponsor reports.

### Admin control plane

- Separate Next.js app (`apps/admin`), service-role client only in server code (never client).
- Proxy gate: session + role checks, MFA (TOTP), idle timeout; non-admins bounced to the main site.
- Sections: Dashboard, Deals (CRUD + status), Creator applications, Moderation queue (5 tabs), Sponsorships (bookings/overview), Merchant allowlist.
- Every mutation via RPC/server actions; creates `audit_log` rows (actor, timestamp, before/after).
- Admin analytics: per-deal + total deals analytics; CSV export.

### Trust & safety

- Pre-publish admin review for every video (creator uploads blocked until approved).
- Reports: reasons + limited free text; per-user dedupe; 3+ distinct reports within 72h → auto-hide pending admin review.
- Creator verified badge on approval; banned-merchant cascade auto-hides linked videos/deals.
- Bot defense: Turnstile on auth/report forms; rate limits on uploads/interactions/redirect endpoint.
- Legal: platform-boundary checkbox at signup, outbound click warning, sponsored labels, consent banner for analytics cookies.

## Alternatives Considered

### Alternative A: Greenfield build from scratch

*   **Pros**: No legacy debt; full control of the codebase and architecture; clean slate for the trust-first design.
*   **Cons**: Duplicates auth, video pipeline, moderation, consent, and PWA work that already exists in the org (the legacy Getnayi app); highest build cost; longer time-to-launch.
*   **Reason for Rejection**: Rejected by author after explicit cost acceptance — the author confirmed pure greenfield with full independence from Getnayi code (no fork-and-reuse, no shared modules). The strategic wedge (creator-first economics + India-first launch) is what justifies the second build.

### Alternative B: Extending the existing Getnayi app

*   **Pros**: Lowest cost; the existing codebase already ships a short-video feed with in-video product surfaces, a deals subsystem, admin consoles, and PWA infrastructure.
*   **Cons**: Couples the new product to legacy architecture; carries old branding/domain; cannot cleanly express the new creator-first positioning; user explicitly wants separation.
*   **Reason for Rejection**: Rejected by author — explicitly chose "separate new codebase" over "build into Getnayi" when offered both options during brainstorm.

### Alternative C: Platform-issued affiliate links / platform-paid commissions

*   **Pros**: Single source of truth for click attribution; could monetize a commission share; richer revenue data.
*   **Cons**: Requires payout rails, tax handling, commission accounting, and merchant-program contracts the platform does not want to own; contradicts the "creator-first, 100% commissions" wedge; significantly more legal/operational surface.
*   **Reason for Rejection**: Rejected by author — creators bring their own affiliate memberships (Amazon/Flipkart/Meesho) and earn directly; the platform never issues links or pays commissions. This removes payout rails, tax handling, and commission accounting from v0.1.

### Alternative D: In-feed sponsored videos / banners outside the hub

*   **Pros**: More ad inventory; higher potential ad revenue earlier.
*   **Cons**: Dilutes the trust boundary between organic discovery and paid content; requires more disclosure surface; risks the core "discovery you can trust" promise; more regulatory exposure.
*   **Reason for Rejection**: Rejected by author — sponsorship is confined to the Deals hub itself in v0.1 (hub sponsorship only), preserving the trust boundary and shrinking the B2B advertising surface.

### Alternative E: Self-hosted video packaging (HLS) vs managed vendor

*   **Pros**: Full control over the video pipeline; no per-GB vendor margin beyond storage.
*   **Cons**: Owns segment storage, manifest generation, cache invalidation, and transcoding ops — a full-time operational burden; higher risk of silent breakage.
*   **Reason for Rejection**: Managed vendor (Bunny Stream-class: Mux/Cloudflare Stream) selected by reviewers as the low-risk path; the org's adjacent stack already proves the Bunny pattern. Self-hosting rejected for operational burden.

### Alternative F: Client-side vs server-side attribution

*   **Pros**: Client beacons are simple; no redirect hop.
*   **Cons**: Ad-blockers kill measurement; no reliable click count; no open-redirect protection point.
*   **Reason for Rejection**: A click-redirect endpoint (`/r/{id}`) with async logging was selected as the platform's own source of truth; affiliate-network data is an event source, not part of the primary schema. Ad-blocker/privacy-mode measurement loss is accepted and documented.

### Alternative G: Manual curation vs automated vetting

*   **Pros**: Manual curation gives full editorial control and human judgment.
*   **Cons**: Serial bottleneck that scales linearly with catalog size; single point of failure for the only monetization engine.
*   **Reason for Rejection**: Pure manual curation rejected; the chosen shape is automated vetting with human exception review (auto-checks: approved merchant, real discount, future expiry, duplicate detection; admin reviews and publishes). Link-health cron prevents stale dead links.

### Alternative H: Launching feed + deals + creators all at once

*   **Pros**: Full product on day one.
*   **Cons**: Cold-start trap — both sides of the marketplace are empty; no audience to offer creators; no deals inventory before traffic.
*   **Reason for Rejection**: Rejected as the launch shape. The plan is a closed beta first: 20–30 invited creators, 30–50 seeded admin deals, then public launch — curation-first supply, with creator video layered in as the audience exists.

## Detailed Implementation Plan

### Repository layout (two Vercel projects, one repo)

```
getnayi-new/
├── package.json                    # root workspace glue (optional; see below)
├── next.config.ts                  # main app config (Bunny CDN hostname mirroring)
├── tsconfig.json
├── tailwind.config.ts
├── vercel.json                     # main app: cron plan (gate: verify:crons)
├── supabase/migrations/            # hand-authored SQL migrations (all schema)
├── .github/workflows/              # ci.yml, visual.yml (on-demand), secret-scan.yml
├── scripts/
│   ├── verify-deploys.mjs          # deploy-drift check (manual)
│   ├── verify-crons.mjs            # cron-plan gate (pre-commit + CI)
│   ├── verify-illustrations.mjs    # illustration gate
│   ├── verify-css.mjs              # CSS structural gate
│   ├── verify-tokens.mjs           # token gate
│   └── apply-park-orphans.mjs      # (if adopted) orphan cleanup — NOT in v0.1 scope
├── src/                            # main public app
│   ├── app/
│   │   ├── layout.tsx              # Geist fonts, providers, consent provider
│   │   ├── globals.css             # tokens, base styles
│   │   ├── proxy.ts                # middleware: auth, maintenance, CSP, admin redirect
│   │   ├── (main)/                 # feed, search, deals hub, saved, profile, video
│   │   ├── (auth)/                 # login, signup, forgot/reset, onboarding
│   │   ├── api/                    # REST routes (user-session client)
│   │   └── legal/                  # privacy, terms, cookies, how-it-works
│   ├── components/                 # shared React components
│   ├── features/
│   │   ├── feednext/               # swipe feed, product dock/sheet, rail
│   │   ├── deals/                  # hub, deal card, carousel, filters
│   │   ├── creator/                # apply, studio, upload, insights
│   │   └── legal/                  # consent banner, preferences dialog, gates
│   ├── lib/                        # supabase clients, session, constants, api helpers
│   ├── services/analytics.ts       # event pipeline client (batch flush)
│   ├── design-system/              # tokens: colors, spacing, typography, zIndex
│   └── types/database.types.ts     # generated/typed Supabase schema
├── apps/admin/                      # separate Vercel project (admin.getnayi.com)
│   ├── package.json
│   ├── next.config.ts
│   ├── tsconfig.json
│   ├── vercel.json
│   ├── src/
│   │   ├── proxy.ts                # Next 16 proxy: gate, MFA, idle timeout
│   │   ├── app/(panel)/            # dashboard, deals, applications, moderation,
│   │   │                           #   sponsorships, merchants, analytics, security
│   │   ├── app/api/                # admin API routes (service-role client)
│   │   └── lib/
│   │       ├── supabase/admin.ts   # createAdminClient() (service-role, server-only)
│   │       ├── supabase/actions.ts # signInAsAdmin / signOutAdmin
│   │       ├── totp.ts             # RFC 6238 TOTP
│   │       └── security-log.ts     # security event logging
│   └── src/types/database.types.ts # byte-identical copy of main types
```

### Phases (sequencing from the brief)

#### Phase 0 — Foundation

**Files to create:**

1. `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs` (Create)
   - Type/Scope: project scaffolding for the main app.
   - Proposed changes: Next.js 15 App Router + TypeScript + Tailwind v4; `next/font/google` Geist (`--font-geist-sans`) in `layout.tsx`; `next.config.ts` mirrors server `BUNNY_*_CDN_HOSTNAME` → `NEXT_PUBLIC_BUNNY_*_CDN_HOSTNAME` for image origin matching.
2. `.env.example` (Create)
   - Type/Scope: env contract.
   - Proposed changes: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (admin only), `BUNNY_STREAM_API_KEY`, `BUNNY_STREAM_LIBRARY_ID`, `BUNNY_WEBHOOK_ALLOWED_IPS`, `NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_CLARITY_PROJECT_ID`, `ZEPTOMAIL_API_KEY`, `EMAIL_FROM`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `NEXT_PUBLIC_ADMIN_URL`, `ADMIN_ACCESS_KEY`, `ADMIN_IDLE_TIMEOUT_SECONDS`, `ALERT_WEBHOOK_URL`, `CORS_ALLOWED_ORIGINS`, `MAINTENANCE_MODE`, `FEEDBACK_EMAIL`.
3. `supabase/migrations/0001_init.sql` (Create)
   - Type/Scope: schema + RLS + RPCs.
   - Proposed changes: tables per the data-model outline (`users`, `creator_applications`, `merchants`, `videos`, `deals`, `video_deal_links`, `saves`, `follows`, `comments`, `reports`, `notifications`, `audit_log`, `sponsorships`, `click_events`/`analytics_events`, `user_consents`). Partial unique index on `deals(merchant_id, product_key)` for duplicate detection; indexes `(status, expires_at)`, `(status, discount_pct)`, `(merchant_id, status)`; RLS policies (public read live deals/videos; owner writes for creators; service-role for admin); RPCs: `approve_creator_application`, `decide_report`, `record_event_batch_trusted`, `apply_plan_event`-style (not needed here), `grant_consent`/`withdraw_consent`, `publish_video`, `flag_video_deleted`, `purge_video_permanent`.
4. `scripts/verify-deploys.mjs`, `scripts/verify-crons.mjs`, `scripts/verify-css.mjs`, `scripts/verify-illustrations.mjs`, `scripts/verify-tokens.mjs` (Create)
   - Type/Scope: gates.
   - Proposed changes: drift-check (compare latest production deployment commit vs `origin/main`); cron-plan gate (vercel.json vs Vercel plan); CSS brace/paren scan; illustration gate (no custom illustrations, raster under `src/`, non-metadata SVG; Lucide icons/brand/favicons/splash allowed); token gate.
5. `.github/workflows/ci.yml`, `.github/workflows/secret-scan.yml`, `.github/workflows/visual.yml` (Create)
   - Type/Scope: CI.
   - Proposed changes: `ci.yml` — checkout, `npm ci` (before tests), typecheck, lint, unit tests, verify:css/illustrations/tokens, `npm run build`; `secret-scan.yml` — gitleaks on push/PR; `visual.yml` — on-demand only (workflow_dispatch) because hosted runners cannot reproduce local pixels; authoritative visual gate runs locally.

#### Phase 1 — Auth + PWA shell

6. `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/middleware.ts` (Create)
   - Type/Scope: Supabase SSR clients (`@supabase/ssr`).
   - Proposed changes: browser client, server client, middleware session refresh; no service-role in main app.
7. `src/app/(auth)/login/page.tsx`, `signup/page.tsx`, `forgot-password/page.tsx`, `reset-password/page.tsx` (Create)
   - Type/Scope: auth routes.
   - Proposed changes: email/password + Google OAuth; Turnstile verification when keys set; signup includes the platform-boundary checkbox (recorded in `user_consents`/audit); OTP login via Supabase Auth SMTP (ZeptoMail).
8. `src/app/(main)/layout.tsx` + `src/app/globals.css` + `src/design-system/*` (Create)
   - Type/Scope: shell + tokens.
   - Proposed changes: Geist variable, PWA manifest + service worker registration, consent provider, bottom nav (mobile) / side nav (≥1024px), header bell, skeletons, empty/error states.
9. `public/manifest.webmanifest`, service worker (`public/sw.js` or `src/lib/pwa/sw.ts`), icons incl. maskable + screenshots (Create)
   - Type/Scope: PWA.
   - Proposed changes: `display: standalone`, `start_url: /`, theme colors per design tokens, versioned cache names, stale-while-revalidate for static assets (never for auth APIs), update prompt ("Update available — refresh"), engagement-gated install prompt (after 3 videos or first save), offline shell + "You're offline" screen.

#### Phase 2 — Video pipeline

10. `src/lib/video/bunny.ts` (Create)
    - Type/Scope: Bunny Stream client.
    - Proposed changes: direct-to-storage upload session creation (tus-compatible), collection/library IDs, signed playback URLs (token+expires), `thumbnails` + `playlist.m3u8` references, transcode state machine mapping (`PENDING → PROCESSING → READY → FAILED` + retry limit + error reason).
11. `src/app/api/uploads/route.ts` (Create)
    - Type/Scope: upload API.
    - Proposed changes: authenticated creator-only; validates 15–60s length, ≤50MB, ≤1080p source; creates the Bunny upload session; inserts `videos(status=pending_review)` after transcode webhook.
12. `src/app/api/webhooks/bunny/route.ts` (Create)
    - Type/Scope: webhook.
    - Proposed changes: verifies IP allowlist (`BUNNY_WEBHOOK_ALLOWED_IPS`); on transcode completion → mark video `pending_review` (not yet live), store media metadata.
13. `src/app/api/videos/[id]/route.ts` + `src/app/api/videos/route.ts` (Create)
    - Type/Scope: video API (read + creator actions).
    - Proposed changes: public read of live videos (cacheable); creator delete → `flag_video_deleted` (soft) / `purge_video_permanent` (hard) RPCs; no orphan writes.

#### Phase 3 — Consumer surfaces

14. `src/features/feednext/*` (Create)
    - Type/Scope: feed feature.
    - Proposed changes: full-screen vertical swipe feed (muted autoplay, sound on tap, `playsinline`), double-tap like, right-rail actions (like/save/share) in thumb zone, product dock/sheet (bottom sheet on mobile/browser; persistent rail on desktop ≥1024px), "For You / Following / Trending (deferred)" tabs, empty states with follow-creators link, edge-cached feed JSON fetch + keyset pagination.
15. `src/features/deals/*` (Create)
    - Type/Scope: deals hub feature.
    - Proposed changes: hub page (organic grid + sponsored top carousel labeled "Sponsored deals"), full deal card (image, title, current + strikethrough price, discount badge, countdown, merchant, save heart, "View deal"), filters (category/merchant/discount threshold) + sorting (newest/biggest discount/ending soon), saved deals with expired state.
16. `src/app/api/feed/route.ts` + `src/app/api/deals/route.ts` + `src/app/api/search/route.ts` (Create)
    - Type/Scope: read APIs.
    - Proposed changes: feed returns cached scored candidate list (rules-based scoring, diversity penalty); deals query filters live status; search unified (videos/deals/creators) using pg_trgm/full-text with capped results and grouped-by-type response.
17. `src/app/(main)/video/[id]/page.tsx` + `src/app/(main)/product/[dealId]/page.tsx` (Create)
    - Type/Scope: detail pages.
    - Proposed changes: video detail route (16:9 capped stage, rounded frame), full product page (description, seller/merchant info, validity/expiry, save, share, "Go to merchant →" CTA, "More deals" strip). Public deal pages are server-rendered/ISR + SEO metadata (noindex for admin only).
18. `src/app/(main)/saved/page.tsx`, `src/app/(main)/profile/[username]/page.tsx`, `src/app/(main)/settings/page.tsx` (Create)
    - Type/Scope: saved/profile/settings.
    - Proposed changes: saved tabs (deals/videos), adaptive profile (shopper/creator views, verified badge, follow button, video grid, history), settings (profile edit + avatar upload via Bunny optimizer zone, notification toggles, video quality toggle + mobile-data warning, email digest toggle, delete account, legal links, highlighted "Become a creator" CTA).

#### Phase 4 — Creator publishing + studio

19. `src/features/creator/apply/*` (Create)
    - Type/Scope: application flow.
    - Proposed changes: native multi-step form (creator info + affiliate program source + merchant details), submit → `creator_applications(pending)`; status screen; re-apply after rejection (reason shown); pending >7d reminder (cron).
20. `src/features/creator/upload/*` (Create)
    - Type/Scope: upload UX.
    - Proposed changes: tips/guidelines section, merchant allowlist link picker, server-side URL validation against `merchants`, declaration checkbox, autosave draft, upload progress (tus), status after submit (pending_review).
21. `src/features/creator/studio/*` (Create)
    - Type/Scope: creator studio.
    - Proposed changes: tabs — My Videos (list + status), Insights (per-video + total analytics, simple charts), Pending review; weekly in-app summary notification.

#### Phase 5 — Monetization ops

22. `src/app/api/r/[id]/route.ts` (Create)
    - Type/Scope: redirect endpoint.
    - Proposed changes: edge-served; resolve target (deal/video) → validate against merchant allowlist + https-only → async log `outbound_click` → 302. Open-redirect guard: scheme check, merchant validation, resolved target audit-logged.
23. `src/app/api/events/route.ts` (Create)
    - Type/Scope: analytics ingestion.
    - Proposed changes: batch event writes (flush ~10s/500 events) to `analytics_events`; validate event names against allowlist; no PII (hashed IP, no query strings).
24. `src/app/api/legal/consent/route.ts` (Create)
    - Type/Scope: consent API.
    - Proposed changes: `grant_consent`/`withdraw_consent` RPCs with AuditLog `GRANT_CONSENT`/`WITHDRAW_CONSENT`; gate analytics SDK (PostHog/Clarity) on granted state only.

#### Phase 6 — Admin app

25. `apps/admin/src/proxy.ts` (Create)
    - Type/Scope: Next 16 proxy (middleware).
    - Proposed changes: session/role gate → `/login` or bounce to main site; MFA cookie check when `totpEnabled`; idle timeout enforcement; constant `ADMIN_ACCESS_KEY` gate (`POST /gate` unlock flow); CORS allowlist.
26. `apps/admin/src/lib/supabase/admin.ts` (Create) — `createAdminClient()` service-role, `server-only` guard.
27. `apps/admin/src/app/(panel)/dashboard/page.tsx` (Create)
    - Type/Scope: dashboard.
    - Proposed changes: DAU, views, product opens, outbound clicks, save rate, creator pipeline funnel, sponsor performance, queue sizes + oldest-pending ages, spend/usage alerts.
28. `apps/admin/src/app/(panel)/deals/page.tsx` + `deals/new` + `deals/[id]` (Create)
    - Type/Scope: deal CRUD.
    - Proposed changes: full form (title, image upload, merchant dropdown from allowlist, affiliate URL validation, current/reference price with auto discount, validity start/end, category, sponsored flag → conditional sponsor fields, status); auto-checks (approved merchant, reference>current, future expiry, duplicate detection); edit-after-publish passes same checks + audit log + cache purge.
29. `apps/admin/src/app/(panel)/applications/page.tsx` (Create) — approve/reject with note (flip role via RPC).
30. `apps/admin/src/app/(panel)/moderation/page.tsx` (Create) — five tabs (Pending videos, Reported videos, Reported comments, Reported brands, Auto-hidden), actions with reason, audit-logged.
31. `apps/admin/src/app/(panel)/sponsorships/page.tsx` (Create) — bookings (sponsor, deal/slot, start/end, fee, status) + overview; slot conflict guard (overlap rejection).
32. `apps/admin/src/app/(panel)/merchants/page.tsx` (Create) — allowlist management, review-request queue, banned-merchant cascade (auto-hide linked videos/deals).
33. `apps/admin/src/app/(panel)/analytics/page.tsx` (Create) — per-deal + total deals analytics, CSV export.
34. `apps/admin/src/app/(panel)/security/page.tsx` (Create) — TOTP enrollment, session list, idle settings.

#### Phase 7 — Hardening & gates

35. `src/lib/rate-limit-store.ts` (Create) — Upstash with in-memory fallback; per-IP/per-account limits on uploads, interactions, redirect endpoint.
36. `src/lib/turnstile.ts` (Create) — verification helper for auth/report forms.
37. `src/lib/email.ts` (Create) — ZeptoMail REST client (auth header handling, EM_104 acceptance handling, silent skip on missing key), used for deal alerts, weekly digest, pending-application reminders.
38. Tests: `src/**/*.test.ts` (vitest), `tests/e2e/*.spec.ts` (Playwright — auth, feed, deals open, redirect, creator apply, consent round-trip), `visual/*.spec.ts` baselines (desktop+mobile, run locally), admin suite `apps/admin/vitest.config.ts` (with `class-variance-authority` resolution matching admin package.json).
39. `docs/CRON_JOBS.md` (Create) — cron plan documentation matching `vercel.json` + verify:crons gate.
40. `docs/security/GITHUB-PUSH-GUIDELINES.md` (Create) — repository hygiene, secret handling, gitleaks note.

#### Verification plan

- **Compilation/Build:** `npm run build` (temp copy per OneDrive `.next` EINVAL note), `cd apps/admin && npm run build`.
- **Unit tests:** `npm test` (vitest, both suites).
- **Static analysis & linting:** `npm run typecheck`, `npm run lint` (both apps), `npm run verify:css`, `verify:illustrations`, `verify:tokens`, `verify:crons`.
- **E2E/Integration:** `npx playwright test tests/e2e`; visual baselines `npm run test:visual` (local, authoritative) — zero baseline updates on non-redesign changes.
- **Deploy drift:** `npm run verify:deploys` after every push that must be live; recover via `npm run deploy:now` or the deploy-hook recovery (402-cap aware).
- **Key metrics to verify:** first-frame ≤1.5s playback target; feed payload edge-cached; redirect latency; event stream batching; cron jobs running within plan limits.
