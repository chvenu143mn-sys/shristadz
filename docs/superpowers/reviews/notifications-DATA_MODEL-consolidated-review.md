# Consolidated EGM Review — `docs/notifications/DATA_MODEL.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (7 of 8 lenses) — precise schema reference, but **several factual errors vs migrations** (status vocabulary, token constraint, `type` free-text) and a significant live-vs-unapplied framing problem.

---

## Findings

### 🟡 Majors

**M1. Status header is stale and misleading (zoom-out).**
"Migrations: 202610310001–202610310005 (written, not applied)" — but `202610310006_rls_restrictive_and_sweep_scheduling.sql` exists (sweeps scheduled, RLS restricted), and NATIVE_ANDROID_PUSH_MILESTONE.md (2026-11-01) records migrations actually applied and verified end-to-end. A later `202611081003` adds an engagement-stamping RPC. Update to current state or version as "plan as-of 2026-10-31".

**M2. `device_registrations_token_len` documented incorrectly (zoom-out).**
Doc says "16–4096 chars"; real constraint (migration 0002) is `token = '' or char_length(token) between 16 and 4096` — empty is legal because every revoke path blanks the raw token. The stricter non-empty form broke all three revocations (logout/account-switch) until fixed. The doc is internally inconsistent: revocation blanks `token` yet the CHECK forbids empty. Re-implementing from this doc reproduces a shipped bug.

**M3. Documented root problem left unfixed; set is symptom-adjacent (zoom-out).**
Motivation (0005) is the double-processing race; the doc states `dispatch_push_on_notification`/`process_push_queue` remain unmodified and new lease columns unused — the duplicate-delivery window still exists after all five migrations. What ships is observability + dormant schema, not the fix; no follow-up plan stated.

**M4. Parallel delivery machinery with no consolidation/retirement plan (zoom-out).**
Ledger (per-device, full state machine, claim/lease, `SKIP LOCKED`, sweep) alongside legacy per-user queue with the same lease columns + own sweep. No end-state stated: when does the ledger become driver, when is the queue retired? Permanent dual-track complexity otherwise.

**M5. Premature optimization: lease machinery at ~140-notification scale (zoom-out).**
Live data quoted sums to ~140 notifications. Claim-token/lease/`SKIP LOCKED`/lease-recovery protocol is worker-fleet machinery for a 2-minute cron. No measured contention; the actual defect is a two-writer race simpler means could close. (Defensible as staging, but architecture ahead of demonstrated need.)

**M6. "The sender" is the central actor but never defined (comprehension).**
Reads `fcm_enabled`, skips native dispatch unless `'true'`, uses project id from JSON blob, never fetches client-supplied URL — never identified or located. Largest self-containment break.

**M7. Existing delivery driver functions named but never introduced (comprehension).**
`dispatch_push_on_notification`/`process_push_queue` behavior, location, and pre-widening status set never described; "widened CHECK" can't be verified without the old vocabulary.

**M8. Migration manifest mismatch: five claimed, only two referenced (comprehension).**
Header says 0001–0005 written; body only discusses 0003 + 0004. Contents of 0001/0002/0005 never identified; no filenames given, so "apply in filename order" can't be executed.

**M9. RPC callers/cadence unspecified (comprehension).**
7 RPCs exist with no caller/trigger/cron; ledger population timing ambiguous; 404/410 → `mark_device_registration_expired` has no assigned actor.

**M10. Fan-out criteria and preference gating not specified (comprehension).**
Which `status`/`permission_state` qualify; `provisional` counted? Preference opt-outs read via unnamed RPC; applied inside fan-out or upstream?

**M11. Delivery state machine lists states but no transitions (comprehension).**
No transition graph; `batch` undefined; claim predicate not shown; lease-expiry behavior (requeue vs attempts?) unstated; `complete_notification_delivery` signature ends in "…".

**M12. "The registry" undefined; canonical type set never enumerated (comprehension).**
`broadcast→BROADCAST`, `legal→POLICY_UPDATE` attributed to an undefined registry; nine live types are sample, not contract.

**M13. Edge-mirror sources unreachable; drift apparatus unexplained (comprehension).**
`send-push/types.ts` etc. bare paths under unstated root; `edge-mirror.test.ts` compared against what? Dry-run unnamed.

**M14. `route` derivation, dedupe/collapse semantics hollow (comprehension).**
Who derives, when, by what rule; "equivalent" events undefined; `collapseKey` consumer undefined.

### 🟢 Nits

- **N1.** `idx_notification_dedupe` under-described (actual: on `("userId", "dedupeKey")` where not null — leading `userId` omitted from spec) (zoom-out).
- **N2.** Speculative device telemetry columns (locale, time_zone, device_name, installation_id, app_version, os_version, last_provider_ok_at) with no consumer; `last_provider_ok_at` admitted null in sibling doc (zoom-out).
- **N3.** `collapseKey`/`permission_state` iOS-only values on canonical table = mild provider coupling (zoom-out).
- **N4.** No in-document objective anchor (intro starts at entity relationships) (zoom-out).
- **N5.** Three expiry mechanisms with no stated interrelation (`expiresAt` vs `expire_stale_*` vs `mark_device_registration_expired`) (comprehension).
- **N6.** `notification_configuration_health()`/`notification_delivery_stats(hours)` mentioned, undefined (comprehension).
- **N7.** Companion tables in ER diagram never shown (comprehension).
- **N8.** Token rotation/revocation re-registration edge cases unaddressed (ghost devices possible) (comprehension).

### 🟡 Majors (codebase-details)

- **M15.** `device_registrations.status` vocabulary stale: doc lists `active/inactive/revoked`; migration `202611130002` (applied 2026-11-13) narrowed the CHECK to `('active','revoked')` and mapped `inactive`→`revoked` (nothing ever wrote it).
- **M16.** Push-endpoint mirror rationale misstated: "the sender never fetches a client-supplied URL" is false — `send-push/index.ts` POSTs to each stored subscription endpoint; the correct rationale is validation at write time (`validatePushEndpoint` in the subscribe route).
- **M17.** Header/staleness: six migrations exist and the schema is live downstream (`202611081003` writes `notification_deliveries`, `202611010002` quiet-hours gates it, `202611130002` alters the status check); omits `202610310006` (restrictive-RLS + pg_cron sweep wiring).
- **M18.** `type` is not free text: live `Notification_type_check` CHECK (last widened 2026-09-28, includes `SUBSCRIPTION/REPORT_UPDATE/MODERATION/ACCOUNT_UPDATE` + lowercase `broadcast/legal`) — new canonical types would violate it unless widened; `idx_notification_dedupe` is composite (`userId, dedupeKey`).

---

## Verdict

**Precise but factually stale in several places and symptom-adjacent in one.** M1/M2 (and now M15/M17/M18) are factual errors in a document that functions as the schema reference — all must be fixed before anyone re-implements from it. The root problem (M3) remains unfixed by design; the dual-track architecture (M4/M5) needs an explicit end-state. The comprehension lens confirms the self-containment gaps concentrate in the undefined sender, registry, transitions, and mirror sources.
