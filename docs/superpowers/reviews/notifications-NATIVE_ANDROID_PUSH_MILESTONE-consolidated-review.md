# Consolidated EGM Review — `docs/notifications/NATIVE_ANDROID_PUSH_MILESTONE.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (7 of 8 lenses) — 2 Blockers (comprehension) + 2 Blockers (impl-readiness), 16 Majors total.

---

## Findings

### 🟡 Majors

**M1. "What shipped / Nothing committed" — the entire deliverable is untracked working-tree files (zoom-out).**
`apps/mobile/` (~55 files) plus admin console pages exist only as untracked files. From a codebase perspective the milestone is unshipped: no commit to reproduce the build, no CI/gates covering `apps/mobile`, full loss risk from a single drive/OneDrive incident. The doc discloses this honestly, but for a report claiming "shipped/proved on a real device," an uncommitted deliverable is an architectural dead-end, not a caveat.

**M2. Third copy of shared logic without a drift gate (zoom-out).**
`apps/mobile/src/lib/api.ts` + `src/features/notifications/types.ts` reimplement a token-cache/response-cache/in-flight-dedup fetch wrapper and mirror backend notification types. Cross-app imports are blocked (admin lib-fork precedent), so duplication is unavoidable — but `apps/mobile` is not covered by `verify:lib-fork` (admin-only). Nothing enforces mobile↔root parity; the next backend contract change silently desyncs the mobile app.

### 🟢 Nits

- **N1.** Context insufficiency: "Part 24 respected" unreferenced; "unified notification engine" assumed (no link to design doc/schema) (zoom-out).
- **N2.** Verification asymmetry: device-side evidence strong (physical Redmi, `StatusBarNotification` on force-stop), but server-side proof the *unified sender* dispatched to FCM (vs a bespoke one-off send) is only `health: healthy=true` — no sender-code or ledger-row link (zoom-out).
- **N3.** Environment section (SDK/build-tools/NDK/CMake/JDK/Gradle versions) is machine-local state in a product milestone — belongs in setup doc (zoom-out).
- **N4.** Project-specific infra unreferenced: lib-fork gate, rate-limit registry, sidebar wiring neither defined nor linked; deep-link security tests assume unstated URI scheme/routing contract (comprehension).
- **N5.** `notification_configuration_health` shape: single boolean-ish `nativeFcm.healthy` without schema or update trigger; "sender path is source of truth" stated without defining the path (comprehension).

### 🔴 Blockers (comprehension)

- **B1.** "Unified notification engine" undefined: the core subject is never described — what the engine is, where it lives, how it routes to PWA vs Android, or what "one authoritative source" means. The doc's own mechanics (ledger, provider status, RPCs) cannot be reconstructed without it.
- **B2.** No registration/send protocol: device-registration RPCs named generically; no RPC names, table columns, payload shapes, or server endpoint that sends FCM. A naive reader cannot rebuild the flow between Supabase sign-in, `device_registrations`, and provider 200.

### 🟡 Majors (comprehension)

- **M4.** "Ledger" unexplained: "ledger: FCM → ACCEPTED → provider_status 200" references an unknown store/state machine; states not defined.
- **M5.** Server FCM configuration absent: credentials (service account), env vars, Firebase project not named; `google-services.json` origin/placement assumed.
- **M6.** Background presentation mechanics vague: index.js "headless local presentation" and "expo-notifications' fallback channel" imply data-only FCM + local notification construction, but payload, channel semantics, OS behavior not explained.
- **M7.** "Part 24" undefined: the "Nothing committed (Part 24 respected)" gate is opaque; no link/definition of what Part 24 is or why it blocks commits.

### 🔴 Blockers (implementation-readiness)

- **B3.** Retrospective milestone report, not an implementation plan: no actionable steps, file-change list, phasing, or test assertions — fails the zero-decision rule as an execution artifact.
- **B4.** All work is untracked/uncommitted ("Nothing committed") with no commit/diff references — a fresh engineer cannot build or verify from the repo; state is unreproducible.

### 🟡 Majors (design, structural, style, implementation-readiness, codebase-details)

- **M8.** Alternatives Rule violated: one path (Expo SDK 56 + FCM + unified engine) with zero alternatives considered — no rationale for Expo over bare RN, FCM over OneSignal, shared engine vs platform-specific sender (design).
- **M9.** Server-side architecture undocumented: evidence depends on backend state (health RPC, ledger rows, sender path), yet build section covers only `apps/mobile/` + admin console; no migrations/Edge-Function adapter activation/deployment steps/token flow; sibling docs never linked (design, impl-readiness).
- **M10.** Risks & mitigations incomplete: no FCM token expiry/refresh, stale-token rejection, logout/multi-device deregistration, queue backpressure, stored-token security, Android 13+ permission UX, consent parity (design).
- **M11.** README contradiction: `docs/notifications/README.md` (2026-10-31) says native FCM dormant/migrations not applied; milestone (2026-11-01) claims the opposite — conflicting statuses in the same folder (design).
- **M12.** FCM credential/env contract undocumented: no env-var names, `google-services.json` management/gitignore policy, or sender authentication statement (impl-readiness).
- **M13.** Deferred items lack owner/definition/acceptance: `last_provider_ok_at` null (no reconciliation mechanism), headless channel ID — no tasks/timeline/verification (impl-readiness).
- **M14.** Verification covers a single device with permission granted; minSdk 24 means Android <13 behavior unverified; only debug APK (no release signing/EAS/CI); production distribution path unproven (impl-readiness).
- **M15.** No CI/build wiring for `apps/mobile`: no workflow, typecheck/lint/test commands, or Vercel/Expo integration; repo-level gates interplay unaddressed (impl-readiness).
- **M16.** "Proved the full path on a real device" outruns evidence: device-level delivery verified; tap-through not verified — calibrate (style).
- **M17.** Device row `active` vs `last_provider_ok_at` null: status and delivery health conflated, no definition of when a registration counts as active (style).
- **M18.** FCM live-ness contradiction (codebase-details): verification table asserts real-device FCM pushes (steps 6–8), but `providers/fcm.ts` header states "implemented but DORMANT… no Firebase project exists and no service account is configured, so this module is a no-op in production today"; `fcm-adapter.test.ts` says no real project/device exists. At least one side is stale/false. Also `notification_configuration_health` only proves `fcm_enabled=true` + non-empty `fcm_project_id` — the private key lives in Edge Function secrets, invisible to SQL, so "healthy=true" cannot prove dispatch capability.
- **M19.** Test-count mismatch (codebase-details): doc says "Tests: 11 passing (types + deep-link security cases)"; current files contain 10 `it` (types) + 5 (deepLink) = 15 in those two files alone — stale/understated.

---

## Verdict

**Strong, honest device-side milestone with a serious delivery gap.** The root problem (delivery when app is killed) is directly addressed; iOS deferral with named setup path is honest; client registration derives user server-side via `auth.uid()` (good security posture). The zoom-out Majors — uncommitted output (B4) and unguarded third copy — are the things to fix before calling this shipped. Comprehension adds two Blockers (undefined engine B1, no registration/send protocol B2). Implementation-readiness adds B3/B4 plus the missing server-side contract, FCM env contract, and test/CI wiring (M9/M12/M14/M15). Codebase-details adds the sharpest finding: the doc claims verified FCM delivery while the repo's own FCM adapter declares itself dormant (M18). `last_provider_ok_at` follow-up is a properly scoped residual (M13).
