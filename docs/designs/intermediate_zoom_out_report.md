# Stage 8 — Intermediate Zoom Out Review Report

Target: `docs/designs/getnayi-video-commerce.md` (full document)
Reviewer: egm-zoom-out
Prior stage reports read: zoom_out_report.md, comprehension_report.md, critic_report.md
Date: 2026-11-16

## Verdict

No Blockers. Architecture holds; the stack matches the org's proven patterns; the phased plan maps to the locked brief; the wedge remains defensible. The draft absorbed almost none of the Stage 6–7 findings (same Majors persist), and several proposed mitigations carry new cross-cutting risks needing explicit decisions.

## Findings

- **M1 [Major] Analytics "separate store" topology still undefined** — same-DB partitioned pipeline vs real external sink is the main remaining architectural fork; must be picked before Phase 0 migration shape and Phase 5 ingestion.
- **M2 [Major] Feed personalization pipeline has no owner, scale envelope absent** — hottest compute path (~300–700 candidate-list builds/sec peak). Frame bounds as constraints, not build commitments.
- **M3 [Major] Trust-tier fast-lane mitigation conflicts with locked trust posture** — "pre-publish review of every video" + "all final moderation decisions admin-made" vs same-day auto-publish tier. Must be decided explicitly (with capacity plan if rejected).
- **M4 [Major] Affiliate program-terms dependency still unverified and absent from Open Questions** — pre-build go/no-go gate before Phase 2/5.
- **M5 [Major] Greenfield re-imposes legacy dual-maintenance machinery** — gate suite + byte-identical types copies; suggest a small versioned shared package instead, or acknowledge the drift tax as a line item.
- **M6 [Major] v0.1 is still the whole product** — make the closed-beta 1a/1b launch slice explicit, tied to what beta must prove.
- **M7 [Major] Economics still don't close at base; second revenue rail has no money-intake path** — state v0.1 manual sponsor payment path or defer sponsorship until audience proof.

## Nits

- N1: Alternative A still labeled "Rejected" while describing the chosen path (one-line fix).
- N2: main app `proxy.ts` is Next 16 convention; Next 15 should be `middleware.ts`.
- N3: upload-row choreography has two creation paths; transcode state machine unmapped to row states.
- N4: "bunched" typo persists; "hide sponsored" toggle missing; universal claim on line 21 uncalibrated.

## Cross-cutting risks in proposed mitigations

- Trust-tier → trust/legal exposure + disclosure burden.
- External analytics sink → vendor, cost, state duplication.
- Storage quotas/upload caps → policy friction, but low downside; adopt with simple defaults.
- Cached redirect targets → small stale-link window; acceptable, make redirect DB-free.
- Scale envelope → frame as bounds, not commitments.

## Bottom line

The same seven Majors persist since Stage 5. The four decisions that must be explicitly resolved before build: analytics topology, trust-tier vs single-admin ceiling, affiliate-terms gate, launch cut; plus M5/M7 acknowledgements.
