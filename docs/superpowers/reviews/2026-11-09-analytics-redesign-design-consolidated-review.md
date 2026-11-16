# Consolidated EGM Review — `2026-11-09-analytics-redesign-design.md`

**Review mode:** Consolidated (uninterrupted, 5-stage rubric)
**Date:** 2026-11-14
**Reviewers (fresh context, read-only):** egm-zoom-out, egm-inventive-catalyst, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness, egm-codebase-details
**Standard applied:** feature-spec-standard.md
**Semantic split:** no `## Detailed Implementation Plan` boundary → full-doc review
**Status:** REVIEW COMPLETE (8 of 8 lenses) — **spec fails the standard as written** (3 Blockers): the RPC's `ProductLink` column contract is not backed by repo state, the spec is a post-hoc record of already-shipped work, and it has a significant internal scope contradiction.

---

## Consolidated Findings

### 🔴 Blockers

**B1. Missing mandatory "Alternatives Considered" section (structural, style, design).**
The standard fails any spec proposing a single path without documented rejects. This spec commits to one new RPC (`brand_dashboard_stats`), one new route, one preview mechanism, one aggregation strategy — with no rejected alternatives or trade-offs anywhere (e.g., reading `interaction_events` directly vs. materialized rollups; RPC vs. view vs. API-side aggregation; per-day SQL grouping vs. extension; preview flag mechanism). All three reviewers independently flagged this as a hard fail.

**B2. Internal scope contradiction: §2 vs §11 — per-video analytics is both out of scope and added (comprehension, design, style, zoom-out).**
§2 "Out of scope" says `/settings/media/[id]/analytics` is "unchanged in this iteration" and "no new metrics/events/producers". §11 (user-approved expansion) adds per-video analytics redesign, All-Videos view, per-deal analytics, All-Deals view, and 7 insight cards. The doc never says §11 supersedes §2, and the §11 surfaces have **no data contracts, routes, components, or tests anywhere in the spec** — §3–§8 cover only creator analytics + brand dashboard. A reader cannot reconstruct what will actually be built.

**B3. Non-existent reference — the RPC's `ProductLink` column contract is not backed by repo state (codebase-details).**
Spec §4.2 and migration `202611091001_brand_dashboard_stats.sql` query `public."ProductLink"` on `"brandId"` and `"createdBy"` (`or pl."createdBy" = p_user_id`). Neither column exists in the tracked code (checked `src/types/database.types.ts` ProductLink Row: clickCount/couponCode/dealId/description/goodFor/…/videoId — no brandId/createdBy; no migration adds them). The RPC would fail at runtime/apply (`column pl.brandId does not exist`) unless an undocumented out-of-band schema change exists. A reader cannot build the spec's contract from the repo.

---

### 🟡 Majors

**M1. The §11 expansion is unintegrated — no data contracts, testing, or rollout for any new surface (comprehension, style, design).**
Retention, follower growth, best-time-to-post, recency pulse, returning-shopper, per-deal lifetime curve, period compare: none have an RPC/endpoint/data-flow defined. The repo later filled gaps ad hoc (`202611091002_creator_insights.sql`, `202611091003_brand_deal_stats.sql`) — the spec should have defined these contracts.

**M2. "Returning-shopper rate" is not computable from Phase-1 data (inventive, style, zoom-out).**
Getnayi Phase 1 has no checkout/cart/payments (external links only). A true returning-shopper rate needs purchase data that doesn't exist. Only a repeat-engagement proxy (e.g., repeated `store_click` per user) is possible. Define it explicitly as an engagement proxy (and label it on the surface) or drop it.

**M3. Brand range set inconsistent: 28D vs 30D (comprehension, style, design).**
§6 mobile says "7D/28D/90D"; §4.2 and §12 define the API subset as `d7/d30/d90`. `d28` and `d30` are distinct RangeIds. Pick one and keep label ↔ RangeId ↔ `p_since` mapping in lockstep.

**M4. Token-purity violations: raw hex not in the design system (design, style, zoom-out).**
`#4ADE80`/`#F87171` (delta chips) and `#26292F` (border) are not in `src/design-system/colors.ts`/`tokens.css` (actual: `#30A46C`/`#E5484D`/`#292929`). Map to existing tokens or add them deliberately (which would trip `verify:tokens` if not registered).

**M5. Brand Export button has no data path (structural, comprehension).**
§6 desktop layout specifies an Export button; §4.2 defines no brand export endpoint, and §2 out-of-scope forbids export formats beyond creator CSV. Resolve: either add a brand export contract or remove the button.

**M6. RPC is directly callable by `authenticated` with arbitrary `p_since` (design).**
Guard is `auth.uid() = p_user_id OR ADMIN` — no role check inside the RPC (BRAND only enforced at the route), and no clamp on `p_since` (a brand user can request their full history with an epoch `p_since`). Enforce role + clamp inside the RPC since it's directly callable; add rate limiting on `/api/brand/dashboard`.

**M7. Implementation precedes the design review — process inversion (inventive).**
The spec says "Proposed (awaiting review)" but `202611091001_brand_dashboard_stats.sql` and `202611091002_creator_insights.sql` already exist committed, implementing it verbatim. Either flip to an authoritative post-implementation record + retro-audit, or hold the migrations until review lands. §12 open decision #3 (`product_open` in allowlist) is already answerable: verified present in `202610140001_secure_event_ingestion.sql` (lines 63–64).

**M8. Preview is not actually isolated (inventive).**
The brand route `/brand/dashboard` is "added but not linked" — any authenticated BRAND-role user can reach it by direct URL as soon as it ships. Carry the preview flag into the server-side route guard (404 until promotion).

**M9. Missing problem statement/success criteria (design).**
§1 tells *what*, not *why* (user pain, what's wrong with current creator analytics) and has no measurable success metrics. Add motivation + 2–3 acceptance metrics.

**M10. Repeated full-ledger scans with no scale plan (inventive).**
The RPC runs ~10 overlapping passes over `interaction_events` per request (4 totals + 4 previous-window + daily + per-product). The index makes each pass assisted, but dual-window deltas double the work. Leverage the existing `metrics_snapshot_cron` pattern (`202609050001`) for a precomputed snapshot, or collapse to one pass with FILTER clauses.

---

**M11. RPC performance/scale risk only deferred — no verification outcome, no pagination (structural respin).**
"Add index if missing (check migration 202610140001)" has no verification outcome; per-product aggregate result size is unpaginated; the delta-vs-previous-window scan cost (second full window scan per request) is unconsidered. At scale this is a full-table aggregation per request.

**M12. Ownership-guard double-counting edge case (structural respin).**
Fallback `createdBy = p_user_id` alongside `brandId = p_user_id` can match the same rows twice when both columns point to the same user (or a user acting as both creator and brand). SECURITY DEFINER bypasses RLS, so correctness depends entirely on this inline guard.

**M13. Gating asymmetry between surfaces (structural respin).**
`/api/brand/dashboard` 403s any non-BRAND (including ADMIN), yet the RPC explicitly permits ADMIN; the creator surface additionally requires `entitlements.analytics` while the brand route does not — two different entitlement models on parallel surfaces, not reconciled.

**M14. RPC spec is contract-level only — no SQL body, no bucket/delta semantics, no output typing (impl-readiness respin).**
No timezone/bucket definition for the daily series; delta-vs-previous-window semantics unspecified (absolute vs %, behavior when previous window has zero events); no explicit output column typing. `search_path=public` ownership-guard pattern referenced but guard body not drafted.

**M15. No chart library/dependency decision; no chart spec (impl-readiness respin).**
Custom SVG vs Recharts vs other is unchosen; axes, tooltips, gridlines, series color assignment (accent restricted to primary series only), tick/copy rules unspecified.

**M16. Exact file boundary missing (impl-readiness respin).**
No migration filename, RPC file path, API route file path, server/client component paths, nav-link edit locations, or test file list. Only route strings are named; no Phase-5 write allowlist can be constructed.

**M17. New `GET /api/brand/dashboard` response JSON is unpinned (impl-readiness respin).**
Field names/types for totals, deltas, daily series, and per-product aggregates are left to the implementer; the client component cannot be written against an unspecified shape.

**M18. Test plan lists categories, not cases (impl-readiness respin).**
No RPC ownership-guard denial, no 401/403 route guard, no zero-product/brand-without-profile, no zero-delta/division-by-zero, no timezone/date-boundary tests; nothing covering §11 views/insights. "Verify in migration" steps push open questions into implementation.

### 🟢 Nits

- **N1.** Env-var typo: `NEXT_PUBLIC_ANALYTICS_PREVIEW` (should be ANALYTICS) (design, style).
- **N2.** Section numbering skips 10 (9 → 11) (design, style).
- **N3.** Rollback claim incomplete: RPC migration should ship a `.rollback.sql` dropping the function (design).
- **N4.** "RPC is additive and harmless" uncalibrated — state rollback mechanism (style).
- **N5.** Repeated allowlist-verification boilerplate — consolidate to one named pre-implementation gate (style).
- **N6.** Creator analytics access model may omit ADMIN (hasCreatorCapability includes ADMIN) (style).
- **N7.** Daily-series timezone (UTC vs IST) unspecified (structural, comprehension).
- **N8.** "Previous equal window" semantics undefined (calendar-aligned vs trailing) (comprehension, structural).
- **N9.** Invalid `range` param handling unspecified (structural).
- **N10.** No automated pgTAP-style test for the new SECURITY DEFINER RPC (structural).
- **N11.** "Add index if missing" deferred; if absent at ship, full-table scan risk stands (structural).
- **N12.** Generated-type contract not mentioned: both `database.types.ts` copies must be regenerated in the same commit (design).
- **N13.** `FullAnalytics = AnalyticsPayload & { range; insights }` references undefined types (comprehension).
- **N14.** §11 "existing tables only" feasibility asserted, not proven per insight (design).
- **N15.** Chart accessibility (aria/fallback) not specified; mobile "segmented control" vs "bottom sheet" range picker relationship unclear (design).
- **N16.** Delta-chip colors `#4ADE80`/`#F87171` are raw hex outside the token set — must be added to `src/design-system` tokens, not inlined (structural respin).
- **N17.** RPC contract ambiguity: "p_since -> now" plus "deltas vs previous equal window" implies a second implicit window but the parameter signature only carries one timestamp; month-boundary lengths (d30 vs calendar month) could make the delta window unequal (structural respin).
- **N18.** Preview uses two toggle mechanisms (query param OR build-time env flag); env-flag path requires a rebuild to flip, so "rollback = flag flip" only holds for the query-param path (structural respin).
- **N19.** Open decisions (preview flag, brand range set, `product_open` allowlist) deferred to "resolve in plan" but no plan artifact exists — implementer must make these decisions (impl-readiness respin).
- **N20.** §6 desktop "Export button in top bar" conflicts with out-of-scope "no export beyond creator CSV" — brand export existence ambiguous (impl-readiness respin).
- **N21.** Title/§1 frame scope as creator + brand dashboard only; §11 makes the header materially misleading (impl-readiness respin).
- **N22.** Stale status/contradiction: header says "Proposed (awaiting review)" but every planned artifact already exists in the codebase — migrations `202611091001/002/003`, `/api/brand/dashboard` route + test, `/brand/dashboard` page + `BrandDashboardClient.tsx`, preview flag wired in `creator/workspace/analytics/page.tsx` and `/brand/manage`, §11 surfaces live (`/brand/deals/[id]/analytics`, `/api/brand/deals-analytics`, `/settings/media/[id]/analytics`). The doc describes already-shipped work as to-be-built (codebase-details).
- **N23.** Guard mismatch: spec §4.2 "403 if … no brand profile" vs implemented route checks `role === "BRAND"` only (no `brand_profile_complete()` check); creator analytics access in spec vs `canViewAnalytics` (plan-only, no creator-capability check) (codebase-details).
- **N24.** Token hex mismatch: spec lists `#26292F`/`#4ADE80`/`#F87171`; actual `colors.ts` uses `line #292929`, `success #30A46C`, `error #E5484D`; `#D7D9DE` is `verified`, not ink (codebase-details).
- **N25.** Response shape: spec implies routes return `FullAnalytics`/dashboard directly; implemented creator route wraps `{analytics}`, brand wraps `{dashboard, range}` (codebase-details).
- **N26.** UI drift: §6 mobile "bottom sheet range picker" not implemented (inline segmented control on both breakpoints); brand dashboard link from `/brand/manage` exists only when preview flag is `"true"` (conditional, matches §7) (codebase-details).
- **N27.** §12 open decisions all resolved in code (d7/d30/d90; env flag chosen; `product_open` confirmed in `202610140001` allowlist) (codebase-details).

---

## Reviewer Coverage & Traceability

| Stage / Lens | Reviewer | Status | Key contribution |
|---|---|---|---|
| 5 Zoom Out | egm-zoom-out | ✅ | M4, M2, M5, M3, M7 (partial) |
| 5 Inventive Catalyst | egm-inventive-catalyst | ✅ | M2, M7, M8, M10 |
| 6 Comprehension | egm-comprehension | ✅ | B2, M1, M3, M5, N7–N8, N13 |
| 7 Critic | egm-design | ✅ | B1, B2, M1, M4, M6, M9, N1–N4, N12, N14–N15 |
| 7 Structural | egm-structural | ✅ | B1, M3, M5, N7–N11 |
| 7 Style | egm-style | ✅ | B1, B2, M1, M3, M4, N1–N2, N5–N6 |
| 9 Implementation readiness | egm-implementation-readiness | ✅ (2 runs) | M14–M18, N19–N21 |
| 9 Codebase details | egm-codebase-details | ✅ | B3, N22–N27 |

---

## Verdict

**Spec fails the standard as written** (2 Blockers: Alternatives section; §2/§11 contradiction) with a cluster of Majors concentrated in the unintegrated §11 expansion and the real metrics (M1–M2). The core creator-analytics + brand-dashboard design is sound (reuse of existing RPC pattern, good leverage, correct token discipline *intent*). Fixes are structural: add Alternatives; reconcile §2/§11; convert §11 into real data contracts; resolve the token hex values; rate-limit + clamp `p_since` in the RPC; and — given migrations already exist — decide whether this document is a plan or a post-hoc record (M7).
