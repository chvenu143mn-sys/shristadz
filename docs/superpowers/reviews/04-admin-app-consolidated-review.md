# Consolidated EGM Review — `docs/uiux-spec/04-admin-app.md`

**Review mode:** Consolidated
**Date:** 2026-11-14
**Reviewers:** egm-zoom-out, egm-comprehension, egm-design, egm-style, egm-structural, egm-inventive-catalyst, egm-implementation-readiness, egm-codebase-details
**Standard applied:** zoom-out-standard.md + feature-spec-standard.md + implementation-readiness-standard.md
**Status:** REVIEW COMPLETE (8 of 8 lenses) — 2 Blockers, 20 Majors total.

---

## Findings

### 🔴 Blocker

**B1. The document's completeness claims are false; entire subsystems missing (zoom-out).**
Doc claims 48 screens (3 + 45), 34 sidebar items, 60 REST route files. Repo actually has **80 route files** under `/api` and **54 `page.tsx`** under `(panel)` (53 screens + root redirect, ≈56 screens). Missing entirely: `(panel)/ops/*` console family (subscriptions, privacy, incidents, payments, admins, feed, monitor), plus campaigns, content, legal/enforcement, security/rate-limits, notifications/{queue,overview,devices}. Documented `/cms`, `/api-keys`, `/support` don't exist as pages. Several dozen API routes absent from the map.

### 🟡 Majors

**M1. Deal Slots section contradicts itself (body vs drift note) (zoom-out).**
Body says launcher fetches `GET /api/deal-categories/[id]/slots` — "route does not exist, Sheet never opens"; drift note 2 says fixed 2026-11-01 to read `/api/deal-categories/[id]`. Repo now has `/slots/[slotId]/release`. Doc disagrees with itself on the same control.

**M2. Altitude drop: pervasive low-level implementation weeds (zoom-out).**
Cookie formats, hash schemes (`exp`, `uaHash_SHA256`, `HMAC-SHA256`), `kvGetDel` atomicity, rate-limit constants, CSS utility strings, file:line refs — implementation disassembly, not UI spec.

**M3. YAGNI / dead-surface conservation: half-built speculative features enshrined (zoom-out).**
Deal Slots Release (no handler), Maintenance schedule-windows sheet (decorative), Backup "Back up now" (disabled), Legal create-sheet toggles (decorative), `/api-keys` + `/support` empty pages, historical-only consoles (waitlist/intent). Document records as accepted; should recommend disposition (wire/remove/label unsupported).

**M4. Reinvention vs reuse: shared-kit exceptions + ~6 parallel state machines (zoom-out).**
Native HTML tables instead of `DataTable`; hand-rolled modal instead of shared `Sheet`; parallel transition engines per domain (deals, pilots, legal, reports, promotions, applications) with own endpoints/maps.

**M5. Count arithmetic unreliable even internally (zoom-out).**
Doc's own section headings enumerate 44 panel screens (47 total), not 45/48; click-tree lists 41 sidebar items, not 34.

### 🟢 Nits

- **N1.** No metadata: version/date/author/status/audience absent (zoom-out).
- **N2.** Bespoke auth layering (gate ticket + bearer + HMAC MFA cookies on Supabase) asserted, not defended — needs root-cause rationale (zoom-out).
- **N3.** `kvSet`/`kvGetDel` reference an unnamed key-value store; the token-mint/atomic-claim mechanism cannot be reconstructed without knowing the backend (comprehension).
- **N4.** Idle-timeout refresh mechanism unspecified; staff role model (Super Admin chip vs role, TOTP enrollment) undefined; per-IP rate-limit enforcement location not given (comprehension).
- **N5.** Elite-grant semantics (instant apply on FREE, OFFERED on PRO/GOLD) asserted without defining OFFERED or where acceptance happens — relies on outer AGENTS.md (comprehension).
- **N6.** `requireAdminOrResponse` is the sole named enforcement point but never described; "Legs C2D7" garbled; 9 low-detail screens not fully reconstructable (comprehension).
- **N7.** Documented drift as permanent state: decorative legal toggles, dead Release button, decorative maintenance windows, disabled "Back up now" — implement or delete, don't canonize (inventive).
- **N8.** Toolkit inconsistency (native tables vs DataTable; hand-rolled modal vs Sheet); REST verb drift (POST for persists, GET-only `[id]` report routes); dead consoles (waitlist/intent) still hold nav/API surface (inventive).

### 🟡 Majors (structural, inventive)

- **M12.** Scope-wide staleness: claims 48 screens/60 routes/"code-verified"; repo has 53 panel pages + 80 API routes; five documented screens don't exist (`/cms`, `/feature-flags`, `/api-keys`, `/backup`, `/support`); ~15 consoles undocumented (structural).
- **M13.** Deal Slots self-contradictory and stale: screens table says Sheet never opens; code fetches `/api/deal-categories/[id]` and opens it; Release has a handler and route (structural).
- **M14.** Four-cookie auth stack creates multiple independently-expiring trust anchors; collapse to a single signed admin-session cookie with gate+MFA+idle claims (inventive).
- **M15.** Gate obscurity: 404 for un-gated routes trades away debuggability; keep 404 for crawlers but 302 known-browser staff to `/gate/unlock` (inventive).
- **M16.** Service-role concentration: extract an interceptor enforcing least-privilege per-route access (inventive).
- **M17.** Mobile verdict contradiction: "unusable for production-tailored flows" yet keeps 10-column horizontal-scroll tables; transform DataTables to card lists below `lg` or drop the mobile claim (inventive).
- **M18.** No test plan; no phasing/checkpoints; admin tables referenced but never defined (no columns/types/migrations); 9 screen details explicitly deferred; chart library/data shape unstipulated (impl-readiness).
- **M19.** Screen inventory & counts false: claims 48 screens/60 routes; actual 53 panel pages + 80 API routes; documented `/cms`, `/feature-flags`, `/api-keys`, `/backup`, `/support` don't exist; ~15 consoles undocumented (codebase-details).
- **M20.** Sidebar tree false: doc's 7 groups/34 items vs actual 6 groups/48 items with different labels (codebase-details).
- **M21.** API map false: `/api/cms`, `/api/cms/[id]`, `/api/feature-flags` don't exist; unmapped routes in code (campaigns, content, ops/*, admin-rate-limits, notifications/{overview,devices,queue}, settings/brand-features, deal-slot release) (codebase-details).
- **M22.** Deal Slots internal contradiction; Release control actually wired (route exists) — both table and drift note stale (codebase-details).
- **M23.** Legal create-sheet toggles NOT decorative (bound state, sent in POST); maintenance windows persisted via `/api/maintenance` — drift notes 3 false (codebase-details).
- **M24.** `requireAdmin()` redirects to `/login?next=/dashboard&error=unauthorized`; `useAdminList`/`useAdminAction` don't exist anywhere; gate token single-use only if `kvConfigured()`; login OTP fallback triggers on Turnstile verify failure (codebase-details).

### 🟡 Majors (comprehension)

- **M6.** Deal Slots allocations contract self-contradicts: screen table (line 127) + click-tree (line 520) say `GET /api/deal-categories/[id]/slots` doesn't exist / Sheet dead; drift note 2 (line 652) says fixed 2026-11-01 to read `GET /api/deal-categories/[id]`. One side is stale.
- **M7.** Legal "New version" creation endpoint ambiguous: "POST-style action against `/api/legal/[id]/versions`" whose route "exposes GET list", with version actions on `/api/legal/versions/[id]` — which call creates a version is never stated.

### 🔴 Blocker (design)

- **B2.** Alternatives Rule failed: one path (standalone Next 16 app; service-role client; static `ADMIN_ACCESS_KEY` gate; hand-rolled TOTP) with zero alternatives considered — no discussion of a route group in the main app, RLS/user-session vs service-role, SSO/OIDC vs shared bearer key, or managed MFA provider.

### 🟡 Majors (design, style)

- **M8.** No Problem Statement/Goals & Non-Goals; no Risks & Limits register — systemic risks unstated: single shared static gate key (no per-admin credential/rotation/revocation), cookie-lifetime skew (24h gate vs 30d MFA vs 8h idle — idle clears `sb-*`/MFA but not the gate ticket), total service-role exposure (no RLS safety net) (design).
- **M9.** Count incoherence: header "Screens (48)" + "48 = 3 access + 45 panel" vs enumeration 3 access + 44 panel = 47; "Sidebar items: 34" vs click-tree's 41; "60 REST route files" vs 59 `/api` rows; "those nine screens" vs 12 enumerated (style).
- **M10.** `/gate` listed GET-only but the described flow requires POST (style).
- **M11.** "New version" creating verb never specified (route map lists only GET for versions); no `ADMIN_ACCESS_KEY` provisioning/rotation story; "usable" mobile verdict should be a codified Non-Goal; the 9/48 low-detail screens belong in Risks (design).

---

## Verdict

**A reference document that asserts a completeness it doesn't have.** Reconcile body ↔ drift notes ↔ current tree before use as a build source. The drift-notes section and shared-kit paragraph are genuinely good; the headline counts and subsystem inventory must be refreshed.
