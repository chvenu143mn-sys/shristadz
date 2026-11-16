# Consolidated EGM Review — `2026-10-31-unified-notification-backend.md`

**Review mode:** Consolidated (uninterrupted, 5-stage rubric)
**Date:** 2026-11-14
**Reviewers (fresh context, read-only):** egm-zoom-out, egm-structural, egm-style, egm-implementation-readiness, egm-comprehension, egm-inventive-catalyst, egm-design, egm-codebase-details
**Standard applied:** feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (8 of 8 lenses) — the plan is **exceptionally well-evidenced but internally inconsistent**: it omits the sixth migration from its own file manifest, its prose contradicts its own migrations, and its "no producers" premise is false against the current tree.

---

## Consolidated Findings

### 🔴 Blockers
None (all four completed reviewers agreed no structural blocker).

### 🟡 Majors

**M1. Sixth migration absent from the File Structure manifest (structural, style, implementation-readiness).**
The plan lists five migrations (0001–0005), but Task 8 / Evidence say "six migrations" and `202610310006_rls_restrictive_and_sweep_scheduling.sql` exists on disk and is in the "six". A worker following the plan cannot map "apply the six migrations" to files — one of six is undiscoverable from the plan.

**M2. Contradiction: Follow-Up 5 ("10 permissive policies NOT changed") vs migration 0006 Part A (reformulates exactly those 10 to restrictive) (structural, style, zoom-out).**
Two statements in one document cannot both be true; a reader following the plan would either apply the migration and believe it was out of scope, or trust the follow-up and wrongly skip it.

**M3. Contradiction: Follow-Up 6 + "Unimplemented/Deferred" table (sweeps "not scheduled") vs migration 0006 Part B (schedules both sweeps via pg_cron daily 05:10/05:20) (structural, style).**
The "follow-up" reads as a live open question but describes a state the plan itself already resolved; executing Follow-Ups 5/6 as written would duplicate or conflict with 0006.

**M4. Migration 0005 changes an existing function body despite the opposite claim (structural).**
File Structure says 0005 "Supersedes nothing; no existing function body changes", but 0005 contains `create or replace function public.expire_stale_push_queue(...)` with a new age-only body dropping the `attempts >= 5` clause. The plan's own migration set implements the maximum-age ceiling; the prose says it does not.

**M5. The headline idempotency defect ("one push per notification per device") is not actually closed — the fix is inert scaffolding (zoom-out, structural).**
The trigger + `process_push_queue` can still act on the same row; the delivered fix is additive-only (lease columns, `dedupe_key` + unique index, widened `processing` status) but migration 0005 itself says "deliberately NOT used by the current code" and no worker calls the lease path. The declared defect remains live as shipped.

**M6. YAGNI: a large dormant surface with zero consumers (zoom-out).**
`device_registrations` + RPCs, `notification_deliveries` + claim/lease RPCs, FCM adapter, lease/dedupe columns all ship with no client, no Firebase project, no worker using the lease path. The counter-argument (inert + additive + gated) is real, but the cumulative maintenance cost (mirrored allowlist ×3, fixture drift tests, mutation testing, 4 extra dry-run validators) is heavy for a feature with no scheduled consumer. At minimum, defer the lease/claim machinery until the worker exists.

**M7. Live-data contradiction: "all 10 production subscriptions are fcm.googleapis.com" vs "Active push subscriptions | 3" (structural, style, zoom-out).**
Both asserted as unqualified facts with no timestamp; a reader cannot tell which is true or whether the allowlist justification is stale.

**M8. Unresolvable cross-references (style).**
"See §7", "See §4", "ARCHITECTURE §7, Defect F", and "Part 1,3,4…24" of an unlinked external request: the reader cannot verify claims or scope mapping without the parent document.

**M9. Incomplete test/tooling manifest — at least 8 artifacts missing (structural, style).**
`fcm-adapter.test.ts`, `sw-execution.test.ts`, `push-endpoint-adversarial.test.ts`, `timing-safe-auth.test.ts`, `dry-run-rls-behaviour.mjs`, `dry-run-device-rpc.mjs`, `dry-run-fanout-behaviour.mjs`, `dry-run-provider-config.mjs` all exist on disk but are absent from the "Tests (create)"/"Tooling" tables, breaking traceability.

**M10. Duplicate file ownership: Task 5 and Task 6 both create `providers/fcm.ts` (structural).**
Task 6 carries the substantive content; overlap makes ownership ambiguous.

**M11. Security triage: only the Discord webhook is slated for rotation though all three secrets surfaced (style).**
`vapid_private_key`, `push_dispatch_secret`, and the webhook all "surfaced during reconnaissance"; Follow-Up 1 rotates only the webhook. Rotate all three or document why not.

**M12. Preference-key drift gate doesn't validate against the live Settings store (structural).**
The gate compares type→preference-key tables between the two TS copies only — not against the actual preferences store the UI toggles read/write. This is exactly the failure class the plan fixed (inert "Platform updates" toggle); a key mismatch would silently reproduce it.

**M13. Task 5's drift test and Task 6's gate are cross-labeled (style).**
"caught by the Task 6 drift test" should be Task 5; the `edge-mirror.test.ts` gate lives in Task 5.

---

**M14. Scope anchor missing — "Part 1, 3, 4… 24" request never linked or summarized (comprehension respin).**
A naive reader cannot reconstruct why Parts 2/8/19/21/22 are deferred, or what "10 (A/F)"/"14 (event model)" mean.

**M15. New columns' purpose undefined (comprehension respin).**
Migration 0001 adds `actorId, route, expiresAt, dedupeKey, collapseKey, schemaVersion` with index notes only. Who consumes `dedupeKey`/`collapseKey`/`schemaVersion`, and what behavior they drive, is never explained.

**M16. Defect fixes not mapped to files (comprehension respin).**
Token-length CHECK relaxation (defect 18), `timing-safe.ts` extraction (defect 23), and RLS `restrictive` reformulation are described as fixes, but no migration/file is identified for any. "ARCHITECTURE §7" and "§4" point to sections absent from this document.

**M17. Channel-label ambiguity (comprehension respin).**
"One `sent` event per channel, labelled `ios` or `android`" — what label web push is emitted under is unspecified; per-device vs per-channel semantics for web are not stated.

**M18. Mirror/duplication architecture — drift made observable, never prevented (inventive respin).**
The plan accepts three+ hand-maintained copies of type/route/delivery-state logic (app `src/lib`, edge `send-push`, `public/sw.js`) synchronized only by differential tests. The document's own defect log proves the duplication already caused real bugs (preference drift, `/pricing` missing, status-0 divergence). IFR: single source of truth emitting edge/sw copies at build time (codegen); drift becomes impossible by construction.

**M19. Duplicate-push race only partially closed (inventive respin).**
The new state guard protects the ledger record, not against two HTTP sends to the provider; lease/claim columns exist but "no worker calls the lease path yet." Structural fix: DB-level dedupe (unique constraint on notification+device, or `pg_advisory_xact_lock` in the sender) so the second invocation no-ops.

**M20. Dormant FCM + ledger become production security surface with no live exercise (inventive respin).**
Zero producers, zero real-device verification; new tables + RLS ship untested. Treat as strictly-dormant and exercise token-revocation/owner-scoped paths via synthetic data before enablement — not after.

**M21. `allowImportingTsExtensions: true` is a global compiler-flag change for test infrastructure (inventive respin).**
Document the blast radius (it already bites `typecheck` if reverted) and keep it pinned with a comment in `tsconfig.json`, not just in this doc.

**M22. Migrations count: "six migrations" vs five defined (design respin).**
File Structure lists five (202610310001–0005); Task 8, Evidence ("<6 files>"), and follow-up 2 say six. A sixth migration is either missing from the table or the counts are wrong.

**M23. Modified table ships with a permissive policy proven to be decoration (design respin).**
Follow-up 5 defers reformulating the 10 permissive deny policies, but the plan itself modifies `push_delivery_queue` (0005). A table the plan edits ships with a policy proven to be decoration (permissive `using(false)`); if a permissive policy is later added, queue rows/endpoints expose to anon. Fix within touched scope or block with an explicit gate.

**M24. "Maximum notification age" acceptance item unimplemented, remedy undecided (design respin).**
Follow-up 6 admits the spec item is not implemented (unreachable `expire_stale_push_queue`) and leaves the remedy undecided (schedule + attempt ceiling vs correct the header). An open decision point ships with the plan.

**M25. "No producers" premise is false — `apps/mobile/` exists and calls the RPCs (codebase-details respin).**
The Unimplemented/Deferred section says "No Expo/React Native project exists (`apps/` contains only `admin`, `design-lab`)" and "No client calls `upsert_device_registration` because there is no client". Both are false: `apps/mobile/` exists (Expo ~56 files, `@react-native-firebase/messaging` ~22) and `apps/mobile/src/features/notifications/deviceRegistration.ts` calls `upsert_device_registration`, `revoke_device_registration`, `revoke_all_device_registrations` — the exact RPCs from migration 0002.

**M26. Task 7 API audit omits shipped behavior — quiet-hours gate + route outside the plan's scope (codebase-details respin).**
The sender integration list (items 1–5) and the audit ("Every live notification/push route was read end-to-end") omit the quiet-hours gate now in `send-push/index.ts` (`notification_quiet_hours_next_allowed`, deferral writes to queue+ledger) and the `/api/push/quiet-hours` route; migration `202611010002_quiet_hours.sql` (2026-11-01) sits outside the plan's migration set. Shipped behavior exceeds the documented scope with no plan coverage.

### 🟢 Nits

- **N1.** Task 1 count mismatch: "8 assertions" vs "all 7 assertions" (visible block has 7 `it`/8 `expect`) (style, structural).
- **N2.** "labelled `ios` as `android`" typo — should be "labelled `ios` or `android`" (style).
- **N3.** `dedupeKey` column has no consumer anywhere in the plan (style).
- **N4.** Global house-style "use `SET search_path TO 'public'`" now partially false — device RPCs deliberately include `'extensions'`; annotate the exception (style).
- **N5.** "Executing the last two function bodies" unclear antecedent (style).
- **N6.** "Before and after are identical" evidence shows only "after" values (style).
- **N7.** `fcm_enabled` fail-closed gate attributed to two different gates (style).
- **N8.** "FIXED (earlier)" for `POST /api/push/subscribe` vague — clarify whether it predates the plan (style).
- **N9.** `subscription` count "10" vs "3" unresolved (see M7) (style).
- **N10.** "The six migrations" vs five defined (see M1) (style).
- **N11.** Intro "two real defects" vs "three live defects" vs documented set (~17+ defects) — reconcile counts (style).
- **N12.** `npm run test:visual` not run; `public/sw.js` is user-facing — consider running or documenting waiver (implementation-readiness).
- **N13.** Entire change set uncommitted and interleaved with unrelated WIP (23 modified + 9 untracked) — no commit boundary/rollback anchor (implementation-readiness).
- **N14.** Altitude drop: full code listings inside the plan (zoom-out nit).
- **N15.** Reuse miss: `src/lib/retry.ts` already exists; new `backoffSeconds` in `delivery-states.ts` should reuse it (zoom-out nit).
- **N16.** Three copies of route allowlist: consider generating `sw.js` copy at build/pre-commit time (zoom-out nit).
- **N17.** "All 10 production subscriptions are `fcm.googleapis.com`" vs Evidence "Active push subscriptions | 3" — same-document numeric inconsistency (possibly time variance; not verified) (codebase-details).

---

## Reviewer Coverage & Traceability

| Stage / Lens | Reviewer | Status | Key contribution |
|---|---|---|---|
| 5 Zoom Out | egm-zoom-out | ✅ | M5, M6, M7, N14–N16 |
| 6 Comprehension | egm-comprehension | ✅ (respin) | M14–M17 |
| 5 Inventive Catalyst | egm-inventive-catalyst | ✅ (respin) | M18–M21 |
| 7 Critic | egm-design | ✅ (respin) | M22–M24 |
| 7 Structural | egm-structural | ✅ | M1–M4, M7, M9, M10, M12 |
| 7 Style | egm-style | ✅ | M1, M2, M8, M9, M11, M13, N1–N11 |
| 9 Implementation readiness | egm-implementation-readiness | ✅ | M1, M3, M4, N12–N13 |
| 9 Codebase details | egm-codebase-details | ✅ (respin) | M25–M26, N17 |

---

## Verdict

**Structurally sound, evidence-excellent, but internally inconsistent.** No Blocker; the architecture, additive design, and honest deferrals are strong. The work must be reconciled before it can be treated as the authoritative record: include migration 0006 in scope (M1), resolve Follow-Ups 5/6 vs 0006 (M2/M3), correct 0005's description (M4), and re-frame the "fixes" that are actually inert scaffolding (M5/M6). The codebase-details respin adds the most consequential finding: the plan's "no producers" premise is false — `apps/mobile/` exists and already calls the device-registration RPCs (M25), and shipped quiet-hours behavior exceeds the documented scope (M26).
