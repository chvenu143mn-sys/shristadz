# Consolidated EGM Review — `docs/notifications/RETRY_AND_RECOVERY.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md
**Status:** REVIEW COMPLETE — 4 Blockers (comprehension) + 3 Blockers (design/structural: mandatory sections), 15 Majors total.

---

## Findings

### 🔴 Blockers (comprehension)

**B1. Relationship between queue and ledger never explained.**
Two parallel state machines with different vocabularies (`pending/processing/sent/failed/skipped/dead` vs `PENDING/PROCESSING/ACCEPTED/RETRY_PENDING/FAILED/SUPPRESSED/EXPIRED`); never stated which component owns which table, creation order, whether every queue row has a ledger row, or how they stay consistent.

**B2. `deferred` used as state/outcome but exists in neither state machine.**
Quiet hours: "the sender returns `deferred`" — absent from both status lists. Response code? persistent state? transient signal? What happens to an already-`processing` row when quiet hours start?

**B3. `notification_missing` used but not defined as a ledger state.**
Recovery settles rows as `skipped`/`notification_missing`; ledger list has no `notification_missing`. Undocumented state or does it refer to a column/note?

**B4. No mapping between queue statuses and ledger states.**
Never asserted `sent`→`ACCEPTED`, `failed`→`FAILED`, `skipped`→`SUPPRESSED`, `dead`→`EXPIRED`. A naive reader cannot know which sink/source pair corresponds to which outcome.

### 🔴 Blockers (design, structural)

**B5. Alternatives Rule failed (design, structural).**
No alternatives considered/rejected with rationale — e.g., exponential vs fixed backoff, 5-attempt cap choice, lease+pg_cron claiming vs external broker (SQS/Sidekiq), two-store queue+ledger vs single store.

**B6. Risks & Mitigations absent (design, structural).**
No failure modes (sweep outage, clock skew, provider outage, dual-write divergence), no security implications (queued recipient tokens/PII at rest), no scalability limits (queue growth under mass provider failures).

**B7. No Problem Statement/Goals/Non-Goals; no scope boundary (design, structural).**
Delivery semantics (at-least-once vs exactly-once), out-of-order delivery, provider-ack handling unstated.

### 🟡 Majors

**M1. Context insufficiency: no objective/status, undefined vocabulary (zoom-out).**
Opens directly with queue states; never states what it documents, why (at-least-once), or whether it describes live behavior or not-yet-applied design (sibling README says migrations written/not applied, Edge Function changes not deployed). Terms ("immediate dispatcher", "cron", "quiet hours", "per-device attempt ceilings") undefined.

**M2. Retry parameters and edge cases unspecified (comprehension, zoom-out).**
"Exponential backoff with jitter, capped" — no base/factor/jitter/cap; "age ceiling" for `dead` undefined; lease duration undefined; per-device attempt ceilings unnamed/unlocated; quiet-hours deferral mechanics and 5-attempt interaction undefined; state machines incomplete as specifications (no conditions for skipped/SUPPRESSED/EXPIRED, terminality).

**M3. "The sender" never identified (comprehension).**
Every mechanism hinges on "the sender" returning `deferred`; no function/module/service named; "the immediate dispatcher" anonymous.

**M4. Sweep schedules and re-claim behavior unspecified (comprehension).**
No cadence; what happens after an expired lease is swept (reset to PENDING? re-queued? dead-lettered?).

### 🟢 Nits

- **N1.** No document metadata (date/status/owner/cross-refs) (comprehension, zoom-out).
- **N2.** "claim token" mentioned, never defined (comprehension).
- **N3.** Missing from README index; overlaps DELIVERY_RELIABILITY.md unlinked (zoom-out).
- **N4.** `deferred` absent from the queue-status list; priority between `failed` (5 attempts) and `dead` (age ceiling) when both trigger unspecified (structural).
- **N5.** "per-device attempt ceilings" undefined — no value or configuration location (structural).
- **N6.** No observability/alerting for stuck `PROCESSING`, dead-letter counts, retry-storm events (design).
- **N7.** Terminology drift: "sender", "immediate dispatcher", "cron" referenced interchangeably without definition (design).

### 🟡 Majors (design, structural, style)

- **M8.** No documented status mapping between the two state machines; no source-of-truth store named; write order/reconciliation rule absent (design, structural).
- **M9.** HTTP 429/rate-limit omitted from classification (would be mis-bucketed) (structural).
- **M10.** Deferral vs 5-attempt counter / `dead` age ceiling interplay undefined; "type" boundary for security/account exemption undefined (design, structural).
- **M11.** Lease-expiry reclaim vs in-flight processing race: slow provider/hang lets a sweep reclaim a live row → duplicate delivery; no fencing (claim-token check before send) or lease-duration-vs-processing-time bound (structural).
- **M12.** "Idempotent" asserted, no provider-boundary idempotency key/dedupe documented; no dead-letter visibility/alerting (structural).
- **M13.** `notification_missing` settlement has no stated root cause or detection path (design).
- **M14.** At-least-once duplicate risk unaddressed: crash after send before commit → row reclaimed and re-sent; no idempotency/dedupe or exactly-once guarantee (design).
- **M15.** Error classification underspecified: no concrete status-code → retry/fail-fast/expired mapping; no default for unclassified errors (429, malformed) (design).
- **M16.** Cross-store consistency absent — no reconciliation between queue and ledger outcomes; no repair path beyond age-only sweeps (design).
- **M17.** Lease parameters undefined: duration, sweep cadence, clock-skew handling; "prevents double-claim" depends on them being correct (design).
- **M18.** `notification_missing` used as a settlement state but appears in neither state machine (style).

---

## Verdict

**High-level sketch of a retry/lease/recovery protocol — right shape, not implementable from itself.** The blockers are mandatory standard sections (B5–B7) plus the queue↔ledger relationship, undefined `deferred`/`notification_missing` states, anonymous components, and every tunable parameter. No new code/architecture is called for; the fixes are documentation-completeness work.
