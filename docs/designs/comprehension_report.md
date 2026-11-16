# Stage 6 — Comprehension Test Report

Target: `docs/designs/getnayi-video-commerce.md` (FeatureRange 1–210, DetailedRange 211–End)
Reviewer: egm-comprehension
Date: 2026-11-16

## Paraphrase (what this proposes)

Getnayi is a brand-new, standalone, installable PWA for India-first video commerce: shoppers discover physical consumer goods through a full-screen vertical swipe feed of 15–60s product videos. Creators apply, get admin-approved, and upload videos carrying their own affiliate links (Meesho, Flipkart, Amazon India); the platform never issues links, pays commissions, or touches payments/refunds/delivery — purchases happen on the merchant's site. The platform monetizes on two rails: an admin-curated Deals hub (affiliate links, price-discount predicate, lifecycle draft→approved→live→expired/archived, link-health checks, automatic expiry) and clearly-labeled sponsored placements inside that hub only (no in-feed ads in v0.1). Trust is a stated pillar: pre-publish review of every video, verified badges, real counters, a report→auto-hide→admin-decision flow, and a "we are not the seller" legal stance. Target ≈200k MAU (20–40k DAU); architecture: edge-cached feed JSON, append-only analytics stream separate from the transactional store, capped Bunny Stream pipeline (≤50MB/1080p → 720p/480p, 90-day cold storage, 12-month deletion), two Vercel projects in one repo (public app + apps/admin service-role/MFA/proxy-gated console) on Supabase Postgres/Auth with RLS and hand-authored migrations. Phased delivery: Phase 0 foundation → 1 auth+PWA → 2 video → 3 consumer surfaces → 4 creator → 5 monetization ops → 6 admin → 7 hardening. Launch = closed beta (20–30 creators, 30–50 seeded deals, then public). Deferred items live in Open Questions.

## Findings

1. **[Major] Alternative A labeled "Rejected" but describes the chosen path** (lines 163–167) — fresh reader cannot tell whether greenfield was chosen or rejected. Fix: relabel as chosen option ("Reason for Selection") or move to a Decisions section.
2. **[Major] Video upload choreography contradictory** — nobody can tell who creates the `videos` row, when, or with what initial status. Data flow 2 (line 140) vs Phase 2 #11 (lines 310–315) vs #12 conflict; transcode state machine has no mapping to row states; FAILED handling unspecified. Blocks implementing upload/webhook wiring.
3. **[Major] "Analytics stream separate from the transactional DB" contradicts implementation** — same migration creates `click_events`/`analytics_events` (line 282) and `/api/events` writes there (lines 355–357). Separate schema? separate DB? or same-DB tables? Retention/aggregates/RPC location unspecified.
4. **[Major] Comments declared in-MVP but never designed** — `comments` table and "Reported comments" moderation tab exist, but no comment surface, API, rendering, or permissions anywhere in the phases.
5. **[Major] Deal status transitions missing drivers; `archived` and `product_key` undefined** — nothing flips approved→live; `live` may be derived vs stored; `archived` has no transition/UI/cron; `product_key` never defined.
6. **[Major, acknowledged by doc] Auto-hide/report semantics unresolved** — no data-model representation for "auto-hidden" state, admin "suspend" outcome, or poly-morphic report targeting (brands).
7. **[Minor] Guest behavior boundaries unstated** — guest tap on save/like/follow undefined (prompt? disabled? anonymous local?).
8. **[Minor] Undefined/unexplained terms**: EGM pipeline, tus, pg_trgm, ISR, thumb-zone, "bunched" typo, profile "history", notification delivery mechanisms (email vs in-app), onboarding route unbuilt, `ALERT_WEBHOOK_URL` unused.
9. **[Nit] Main-app file naming/stack inconsistencies** — `src/app/proxy.ts` is Next 16 convention; main app is Next 15 (middleware.ts). Tailwind v4 is CSS-first; `tailwind.config.ts` listed.

## Summary

Concept, positioning, trust posture, and scope are clear and coherent; the phased plan is largely self-contained. The blockers for a fresh reader: Alternative A contradiction, upload-row choreography, analytics-store contradiction, missing comment design, missing approved→live/archival mechanism, unresolved auto-hide semantics (acknowledged). The rest are definitional gaps and nits.
