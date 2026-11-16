# Stage 9 — Implementation Readiness Test Report

Target: `docs/designs/getnayi-video-commerce.md` (DetailedRange 211–End)
Reviewers: egm-implementation-readiness, egm-codebase-details, egm-style (parallel)
Date: 2026-11-16

## Verdict

The plan is a sound sequencing outline and well-sourced from proven legacy org patterns (gate scripts, two-project layout, admin security posture, PWA/Bunny conventions all verified against the codebase) — but it is **not buildable as written** under the Zero-Decision Rule. Four block escalation + nine Majors from implementation-readiness; one Blocker + fourteen Majors from codebase-details (overlapping, consolidated below). The plan invents new surfaces without deciding their shape and contradicts its own stack declaration in one place.

## Blockers

1. **B1 — The `0001_init.sql` migration is a table-name list, not a schema.** No columns, enums, RLS policies, or RPC signatures. Omits locked requirements: `categories` table, `push_subscriptions`, `pg_trgm` extension + search GIN indexes, IST/timezone discipline. (IR B1, CB M3)
2. **B2 — The scheduled-job subsystem is never implemented.** Five locked jobs (deal expiry, pre-expiry 24h alerts, link-health HEAD, creator reminders, cleanup/archival + daily aggregates) have zero cron route files, zero `vercel.json` schedules, zero RPCs. Deal lifecycle, retention, and aggregation are unbuildable as written.
3. **B3 — Upload-row choreography is self-contradictory.** Item 11 vs 12 vs data flow 2 disagree on who creates the `videos` row and when; transcode FAILED/retry unmapped to row states; "validates 15–60s length" at upload is physically impossible (duration only known post-transcode; move to webhook stage). Also item 12 drops the legacy HMAC signature verification (only IP allowlist) — webhook spoofable if allowlist empty. (IR B3, CB M1/M2)
4. **B4 — Notifications/web push are absent.** Bell UI + shell exist, but no triggers, `push_subscriptions` storage, VAPID env keys, or push-send code anywhere in Phases 1–7.
5. **B5 — Main app is specified with a Next 16 `proxy.ts` inside a Next 15 app (verified: root `next ^15.5.21`, main middleware at `src/middleware.ts`).** Next 15 ignores `proxy.ts` — the auth/maintenance/CSP gate would silently not exist. Fix: use `src/middleware.ts` (or bump main app to Next 16).

## Majors

- **M1** Consumer-surface route files incomplete: no feed/search/deals-hub/onboarding page shells; feature dirs are components, not routes.
- **M2** Feed scoring engine underspecified: no formula, weights, recompute trigger, cache TTL, or storage for candidate lists (hottest compute path).
- **M3** Analytics topology/aggregation unresolved (same fork since Stage 5): same-DB vs external sink; `click_events` vs `analytics_events` duplication; aggregates have no table/owner/job.
- **M4** Auth flows incomplete: no `/auth/callback` route, server-action files, session-guard map beyond middleware, or validation UX.
- **M5** Redirect endpoint ambiguities: no deal/video namespace disambiguation; no validated-target cache (DB per click); domain normalization (subdomain/case/punycode/query) unspecified; guest click identity unmodeled.
- **M6** Moderation/report state machine and ban cascade unmodeled: polymorphic targets, dedupe storage, auto-hide counting mechanics, auto-hidden state, suspend-vs-ban, banned-merchant cascade.
- **M7** Sponsorship revenue intake path absent: bookings/overview/conflict guard scoped, but no fee collection; second rail has no money intake.
- **M8** Admin analytics/metrics unowned: no metric definitions, SQL/RPC sources, periods, or CSV export endpoint file.
- **M9** Dependency inventory missing: `@supabase/ssr`, tus client, HLS strategy (hls.js vs native), chart library, CSV method, test runners, gitleaks versions.
- **M10** Seed data and closed-beta launch missing: no seeding script, merchant-allowlist seed, category seed, or launch gate.
- **M11** Test plan command-level, not case-level: no unit cases per module, no negative-path cases, no visual-baseline bootstrap step, no test-account domain decision (legacy GoTrue `.test` trap).
- **M12** Byte-identical types copies required but no drift gate planned (legacy `verify-lib-fork.mjs` equivalent absent).
- **M13** Bunny image-upload credentials absent from env contract (storage zone key), VAPID keys absent for push; `.env` has orphan vars (`ALERT_WEBHOOK_URL`, `MAINTENANCE_MODE`, `FEEDBACK_EMAIL`, `CORS_ALLOWED_ORIGINS`) with no consumers.
- **M14** "Cold storage" tier assumes a Bunny capability that may not exist — name the actual mechanism or drop the claim.
- **M15** Root `package.json` "optional workspace glue" unresolved (npm workspaces vs two standalone packages).
- **M16** v0.1 is still the whole product; no 1a/1b launch slice tied to what beta must prove.

## Nits

- `apply-park-orphans.mjs` in tree but out of scope; Alternative A mislabel persists; "bunched" typo; "first-frame ≤1.5s" has no measurement/gate; SW path left as either/or; Tailwind v4 CSS-first vs `tailwind.config.ts` + no token↔CSS binding; `pg_trgm` extension missing from migration; upload idempotency absent; token values enumerated nowhere (only accent hexes); PWA manifest asset producer + install-persistence keys unnamed; platform-boundary checkbox storage shape (consent table vs audit vs new store) undecided; ASCII diagram cosmetic; "history" on profile undefined; notification delivery mechanisms (email vs in-app) unspecified.

## What would make the plan pass

1. Expand `0001_init.sql` to column-level schema: enums, RLS statements, RPC signatures, `categories` + `push_subscriptions`, `pg_trgm` + search indexes, IST convention.
2. Add a Phase for the five cron routes + `vercel.json` schedules + RPCs (expiry, alerts, link-health, reminders, archival/aggregates).
3. Decide upload choreography: row created at session start (`uploading` state, idempotency key), webhook flips to `pending_review`/failed, duration from post-transcode metadata, HMAC verification restored.
4. Add the notification/push pipeline (subscription store, VAPID, two locked event triggers, deep links).
5. Fix proxy/middleware per stack version.
6. Resolve M1–M16 as explicit decisions (route shells, scoring formula, analytics topology, auth files, redirect namespace + cache, moderation state machine, sponsor fee manual path, metric/CSV definitions, full dependency list, seed data, test cases with initial-baseline step, fork-drift gate, env keys, cold-storage mechanism, workspace shape, launch cut).

## Style lens (Stage 9)

- 5 Major: two-mode chassis never assigned to surfaces (dark feed/light transactional absent from phases); deal-card chromatic budget unassigned; hybrid sheet-over-video treatment unspecified; token values/gate rules undefined; rail iconography vs semantic-red lock undecided.
- 3 Nit: sponsored differentiation label-only + hide-sponsored toggle absent; thumb-zone confirmation rule not carried into phases; "first-frame ≤1.5s" uncalibrated.
- Preserved: Geist, thumb-zone nav, no-illustration gate, visual baselines, consent-gated analytics, platform-boundary checkbox, three-state pattern.
