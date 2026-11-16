# Stage 5 — Initial Zoom Out Review Report

Target: `docs/designs/getnayi-video-commerce.md`
Reviewers: egm-zoom-out, egm-inventive-catalyst (parallel)
Date: 2026-11-16

## Verdict

No Blocker findings. The document is context-sufficient, answers the "why build" challenge with a named wedge, and the architecture is viable on the org's proven stack. Main risks are strategic (distribution, moat, program terms) and internal consistency.

## Findings (Zoom Out)

1. **[Major] Affiliate-link mechanic rests on unverified program terms.** The wedge depends on creators' own affiliate links surviving the `/r/{id}` redirect. Amazon Associates India / Flipkart Affiliate / Meesho Affiliate terms commonly restrict link cloaking/wrapper redirects; some impose content-context rules. If any gateway forbids pass-through, the wedge and redirect break pre-launch. **Pre-build dependency: confirm program terms before Phase 2/5.**
2. **[Major] Distribution/GTM nearly absent for a 200k MAU target.** Implementation plan is all product engineering. No staffing/supply targets, onboarding-funnel metrics, or decision gates for shifting curated-first → creator-organic. Recommend an explicit launch workstream (what closed beta must prove, and the acquisition funnel).
3. **[Major] The wedge is a feature, not a moat.** "100% commissions" is easy to copy; trust + network effects are the durable differentiators. No competitive table and no answer to "why add a third platform." Recommend a written positioning analysis.
4. **[Major] v0.1 is the whole product.** Feed + deals + creator studio + 7-section admin + social + notifications/push + moderation + sponsorship + analytics + email + consent is a large second-system. Recommend an explicit phase 1a/1b cut (launch slice as small as the wedge allows).
5. **[Major] Reuse verification — duplication is real; seed from proven code.** Nearly every planned module exists hardened in the legacy codebase. Greenfield is the author's recorded call (not re-litigating), but vendors the proven utility modules as org-internal seeds to avoid re-earning old failure modes; plan for the permanent two-codebase drift tax.
6. **[Major] Data-model leftovers.** `video_deal_links` has no defined semantics (deals are admin-only) — define or drop. `click_events` + `analytics_events` both appear while the architecture diagram shows one stream — unify.
7. **[Nit] Altitude drops — implementation plan copies legacy ops/gate layer wholesale.** Keep minimal necessary gates (verify:crons, deploy-drift, secret-scan, visual baseline); treat the rest as conditional.
8. **[Nit] Internal inconsistencies:** Alternative A label vs body contradict; `apply-park-orphans.mjs` in tree but out of scope; "bunched" → "batched"; legal stance loses the publisher-of-deals nuance.
9. **[Nit] Open Question 1 (Vercel plan) should resolve before Phase 0** to avoid retrofitting gate scripts.

## Findings (Inventive Catalyst)

- **[Major] Creator-economics wedge decoupled from platform revenue/cost.** Creator views are the dominant cost driver; revenue rails (admin deals + hub sponsorship) are decoupled. Base case breaks even on infra. Resolution: optional coupling with no cut of creator income — creator traffic that converts into hub activations, sponsor audience tiers priced on reach, or opt-in labeled hub-deal adjacency.
- **[Major] Single-admin pre-publish review is the supply throughput ceiling.** At 200k MAU, one human reviewing every video is the limit. Resolution: trust-tier publishing — new creators pre-reviewed; verified creators get same-day auto-publish quota with randomized delayed review, machine pre-screens before human eyes, real-time revocable tiers.
- **[Major] Deal vetting checks arithmetic truth, not price freshness.** Static snapshots age; merchant prices move. Platform is publisher of deals (legal exposure). Resolution: price-freshness sweep — re-fetch live pages/feeds, snapshot current price/availability, auto-flag/expire, public "price verified today" timestamp with graceful degradation.
- **[Major] "Separate analytics store" claim vs same-DB tables.** The event tables live in the same Supabase schema; separation is conceptual, not physical. Resolution: commit to a genuinely separate sink (separate DB or stream provider) or explicitly declare same-DB partitioned pipeline with partitioning/archival.
- **[Major] Retaining the brand name + domains contradicts "clean slate."** Legacy occupies the root domain; handover is an open question. Resolution: resolve identity before build — full re-brand or deliberate shared-equity with a milestone-0 migration workstream.
- **[Nit] Brief-locked "hide sponsored" control is missing from the draft.** Restore the user-facing opt-out toggle on the hub.
- **Bonus (not a finding):** opt-in aggregate conversion bridge — creators voluntarily share their own merchant-program outcome aggregates so the platform can show ~orders-per-views without claiming conversion credit.

## Next

Proceed to Stage 6 (Comprehension Test) on FeatureRange 1–210 + DetailedRange 211–End.
