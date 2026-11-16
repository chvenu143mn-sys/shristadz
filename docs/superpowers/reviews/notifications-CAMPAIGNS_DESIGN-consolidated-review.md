# Consolidated EGM Review — `docs/notifications/CAMPAIGNS_DESIGN.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-comprehension, egm-zoom-out, egm-design, egm-structural, egm-style, egm-inventive-catalyst, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (8 of 8 lenses) — 20 Majors total.

---

## Findings

### 🟡 Majors (comprehension)

**M1. The "broadcast shape" is never defined.**
Campaign inserts "reuse the broadcast shape" (type broadcast, campaignId payload), but no field list for the Notification row or how campaign payload differs from direct broadcast.

**M2. The AFTER INSERT dispatch trigger is assumed, not explained.**
It's the entire delivery mechanism; nothing says what it dispatches (push? realtime? webhook?), where it lives, or whether campaign inserts follow the same path as direct broadcasts.

**M3. Status machine not mapped to RPCs.**
`draft → pending_approval → approved → scheduled → sending → completed/cancelled/expired` listed; no statement of which RPC performs which transition or what validations gate each step.

**M4. "sending" is a state nothing ever sets.**
Cron "marks completed when audience fully processed" — no step transitions to `sending`. Unreachable node in the machine as written.

**M5. Throttle and batch semantics imprecise.**
`batch_size`/`throttle_ms`/`p_batch` undefined; doesn't say whether unthrottled invocation drains the audience in one tick.

**M6. `expires_at` behavior undefined.**
Nothing says what happens at expiry (skip remaining? auto-cancelled? expired? delivered anyway?); who transitions to `expired`; can an approved-but-unscheduled campaign be picked up immediately?

**M7. Cancel-during-sending not specified.**
How cancellation stops in-flight processing; whether already-inserted notifications remain delivered; how cron detects cancelled mid-batch.

**M8. Cron reliability/idempotency unstated.**
No claim/lock/dedupe described; overlap of two 5-min ticks or mid-insert crash → duplicate notifications. Direct broadcast had a per-batch idempotency key; campaigns appear to have none.

**M9. Analytics counters have no stated data source.**
Sent/Accepted/Opened/Clicked/In-app read per campaign — where do opened/clicked/in-app-read events come from, how joined to campaign?

**M10. `timezone` semantics ambiguous.**
`schedule_at` UTC with timezone display-only, or interpreted in campaign's timezone?

### 🟢 Nits

- **N1.** `destination` never explained; "test" audience semantics undefined; no defaults for batch/throttle; stat cards unnamed; `logAdminAction` undefined (comprehension).
- **N2.** "Residual" contains an implemented item ("Campaign analytics page is implemented") — move or rename section (comprehension, zoom-out).

### 🟡 Majors (zoom-out)

- **M11.** Fails the prerequisite context check: no stated objective/motivation/root problem; assumes prior knowledge (spec parts 13G/10C referenced only in the migration).
- **M12.** Doc-code drift on emergency cancel: doc claims cancel "while draft/pending/approved/scheduled/sending", but `cancel_notification_campaign` is restricted to `created_by = v_actor` (202611020002_campaigns.sql:185–186) — an approver cannot cancel another admin's campaign, undermining the separate-approver control.
- **M13.** Stale record: the processor was broken for throttled campaigns (resume branch no-op; same first batch re-inserted every 5 min, never completed) and fixed only in `202611081001_fix_campaign_processor.sql` (2026-11-08). The doc, marked implemented 2026-11-02, still asserts "marks completed when the audience is fully processed" with no caveat.
- **M14.** YAGNI speculative schema surface: `segment jsonb` reserved, per-campaign `timezone`, distinct `scheduled` state + re-schedule RPC — built for unproven needs; the reserved column ships a contract no consumer reads.
- **M15.** `batch_size` + `throttle_ms` per-campaign knobs are premature-optimization surface: existing immediate broadcast already manages chunking (100k cap, idempotency); no proven bottleneck justifies dual configurable throttling knobs.
- **M16.** 8-state machine top-heavy for a first version; submit+approve+schedule as three separate RPCs adds ceremony without a stated approval policy.

### 🟡 Majors (design, structural, style, inventive, implementation-readiness, codebase-details)

- **M17.** Reliability gap: `process_notification_campaigns` inserts with no idempotency/dedup; cron retry after mid-batch failure or concurrent invocation double-delivers; no resume/checkpoint semantics (design, inventive).
- **M18.** State-machine ambiguity: approved-but-unscheduled campaign behavior unspecified; `expires_at`/`expired` enforcement undefined (especially partially-sent) (design).
- **M19.** Throttle semantics under-specified: 5-min cron + "one batch per invocation when throttled" is coarse; 100k cap not stated to extend to campaigns (design, inventive).
- **M20.** `list_notification_campaigns()` RPC is NOT admin-gated (no `campaign_require_admin`, granted to `authenticated`) — any signed-in client can enumerate campaign titles/audience/status via direct Supabase RPC; doc claims all six RPCs admin-only (codebase-details).
- **M21.** Doc cites only `202611020002` and "implemented 2026-11-02" but throttle/resume behavior only exists post-`202611081001`; the original processor's resume branch was a no-op (re-inserted same first batch every 5 min, never completed); fix migration unreferenced (codebase-details, impl-readiness).
- **M22.** `expired` unreachable: exists only in CHECK + UI tone map; no RPC/processor ever writes it; past-`expires_at` campaigns stay `scheduled`/`sending` forever (codebase-details).
- **M23.** Audience divergence: `all` branch includes `SUSPENDED`/`DELETED` users; direct broadcast excludes them (codebase-details).
- **M24.** Terminology collision: "creator cannot approve their own campaign" conflates authoring admin with CREATOR role (style).
- **M25.** "100k cap" uncalibrated (per batch? total audience? rows per insert?); "destination" never defined; `expires_at` semantics undefined (style).
- **M26.** Verification thin: one rolled-back 3-user happy-path test; no coverage of throttle, cancel-mid-send, expiry, failure resume, cron overlap, double-insert, self-approval (design, style, structural).
- **M27.** Cancellation during `sending` undefined; no mechanism for mid-send cancel; partial-delivery outcome undefined for users/admins (structural, inventive).
- **M28.** `timezone` semantics unspecified; `pg_cron` extension/registration not mentioned; no input validation/sanitization details (design, structural).
- **M29.** Not an implementation plan: no file list, API signatures, RPC params, schema DDL, or test plan beyond one happy-path test (impl-readiness).

---

## Verdict

**Coherent lifecycle intent, written for someone who already knows the pipeline.** The broadcast shape, dispatch trigger, and analytics event flow are all assumed. A fresh reader cannot fully reconstruct delivery or the state machine's edges. Most fixes are one-line definitions or links to the sibling docs (ARCHITECTURE/DATA_MODEL/RETRY_AND_RECOVERY), which exist in the same folder. The zoom-out lens adds the most actionable finding: the emergency-cancel claim contradicts the shipped RPC (M12) and the "completed" status is stale post-2026-11-08 (M13). Codebase-details adds the most serious findings: `list_notification_campaigns` is not admin-gated (M20) and the documented behavior only matches the post-fix migration (M21).
