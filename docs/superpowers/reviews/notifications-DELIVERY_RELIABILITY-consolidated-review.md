# Consolidated EGM Review — `docs/notifications/DELIVERY_RELIABILITY.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (7 of 8 lenses) — 3 Blockers, 15 Majors total.

---

## Findings

### 🔴 Blocker

**B1. Undefined/unlinked terms make the contract unreconstructable (comprehension).**
FCM, VAPID, HTTP v1, "Edge Function", "RPCs/triggers", `mark_device_registration_expired`, `mark_push_subscription_expired` are all used without inline definition or link; the cross-reference to RETRY_AND_RECOVERY.md gives no path, and the lease/attempt-cap mechanics live entirely there. A naive reader cannot reconstruct which platform hosts the producer or what the expiry functions do.

### 🟡 Majors

**M1. FCM presented as live without caveat; sibling docs say dormant (zoom-out).**
"Guarantees (what we actually provide)" presents FCM HTTP v1 as part of the live pipeline and `mark_device_registration_expired` as an active terminal outcome. The canonical README says native FCM is dormant (no Firebase project, no client, no registered device; Edge Function native leg never delivered to a real device). Code confirms the FCM path only runs when registered devices exist (`devices.length > 0`) — currently unreachable in production. Mark the native path as designed-but-not-live.

**M2. Substantial duplication of RETRY_AND_RECOVERY.md / DATA_MODEL.md; missing from README index (zoom-out).**
The doc restates claiming, `FOR UPDATE SKIP LOCKED`, terminal vs retryable states, and recovery — content already in the sibling docs — and is NOT listed in `docs/notifications/README.md`'s index (which lists only 5 of 11 files). Parallel re-stating is a drift surface; the state taxonomy already shows early divergence (see N1). Fold into a single authoritative reliability doc or link.

### 🟢 Nits

- **N1.** "Atomic claim: both claim paths use lease expiry" overstates the queue path. Ledger `claim_notification_deliveries` has a true claim-token lease; `process_push_queue` uses `FOR UPDATE SKIP LOCKED` + attempt cap with **no lease** (`expire_stale_push_queue` is an age-only ceiling). Attribute lease to ledger, age ceiling to queue.
- **N2.** Terminal-state list omits `PROCESSING` (real ledger state) and the entire queue terminal set (`sent`/`skipped`/`dead`) — reference RETRY_AND_RECOVERY.md for the full state machine instead of half-restating.
- **N3.** Architecture diagram omits the ledger write from the send step; `notification_deliveries`' role vs the queue's is not stated; nothing defines how devices are enumerated for a notification (comprehension).
- **N4.** "Per-device delivery ledger" names no columns or uniqueness constraint beyond the idempotency key; the unique index is implied, not stated (comprehension).

### 🟡 Majors (comprehension)

- **M3.** State machine unspecified: terminal/retryable states listed but no transitions (`PENDING` → ? → `ACCEPTED`; how `RETRY_PENDING` re-enters the queue; what `SUPPRESSED` means or who triggers it).
- **M4.** "Retryable per type" unqualified: which 4xx/5xx codes map to retry vs terminal expiry is never enumerated.
- **M5.** Queue vs ledger granularity mismatch unexplained: queue is per notification+user, ledger per notification+device; how one queue row fans out to many devices (and how idempotency keys are generated per device) is not explained.
- **M6.** Cron retry parameters missing: frequency, timeout, and how retries interact with lease expiry are absent.
- **M7.** Broadcast idempotency conflict: "broadcast batches use an idempotency key server-side" vs the per-notification+device key — how broadcast identity is derived is unclear.

### 🔴 Blockers (design, structural)

- **B2.** Alternatives Rule failed: single architecture (Postgres queue + ledger) with no rejected alternatives (transaction-outbox, external queue, exactly-once via consumer idempotency, single-provider path) (design, structural).
- **B3.** Not an implementation plan: zero file paths, no SQL/RPC signatures, no test plan, no phasing — fails zero-decision rule (design, structural, impl-readiness).

### 🟡 Majors (codebase-details, design, structural, style, inventive)

- **M8.** `process_push_queue` does NOT use lease expiry — lease columns added in `202610310005` are never written; queue "lease expiry"/reclaim does not exist (codebase-details).
- **M9.** No production consumer of `claim_notification_deliveries`; Edge Function acks with null token; `send-push` marks per-user queue row `sent` when ANY device succeeds — sibling device `RETRY_PENDING`/`FAILED` never retried; per-device at-least-once unbacked (codebase-details).
- **M10.** FCM dormant: adapter header "implemented but DORMANT"; no Firebase project/service account; guarantees are web-push-only (codebase-details).
- **M11.** "Broadcast batches use an idempotency key server-side" false: campaign processor dedupes via `NOT EXISTS` on `data->>'campaignId'`, not an `idempotency_key`; queue `dedupe_key` column unused (codebase-details).
- **M12.** Error classification contradictory: "4xx/5xx = retryable per type" beside permanent token faults (4xx-class) terminal; 3xx unclassified; web branch retries every non-404/410 (incl. 400) (style, codebase-details).
- **M13.** Granularity mismatch unexplained: per-user queue → per-device ledger fan-out never described (style, structural).
- **M14.** No Problem Statement/Goals/Non-Goals/Alternatives/Risks — risk coverage only fragmentary (style, design, structural).
- **M15.** At-least-once + idempotency interplay undefined; dedupe window, duplicate visibility, per-batch vs per-device key scoping unspecified (structural).

---

## Verdict

**Factually sound on the web-push path; overstates FCM's operational status.** The substantive mechanics verify against code (per-(notification,device) ledger, idempotency_key, SKIP LOCKED, attempt caps, 404/410 expiry wiring). Fix M1 (dormant caveat), M2 (dedup/index), B1 (define/link terms, state transitions), B2/B3 (mandatory sections), and M3–M15 (state machine, retry classification, fan-out, retry params, queue-lease overstatement) before relying on it.
