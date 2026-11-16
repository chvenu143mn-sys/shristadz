# Consolidated EGM Review — `docs/notifications/ADMIN_OPERATIONS.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension
**Standard applied:** zoom-out-standard.md
**Status:** REVIEW COMPLETE — 2 Majors (zoom-out), 6 Majors + 2 Nits (comprehension). No Blockers.

---

## Findings

### 🟡 Majors

**M1. No stated objective or motivation; undefined terms (zoom-out).**
A fresh reader cannot determine what this notification console is for or why it exists. "provider health" (which provider — web-push/FCM/stream?), "legacy backlog", "FCM registrations" vs web subscriptions all undefined. Sibling context exists in the same folder (README, ARCHITECTURE, DELIVERY_RELIABILITY); a single pointer would satisfy the §0 prerequisite.

**M2. Roadmap is a speculative, unprioritized wishlist (zoom-out).**
Retry/replay, test-notification tool, templates, campaigns with approval workflow, provider-health detail, analytics funnel — no justification/priority/owner. Several items already have dedicated design docs in the same folder (RETRY_AND_RECOVERY.md, CAMPAIGNS_DESIGN.md) without links — reads like YAGNI inventory. Drop to committed scope or link existing docs.

### 🟢 Nits

- **N1.** "Provider health" glosses a dual-path implementation: overview route maps nested `notification_configuration_health` RPC results to flat booleans, falling back to legacy `app_setting` `fcm_enabled` when RPC returns null — worth a sentence for operators (zoom-out).
- **N2.** No date/version stamp (only table rows dated 2026-11-01) (zoom-out).
- **N3.** "Audit-logged where they write" untestable today (all routes GET-only); becomes checkable only when writes exist (zoom-out).
- **N4.** Governance process hand-waved: "Approved, audited RPC path — planned" has no owner/process/pointer; roadmap has no rationale/timeline (comprehension).
- **N5.** Freshness opaque: no "last updated" marker; "existing pages" implies absent prior history (comprehension).

### 🟡 Majors (comprehension)

- **M3.** Undefined project-specific machinery: `service-role client`, `requireAdminWithRateLimit`, `gate`, `logAdminAction`, "rate-limit registry" — unnamed internals, no definition or link.
- **M4.** `token_hash` self-contradictory: "Raw FCM tokens are never returned; only truncated `token_hash`" — is it a cryptographic hash, a truncated copy, or both? Privacy properties differ materially; no derivation given.
- **M5.** Data model never named: no table/column/schema; "per-device ledger", "legacy backlog", "queue/ledger by state" distinctions undefined.
- **M6.** "Provider health" undefined: no provider named, no health signals/failure modes; overview API response shape/count semantics unspecified.
- **M7.** Route base unstated: `/notifications/overview`, `/push-health` are relative; host/app never stated.
- **M8.** FCM native devices vs web subscriptions relationship unexplained: why both exist, whether they share ledger/queue.

---

## Verdict

**Structurally correct and honest (read-only guard is a sound stance); needs a purpose statement, links to sibling docs, and a de-speculated roadmap.** The verified security claim (all routes use `requireAdminWithRateLimit` + service-role; devices return only `tokenHashShort`) is accurate. Comprehension adds that the doc is a high-level status stub, not a self-contained design reference — its mechanics are not reconstructible without project-internal knowledge of the admin app, RLS/service-role setup, and push tables (M3–M8).
