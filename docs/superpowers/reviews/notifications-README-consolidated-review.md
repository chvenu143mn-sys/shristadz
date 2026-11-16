# Consolidated EGM Review — `docs/notifications/README.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (6 of 8 lenses) — 1 Blocker (impl-readiness: status contradiction with milestone doc), 10 Majors total.

---

## Findings

### 🟡 Majors

**M1. Dormant native FCM track is speculative infrastructure with zero consumers (zoom-out).**
`device_registrations`, `notification_deliveries`, FCM provider adapter, five written-but-unapplied migrations, type-checked-but-undeployed Edge Function changes — no Firebase project, no client app, no registered device, no product driver stated. This is the standard's YAGNI profile, with real rot risk (the codebase already shipped one silent drift in this area — the inert "Platform updates" toggle). Defer the artifacts until the milestone opens, or state the staging rationale and a decay/expiry gate.

**M2. Mirrored modules are a standing defect-class generator (zoom-out).**
The Edge Function carries hand-copied mirrors of `routes.ts`, `delivery-states.ts`, `types.ts`; the drift test only detects divergence *after* it happens, and the preference/priority pair already drifted silently once. If the Supabase Edge runtime genuinely blocks `src/` imports, generate mirrors from the canonical source in a build step rather than maintaining parallel copies + a test.

### 🟢 Nits

- **N1.** Index completeness: "one authoritative" entry point indexes only 5 of 11 files in `docs/notifications/` (omits USER_PREFERENCES, RETRY_AND_RECOVERY, NOTIFICATION_TYPES, DELIVERY_RELIABILITY, ADMIN_OPERATIONS, CAMPAIGNS_DESIGN, AGGREGATION_DESIGN, NATIVE_ANDROID_PUSH_MILESTONE). Either index all sibling docs or drop the "one authoritative" claim.
- **N2.** No trigger/condition for activating the native track — dormant code has no exit condition and can linger as unmaintained surface indefinitely.
- **N3.** FCM unexpanded (six occurrences); "Edge Function" presumes Supabase familiarity without a link (comprehension).
- **N4.** Core design lives only in sibling docs — acceptable for an index, but not self-contained (comprehension).
- **N5.** "see ARCHITECTURE §7" unanchored; point-in-time facts ("146 tests", "140/140 rows") carry no date/verification marker; "one record per device" vs per-device ledger underspecified (design).
- **N6.** No date/status stamp on the README itself; migration count "five" unverifiable (no names/date range; repo has 16+ notification migrations) (structural).
- **N7.** No alternatives pointer at index level; evidence claims not reproducible (no commands) (structural).

### 🔴 Blocker

**B1. Status table contradicts NATIVE_ANDROID_PUSH_MILESTONE.md (implementation-readiness).**
README states native FCM is "Dormant — no Firebase project, no client app, no registered device" and "never delivered anything to a real device". The milestone doc (same folder, newer by a day) asserts a built Expo app (`apps/mobile/`, verified present), device registration, and FCM 200 deliveries with OS-level evidence. An implementer trusting the index gets the wrong work state.

### 🟡 Majors (comprehension, design, structural, implementation-readiness)

- **M8.** No Alternatives evaluation anywhere; no explicit Problem Statement/Goals & Non-Goals; no consolidated Risks & Mitigations (failure modes unanalyzed; caveats scattered) (design).
- **M9.** Index completeness: 5 of 11 files linked; the one document that resolves the status contradiction (NATIVE_ANDROID_PUSH_MILESTONE.md) is exactly the one omitted (structural, impl-readiness).
- **M10.** Not executable as a plan: no file-change list, no phased checkpoints, no test-case enumeration — all defers to sub-docs; mark index-only or extend the audit (impl-readiness).
- **M3.** "Registry" / "type map" never defined: neither what a registry is, where it lives, nor the concrete preference/priority tables being compared is stated; the "must match exactly" invariant is only recoverable by chasing sibling docs.
- **M4.** "Trigger" unspecified: the pipeline arrow `Notification` → trigger → `push_delivery_queue` never says whether trigger is a Postgres trigger, app code, or another mechanism.
- **M5.** "The sender" unidentified: the preference gate is "applied by the sender"; the `send-push` edge function is implied but not tied to the gate.
- **M6.** "Preference and priority tables" unnamed: the drift-pair protecting the "Platform updates" toggle is referenced but never named or located.

---

## Verdict

**Root-problem framing passes (extend Web Push, don't replace); index claim overreaches.** M1/M2 are structural recommendations (defer dormant surface or add a decay gate; generate mirrors). N1 is a concrete usability fix: index all sibling docs so the set is discoverable. Comprehension adds that the index is intentionally not self-contained — M3–M6 require sibling docs to reconstruct the invariants.
