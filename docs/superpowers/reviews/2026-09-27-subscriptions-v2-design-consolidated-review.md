# Consolidated EGM Review — `2026-09-27-subscriptions-v2-design.md`

**Review mode:** Consolidated (uninterrupted, 5-stage rubric)
**Date:** 2026-11-14
**Reviewers (fresh context, read-only):** egm-zoom-out, egm-inventive-catalyst, egm-comprehension, egm-design, egm-structural, egm-style, egm-implementation-readiness, egm-codebase-details
**Standard applied:** feature-spec-standard.md, implementation-readiness-standard.md
**Semantic split:** no `## Detailed Implementation Plan` boundary → full-doc review
**Status:** REVIEW COMPLETE (8 of 8 lenses) — not implementation-ready as written (2 Blockers from implementation-readiness; 1 Blocker from structural/style on the mandatory Alternatives rule; 1 Blocker from codebase-details on the zero-decision rule).

---

## Consolidated Findings (deduplicated, priority-ordered)

### 🔴 Blockers

**B1. Missing mandatory "Alternatives Considered" section (structural, style, design, zoom-out all flag).**
The standard fails any spec proposing a single path without documented rejects. Every major decision here is asserted as "approved in conversation / locked": in-app Razorpay modal vs. hosted redirect, Razorpay vs. other PSPs, GOLD as a new static tier vs. variable pricing, yearly 10× vs. 12× with discount, per-customer offer caps vs. global, legacy plan-id aliasing vs. migrating live subs, Elite invite-only vs. removing its price. No section evaluates alternatives with concrete rejection rationales.

**B2. No concrete migration artifact for the GOLD schema change (implementation-readiness).**
§9B references dropping/re-adding `User_plan_check` / `User_pendingPlanId_check` via "SQL editor/MCP" but provides no filename, no SQL sketch, no allowed-value sets (incl. `pendingPlanId`), and no exact application step. Also missing: `src/types/database.types.ts` + `apps/admin` byte-identical copy updates for the plan union (GOLD). DDL details must be pre-determined — not delegated.

**B3. GOLD entitlements are delegated to the implementer (implementation-readiness, 2 runs).**
§5: "feature set parity with PRO unless the existing map says otherwise — read exact fields at build" violates the zero-decision rule. Enumerate exact GOLD fields (videoLimit, storage, features) now, and state where `videoLimit` 60 is enforced (code map vs DB/RPC — a DB-side quota limit would need an unmentioned migration).

**B4. CSP blocks the checkout modal — no CSP change mentioned anywhere (implementation-readiness respin).**
Loading `https://checkout.razorpay.com/v1/checkout.js` is not accounted for in the app's CSP (`src/middleware.ts` `buildCsp` allowlists script-src); without a script-src entry the modal will be blocked in production.

---

### 🟡 Majors

**M1. Verify-route response contract undefined; UPI "authenticated" branch not implementable as written (design, style, comprehension).**
Client step 3 branches on `authenticated` (UPI mandate pending) but the spec never defines the `/api/billing/verify` response body (status field, success/error shape, HTTP codes). The HMAC is over `${payment_id}|${subscription_id}` — a mandate-pending flow may have no payment id, making verification fail 401. The plan also applies `ACTIVE` for both `authenticated` and `active`, while the toast says "activates once the UPI mandate is approved" — activating a paid tier before the first charge is captured risks revenue loss if the later charge fails. Fix: define the response schema, specify the pending-mandate branch (defer activation to webhook or grant tentatively with explicit policy), and state the entitlement-grant policy per status.

**M2. Offer redemption limit contradiction: §3 vs. Risk E (comprehension, style, design, inventive).**
§3 states offers are `redemption_type: single` (per-customer 1) with **no `max_offer_usage`** (unlimited global). Risk E says "the current offer has global `COUNT 1`". These cannot both be true. Resolve against the verified dashboard config and pin the enforcement mechanism (if global cap is 1, the promo is consumed by one customer; if per-customer single, Risk E is stale).

**M3. Live-mode (production) plan/offer creation is missing from the rollout (design, structural).**
§3 creates plans/offers only in test mode (test IDs into `.env.local`); §8 adds env vars to Production but never creates live plans/offers or records their IDs. Executing as written ships test IDs to production. Also, offers cannot be created via REST (POST /v1/offers → 405) — they must be created manually in the live dashboard and verified on a live first charge.

**M4. "Existing subscribers are unaffected" is only true under Risk A's conditional guard (comprehension).**
§2 says existing PRO subscribers are unaffected (display rename only); §4 removes `RAZORPAY_PLAN_PRO_MONTHLY/ANNUAL` from the catalog. Renewals on old plan IDs would be rejected → never activate. Risk A's mitigation (keep legacy aliases mapping to PRO) is conditional on a Vercel audit finding live subs. State plainly: existing subscribers are unaffected iff no live subscriptions exist on old plan IDs (or aliases are installed).

**M5. `authenticated`-activation is a payment-before-capture window; refund/chargeback events have no plan-state effect (inventive).**
Activation is reachable from two async paths (browser handler → verify; server webhook); both funnel through `apply_plan_event` but the design accepts `authenticated` (UPI mandate pending) as activating. Between that instant and a later failure webhook the user holds a paid tier free. `refund.created/processed` events are subscribed but have no defined plan-state transition (refunded subscriptions keep ACTIVE). Fix: provisional state (`PENDING_PAYMENT`) until charged, and define refund events as a revocation trigger.

**M6. No offer on yearly billing is never enforced in the data flow (design, structural).**
`getPlanOfferId` maps PRO → SILVER_INTRO, GOLD → GOLD_INTRO with no cycle condition; annual catalog rows carry no intro amount. Nothing prevents attaching the UPI-only intro offer to annual subscriptions (amounts above offer minimums). Fix: gate offer attachment to monthly only + E2E check for yearly discount absence.

**M7. Live webhook is a manual post-deploy dependency with no gate (inventive).**
No check exists that the live webhook exists (with the expected URL and 8 events) before production checkout is enabled. Add a deployment-time/cron probe that aborts or alerts if missing.

**M8. Plan-change transition matrix under-specified; ELITE elevation may be a privilege hole (design).**
"accepts GOLD alongside PRO/ELITE; read the route's transition rules at build" leaves upgrades/downgrades, monthly/annual interplay, and pending state unspecified. The route already accepts ELITE — must verify non-admins cannot transition to invite-only ELITE via plan-change.

**M9. Missing Alternatives/Risks for the modal CSP and fallback link staleness (design, inventive).**
The strict CSP will block `checkout.razorpay.com` (script-src/connect-src) unless allowlisted — the modal could silently fall back to hosted page everywhere. Also the fallback `checkoutUrl` may be an obsolete link artifact (legacy `RAZORPAY_LINK_*` vars) that can sell the old catalog/wrong price. Fix: enumerate required CSP directives + verify modal opens under strict CSP; regenerate fallback links with the new catalog or use the hosted page derived from the new checkout subscription.

**M10. Banned brand color `#FF6A00` specified for modal theme (design, style, zoom-out).**
The locked design system bans legacy orange (fails 2.87:1 contrast; rule accent is vermillion `#E8491D`). Also collides with `verify:tokens` if rendered as raw hex. Use a locked token or explicitly waive.

**M11. Duplicated plan-ranking state prescribed (zoom-out).**
§5 prescribes updating `PLAN_RANK` in BillingClient *and* `PLAN_ORDER` in `settings/billing/page.tsx`; the single source already exists (`src/lib/entitlements/types.ts` exports both `PLAN_ORDER` and `PlanRank`). Prescribe editing that one canonical module.

**M12. Design fused with a dated ops/changelog log; line-level references already wrong (zoom-out).**
Sections 3/8 read as an execution record; line references like `BillingClient.tsx ~201, ~422-434` are stale. Notably, §6 presents the verify route as "new" — but `src/app/api/billing/verify/route.ts` exists with materially different behavior (re-checks creator-approval gate BUG-002, applies only when webhook hasn't bound, cancels prior plan at cycle end, logs security events). Split immutable product decisions from the changelog; replace line numbers with component/file identifiers.

---

### 🟢 Nits

- **N1.** `resolveRazorpayPlan` / `configForPlan` / `findUserByPlanRef` referenced but never defined (comprehension, design, structural).
- **N2.** Pending-subscription mechanism is assumed knowledge — where `pendingSubscriptionId`/`pendingPlanId` live, who writes them, when cleared (comprehension).
- **N3.** `pendingPlanId` vs. `pendingSubscriptionId` naming mismatch between checkout response and verify guard (style).
- **N4.** Elite `videoLimit` 1000→100: audit is report-only; consequences for existing ELITE rows unspecified (comprehension).
- **N5.** Modal description hardcodes "₹<price>/month" — wrong for annual (style, design).
- **N6.** `annualWasPricePaise` (478800/958800) unexplained; derive from 12× monthly (comprehension).
- **N7.** `LAUNCH_PRICE_PAISE` repurposing ambiguous (rename vs. keep vs. delete) (comprehension).
- **N8.** Stored `pricing_config` AppSetting row handling ambiguous — "check at build" has no deterministic action (comprehension, implementation-readiness).
- **N9.** No idempotency/dedupe story for duplicate checkout POSTs or double verify runs (structural).
- **N10.** Goals/Non-Goals not labeled as a section (structural).
- **N11.** Offer expiry (27-09-2027) is a future time bomb in the env catalog — no scheduled check (inventive).
- **N12.** Inconsistent date formats; untraceable "approved in conversation" approvals; mailto recipient unspecified (style).
- **N13.** "Uploads/mo" vs. `videoLimit` terminology conflation (style).
- **N14.** No success metrics/KPIs beyond payback (design).
- **N15.** Yearly "2 months free" margin analysis lacks tenure/churn assumption (inventive).
- **N16.** Migration under-specified beyond CHECK constraints: no migration filename/order, no check of functions/triggers that switch on plan values (`apply_plan_event`, views, RLS), no validation that `planStatus`/pending constraints need updates, no backfill/data-audit steps beyond ELITE rows (impl-readiness respin).
- **N17.** Adding `GOLD` to `PlanId` requires updating BOTH byte-identical `src/types/database.types.ts` copies (root + `apps/admin`); the doc never mentions it — risks lib-fork-drift gate failure (impl-readiness respin).
- **N18.** Legacy-alias path (Risk A) has no mechanism defined: where old plan_id→PRO mapping lives, whether webhook `configForPlan` accepts it, and rollout steps are unspecified (impl-readiness respin).
- **N19.** Verify-route status handling beyond `authenticated`/`active` (`created`, `pending`, `halted`) unspecified; route-level security tests (bad signature, mismatched user, unknown plan, missing secret) absent from §10 (impl-readiness respin).
- **N20.** Live webhook creation depends on account-owner secret (external human dependency) — correctly flagged post-deploy, but gates any live rollout and cannot be completed by the implementer alone (impl-readiness respin).
- **N21.** Risk E verification step should specify acceptance criteria for the global-count check (impl-readiness respin).

---

## Reviewer Coverage & Traceability

| Stage / Lens | Reviewer | Status | Key contribution |
|---|---|---|---|
| 5 Zoom Out | egm-zoom-out | ✅ | M11, M12, M10, N9 |
| 5 Inventive Catalyst | egm-inventive-catalyst | ✅ | M5, M7, M9, N11, N15 |
| 6 Comprehension | egm-comprehension | ✅ | M2, M4, N1–N4, N6–N8 |
| 7 Critic | egm-design | ✅ | B1, M1, M3, M6, M8, M9, M10, N5, N14 |
| 7 Structural | egm-structural | ✅ | B1, M3, M6, N9, N10 |
| 7 Style | egm-style | ✅ | B1, M1, M2, M10, N5, N12, N13 |
| 9 Implementation readiness | egm-implementation-readiness | ✅ (2 runs) | B2, B3, B4, M8 (transitions), N16–N21 |
| 9 Codebase details | egm-codebase-details | ✅ | M12 (code-truth verification), Elite-card evolution, admin plan-filter absence |

---

## Verdict

**Not implementation-ready as written.** Mandatory-standard failures (Alternatives section — B1; concrete migration DDL — B2), zero-decision violations (GOLD entitlements — B3), and a CSP blocker for the headline modal (B4), plus a cluster of Majors on the payment path (verify contract, offer-limit contradiction, live plan/offer creation, yearly-offer gating, refund-state holes). The product decisions are sound and the reuse is good (`apply_plan_event`, webhook path, rate-limit helpers); the fixes are structural and precision work, not redesigns. The single most important class: **make the provider or the event log the single source of truth** instead of hand-maintained env/DB/dashboard copies.

*Note: this spec predates later invariants (Elite grant flow, 9-arg `apply_plan_event`, ensure 404s). The codebase-details lens confirms the implementation has since moved past the doc in places (verify-route hardening, Elite invite flow replacing mailto, no admin plan-filter array) — see M12.*
