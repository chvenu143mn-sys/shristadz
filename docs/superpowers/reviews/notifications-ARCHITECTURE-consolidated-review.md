# Consolidated EGM Review — `docs/notifications/ARCHITECTURE.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (6 of 8 lenses) — well-reasoned, unusually honest design; 1 Blocker (impl-readiness: stale slice), 15 Majors total.

---

## Findings

### 🔴 Blocker

**B1. Doc/repo divergence — stale slice (implementation-readiness).**
Doc dated 2026-10-31; repo has moved past it. Migration `202610310006_rls_restrictive_and_sweep_scheduling.sql` Part B already schedules both sweeps via pg_cron, yet §9 lists "Scheduling the expiry sweeps" as deferred work citing the Vercel Hobby gate (which does not apply to pg_cron — the migration itself says so). Also `202611081003_touch_notification_delivery_engagement.sql` (2026-11-08) is absent from the doc. Doc must be refreshed or marked superseded.

### 🟡 Majors

**M1. YAGNI: entire native FCM path built for a client that doesn't exist (zoom-out).**
Registration table + RPCs, FCM HTTP v1 adapter, token minting/caching, APNs header logic, defects G/H/K/L — while the doc itself states there is no Expo/RN project, no Firebase project, no service account, no device, and "none of this has ever delivered a notification to a real device." Mitigation is real (inert, fails-closed, additive), but the volume of machinery is speculative. Keep the surface minimal until a client exists.

**M2. Altitude drop: §7 is a defect postmortem, not architecture (zoom-out).**
~half the document (§7) descends into SQL predicates, constraint strings, function signatures, assertion counts, mutation-test outcomes. Belongs in a companion defects log/appendix.

**M3. Two parallel delivery-tracking structures; the duplicate sweeps already drifted (zoom-out).**
`push_delivery_queue` (per user) + `notification_deliveries` (per device), each with own expiry sweep. Defect J proves the cost (sweeps "did not actually mirror each other"; `expire_stale_push_queue` unreachable dead code; stuck `pending` retried indefinitely with no age predicate). State an explicit convergence path — the ledger becoming the single source, the queue retired — or the duplication persists as permanent drift risk.

**M4. The preference gate and "registry" are never concretely located (comprehension).**
§4 relies on a "registry" (type→preference→eligibility) but never names whether it's a DB table or module, where per-user preferences live, or how the sender consults them. Line 106 "against the same table this registry declares" is grammatically ambiguous.

**M5. Live behavior blurred with unapplied migration drafts (comprehension).**
Header says migrations "written, not applied"; §5/§7 describe behavior as if live ("the function now filters", "Revocation never worked", "device registration could never have worked"). Reader cannot tell which findings are observed production vs predicted vs dry-run.

**M6. External artifacts referenced but not linked (comprehension).**
"See 'Rejected' in the plan" (no plan included/linked); "the test plan" + "fixture-only drift gate" (not included).

**M7. Ledger runtime loop not fully reconstructable (comprehension).**
Who advances `RETRY_PENDING → PENDING`? Who performs ledger-side retries with the backoff? Who creates `notification_deliveries` rows, from which device enumeration, at which point? §5 describes machinery §9 says no worker uses.

**M8. Full type registry and eligibility semantics never enumerated (comprehension).**
Only two lowercase aliases + four drift rows given; no complete canonical type set; `pushEligible` "coarse kill switch" undefined.

### 🟢 Nits

- **N1.** Timing-safe pattern duplicated ~11 places with no drift gate over copies; `bunny-cleanup/index.ts` still has inline copy (zoom-out).
- **N2.** Forward-looking columns (`dedupeKey`/`collapseKey`, lease columns) ship unused — mild YAGNI; keep out of "guarantee" wording (zoom-out).
- **N3.** Six bespoke `dry-run-*.mjs` scripts — a shared harness would reduce duplication (zoom-out).
- **N4.** "Three lists" of route allowlists never enumerated (comprehension).
- **N5.** Lease duration, retention semantics, FCM_* values, shown/clicked emission points unspecified (comprehension).
- **N6.** Platform terms (Edge Function, service-role key, RLS, pg_cron, Deno) undefined (comprehension).
- **N7.** No migration inventory/application steps: no migration files, order, or dependencies (0003 references 0002; 0006 depends on 0003/0005 functions), nor the hand-apply procedure (impl-readiness).
- **N8.** FCM enablement under-specified: `FCM_SERVICE_ACCOUNT_JSON` "or the three discrete `FCM_*` values" unnamed (actual: `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`), no instruction on where to set them (impl-readiness).
- **N9.** TTL defaults unspecified: sweeps hardcode 72h; per-type default TTLs undocumented (impl-readiness).
- **N10.** Low prescriptiveness: retrospective defect log more than an implementation plan; remaining work (apply migrations, enable FCM, verify) not stated as unambiguous executable steps; no consolidated post-application verification checklist (impl-readiness).

### 🟡 Majors (design, structural, style)

- **M9.** Applied-vs-written ambiguity: header says migrations written/not applied, yet §5/§7 prose reads as production truth; tag each fix "in migrations / applied / live" (design).
- **M10.** State machine largely unreachable: `PROCESSING`/`RETRY_PENDING`/claim/lease branches only reachable through RPCs no caller invokes; today only `PENDING → ACCEPTED/FAILED/SUPPRESSED/EXPIRED` is reachable — label diagram aspirational (design).
- **M11.** Missing Goals/Non-Goals/success metrics — no acceptance criteria or verification metric beyond anecdotal row counts (design, structural).
- **M12.** No prospective risk register — §7 is retrospective; forward-looking unknowns (FCM never exercised, absent client, migration timing, live concurrency race, permissive-policy debt) unassessed (design).
- **M13.** Security claim under-supported: "no non-service caller can reach the function" rests implicitly on RLS — which Defect F showed to be inert; enforcement mechanism (REVOKE/GRANT, SECURITY DEFINER) never stated (design).
- **M14.** Alternatives thin: only Expo Push Service and per-platform silos rejected; no trade-off vs managed providers, reusing `push_subscriptions` for native tokens, or avoiding FCM wholly (design).
- **M15.** §5 vs §7 Defect E/C verbatim duplication of the double-processing narrative (style).
- **M16.** Event taxonomy inconsistency: pipeline diagram lists `sent/shown/opened/clicked`; "Delivery guarantees" defines only three events and never defines "Opened" (style).
- **M17.** §9 vs §7 Defect J contradiction: §9 defers wiring `expire_stale_push_queue`; Defect J proves it's unreachable dead code, so scheduling would be pointless (style).
- **M18.** §7 Defect M dangling reference ("Same class as defects 4 and 12" — no such numbers exist; §7 uses A–N) (style).
- **M19.** EXPIRED transition described as invariant but inert; Defect C live risk without interim mitigation (no queue-side `dedupe_key` enforcement) (structural).
- **M20.** §2 diagram overstates write guarantees (ledger writes are best-effort try/caught; diagram shows symmetric feeds) (structural).
- **M21.** Route-boundary table incomplete: no trailing-slash/query/fragment cases (structural).

---

## Verdict

**Strong, honest, well-reasoned architecture** — the per-device ledger is a genuine root-cause fix and the FCM fail-closed contract is exemplary. The main deviations: stale slice vs repo (B1), speculative native infrastructure scale (M1), §7 altitude drop (M2), unresolved dual-track structure (M3), the registry/preference subsystem gap (M4), and the missing goals/risks/alternatives sections (M11–M14). B1 must be fixed before the doc is used as the source of truth.
