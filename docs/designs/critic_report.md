# Stage 7 — Critic Review Report

Target: `docs/designs/getnayi-video-commerce.md` (FeatureRange 1–210)
Reviewers: egm-design, egm-structural, egm-style (parallel)
Date: 2026-11-16

## Verdict

No Blockers. The document maps cleanly to the Feature-Spec blueprint with sound structure. Findings concentrate in economics mis-statement, incomplete lifecycle state machines, ambiguous entity boundaries, one self-contradictory alternative, and an unmitigated single-admin review ceiling.

## Findings (design lens)

1. **[Major] Economics claim contradicts the brief's own baseline** (line 25): "roughly breaks even" vs brief base case = $0.51 revenue vs $0.69 break-even per DAU/mo (~26% loss). Correct the sentence or embed the table + verdict. Implied burn ≈ $43k–86k/yr at base before salaries.
2. **[Major] No scale envelope anywhere** — no QPS per endpoint, DAU→QPS derivation, hot-video/hot-deal spike plan, or feed recompute budget (60s TTL at 20–40k DAU ≈ 300–700 personalized candidate lists/sec at peak). Add a compact scale section.
3. **[Major] Analytics "separate store" unimplementable as written** — same Supabase project; separate schema/DB/external sink never declared; retention/aggregates/RPC location unspecified. Declare one option and price it if external.
4. **[Major] Alternatives section fails the standard's Alternatives Rule** — Alternative A labeled "Rejected" but describes the chosen path; B/C/D attribute rejection to author preference without linked discussion (link the concepts brief's recorded decisions).
5. **[Major] Single-admin pre-publish review is an unmitigated supply ceiling** — the creator funnel is the only growth engine; one human reviewing every video caps supply and both revenue rails. Add trust-tier fast lane or declare it an explicit launch constraint with capacity plan.
6. **[Major] Video storage growth unbounded day-to-day** — no per-creator live-video quota or monthly upload cap; steady-state storage driven by upload rate (viral creator ≈ 2–2.5GB/mo effective). Add quotas + worst-case storage/egress line.
7. **[Major] Open Question 1 (Vercel plan) has no decision gate** — resolve pre-go-live given the org's Hobby silent-skip history; commit drift-check/cron-gate as day-one.
8. **[Nit] Redirect hits DB per click** — cache validated targets (60s TTL + purge) so the hot promotional path is DB-free.
9. **[Nit] Sponsor fee collection unspecified** — no invoicing/payment capture path for the second revenue rail; state v0.1 manual path.
10. **[Nit] "bunched" typo; observability tie-in missing** (spend alerts, transcode-stall alarms).

## Findings (structural lens)

- **M-1 [Major]** Alternative A label contradicts content (same as design #4, comprehension #1).
- **M-2 [Major]** Deal lifecycle: no driver for `approved → live`; `archived` has no transition/UI/cron owner.
- **M-3 [Major]** "Archival" used for two unrelated lifecycles (deal state vs media retention) — rename one.
- **M-4 [Major]** Video lifecycle couples review + transcode gates with no coordination — media state machine (pending/processing/ready/failed) vs content state (pending_review/live) intersection unspecified; failure path unmapped. Going live must require both gates.
- **M-5 [Major]** `/r/{id}` conflates two namespaces (dealId|videoId) without disambiguation; creator links vs admin deal links differ in trust source — specify route segments or ID prefixes.
- **M-6 [Major]** Sponsorship entity split undefined: flag/metadata on deals vs separate `sponsorships` bookings table — define single-source relationship.
- **M-7 [Major]** `reports` polymorphism unmodeled: videos/brands/comments targets; auto-hide mechanics per type; suspend vs ban vs remove state machine undefined.
- **M-8 [Major]** Analytics boundary unresolved (same as design #3, zoom-out #4).
- **M-9 [Major]** Wedge's external dependency never risk-assessed: affiliate redirect/cloaking program terms (Amazon Associates India/Flipkart/Meesho) are a pre-build dependency missing from Risks/Open Questions.
- **M-10 [Major]** Single-admin pre-review throughput has no mitigation (same as design #5).
- **N-1..N-5 [Nit]** "bunched" typo; ASCII diagram cosmetic misalignment; rejection rationales weak attribution without links; no consolidated Risks & Mitigations section; comments declared in-scope but undesigned in range.

## Findings (style lens)

1. **[Major] Uncalibrated universal claim** (line 21): "No existing Indian app offers creators 100%..." — absolute negative over the entire market, unverifiable from sources. Narrow to named incumbents or attribute to research.
2. **[Major] Design language asserted once, never mapped onto surfaces** — (a) the hybrid moment (bottom sheet over dark video) surface treatment unspecified; (b) deal card's chromatic budget unassigned (gray strike, red badge, countdown, save heart, vermillion CTA) — Von Restorff isolation unprotected.
3. **[Nit] "Single vermillion accent" phrasing collapses two-tier system** — distinguish interactive accent vs semantic state colors.
4. **[Nit] Sponsored differentiation label-only; "hide sponsored" toggle still missing** — add tonal separation + locked control.
5. **[Nit] No-cut wedge stated three times** — keep first, drop repeats.
6. **[Nit] Open Question 1 doubled "plan" construction.**
7. **[Nit] "plus a full refinement pass" filler; EGM jargon unexplained.**
8. **[Nit] Alternative A mislabel corroboration.**

## Consolidated action themes

| # | Theme | Severity |
|---|---|---|
| 1 | Correct economics claim (embed table + verdict) | Major |
| 2 | Add scale envelope (QPS, spikes, feed recompute budget) | Major |
| 3 | Declare physical analytics-store topology | Major |
| 4 | Fix Alternatives section (label A as chosen; link decisions) | Major |
| 5 | Trust-tier moderation or explicit capacity constraint | Major |
| 6 | Creator quota caps + storage worst-case line | Major |
| 7 | Resolve Vercel plan pre-go-live | Major |
| 8 | Complete lifecycle state machines (deal approved→live/archived; video two-gate; reports polymorphism; sponsorship entity) | Major |
| 9 | `/r` disambiguation + program-terms pre-build check | Major |
| 10 | Apply style fixes: calibrate claim, map design language to sheet/card, restore hide-sponsored, dedupe wedge | Major/Nit |
| 11 | Misc nits: typo, diagram, observability tie-in, risks section | Nit |
