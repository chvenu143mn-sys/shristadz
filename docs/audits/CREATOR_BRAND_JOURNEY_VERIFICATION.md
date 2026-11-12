# GETNAYI — CREATOR & BRAND JOURNEY VERIFICATION AUDIT

- **Date**: 2026-11-05
- **Mode**: READ-ONLY. No source files, migrations, env, DB records or app config touched. No commits/pushes/branches.
- **Evidentiary standard**: every claim cites file path + function + line. "Exists" never equals "works".

---

## 1. Previous report statement verification

| # | Statement | Verdict | Evidence |
|---|---|---|---|
| 1.1 | Central flow resolver in `src/lib/flow/state.ts` | **VERIFIED** | `resolveDestination()` (state.ts:225), `authenticatedHome()` (:305), `CREATOR_BILLING_PATH` (:297). Enforced by `enforceFlow()` (flow/server.ts:433) on `/settings/billing`, `/creator/setup`, `/creator/workspace`. |
| 1.2 | Onboarding removed; username collected at signup | **VERIFIED** | `/onboarding` hard-redirects to `/feed` (onboarding/page.tsx:8). `signUpWithPassword` requires `username` (actions.ts:311-316), passes it as `p_username` to `complete_my_onboarding` (actions.ts:383). |
| 1.3 | Creator journey: application → approval → subscription → setup → workspace | **VERIFIED (as implemented), with one correction — see §2** | Flow status ladder (flow/server.ts:403-405): `CREATOR_SUBSCRIPTION_REQUIRED` → `CREATOR_SETUP_REQUIRED` → `CREATOR_ACTIVE`. |
| 1.4 | CreatorApplication phases plan/form/submitted/review | **VERIFIED** | `CreatorApplication.tsx` phases (line 53); `handlePlanSelect` (line 147) routes unapproved visitors to the form. |
| 1.5 | `/settings/billing` sells only to approved accounts | **VERIFIED** | UI: `PlanGrid` gated on `props.approved` (BillingClient.tsx:470-472); `ReadOnlyPlans` for unapproved (:531). Server: `gateBillingPurchase` at checkout (checkout/route.ts:236-243) **and** webhook first-activation (:325-337) **and** verify (BillingClient handles 403 `CREATOR_APPROVAL_REQUIRED`, :204). |
| 1.6 | Single `apply_plan_event` writer | **PARTIALLY VERIFIED** | `protect_user_plan()` trigger blocks non-service_role writes to plan columns (202609160002_tier1_subscription_foundation.sql:64-88); column REVOKE for anon/authenticated (:58-59). Webhook writes via `applySubscriptionEventWithPendingClear` (webhooks/razorpay/route.ts:343), which is the atomic wrapper. Plan-change route + reconcile cron also route through these. **BUT** `get_my_flow_state` only reads; no other writer found. |
| 1.7 | Brand application flow | **VERIFIED** | `/brand/application` view machine (BrandApplicationClient.tsx:13-19, 108); server view selection (brand/application/page.tsx:31-42); `brandState()` (account-paths.ts:22-39). |
| 1.8 | Paid analytics entitlement | **VERIFIED** | `canViewAnalytics` enforced on `/settings/media/[id]/analytics` (analytics/page.tsx:26) and workspace Analytics tab gating (CreatorWorkspaceClient.tsx:119). |
| 1.9 | Admin applications console | **VERIFIED** | `apps/admin/src/app/(panel)/applications/page.tsx` filters brand/creator/elite; decision route `apps/admin/src/app/api/applications/[kind]/[id]/route.ts:136-167` dispatches `approve_creator_application` / `reject_creator_application`. |
| 1.10 | "Onboarding components are dead code" | **PARTIALLY VERIFIED** | `OnboardingFlow.tsx` etc. exist but no route imports them. `flow/state.ts` still references `ONBOARDING_STEP_IDS` (server.ts:35, :103-109) only for legacy column shape. **Not deleted** — safe to remove only after a full import scan (none found in this audit). |

---

## 2. Creator journey contradiction — RESOLVED

### Intended and implemented sequence

```
Signup (email or Google OAuth)
  → username required (email) OR auto-derived (OAuth, see §4)
  → /feed (ONBOARDING_COMPLETE)
┌─ Become creator:
│   /settings/billing?intent=creator
│     → ApplicationChecklist (unapproved)   [BillingClient:425-431]
│     → CreatorApplication
│         phase=plan → select FREE/PRO/GOLD
│           FREE → phase=form (apply)
│           PRO/GOLD + NOT approved → phase=form (apply)   [CreatorApplication:161-174]
│           PRO/GOLD + approved → onCheckout(plan)         [CreatorApplication:172]
│     → POST /api/creator/application (submit_creator_application)   [creator/application/route.ts:72]
│     → phase=review ("under review")      [CreatorApplication:289-301]
│     → ADMIN approves → approve_creator_application → role=CREATOR
│        (transaction: application row + role + CreatorProfile)  [202609220001:197-218; 202610160001:61-88]
│   → flow now CREATOR_SUBSCRIPTION_REQUIRED (role=CREATOR, plan=FREE)
│     → /settings/billing?intent=creator   [state.ts:274-278]
│     → PlanGrid shows Buy (approved now) → POST /api/billing/checkout
│       → Razorpay subscription + checkout modal / hosted link
│       → verify/webhook → applySubscriptionEventWithPendingClear → ACTIVE
│   → flow CREATOR_SETUP_REQUIRED → /creator/setup   [state.ts:281-286]
│     → Profile (display name/tagline) → Category → Ready
│     → save_my_creator_profile (auth-scoped, requires role=CREATOR)  [CreatorSetupClient:44]
│   → flow CREATOR_ACTIVE → /creator/workspace   [state.ts:288-291]
```

**Question-by-question:**

- **What does the `plan` phase do?** It is a *plan selector*, not a payment UI. Selecting FREE or any paid plan while unapproved opens the **application form** (`setPhase("form")`). Only when `approved` (from `canSeeBilling`) does selecting PRO/GOLD call `onCheckout(plan)` (`handlePlanSelect`, CreatorApplication.tsx:147-177).
- **Can an applicant be charged before approval?** **No.** Three layers:
  1. UI: Buy buttons render only when `props.approved` (BillingClient.tsx:470-472).
  2. Checkout API: `gateBillingPurchase` returns `403 CREATOR_APPROVAL_REQUIRED` before any subscription is minted (checkout/route.ts:236-243; billing-gate.ts:40-88).
  3. Webhook: first activation (`byRef.status !== ACTIVE`) re-checks the gate before applying ACTIVE (webhooks/razorpay/route.ts:321-337). Verify path returns the same 403 (BillingClient.tsx:204-213).
- **Can a pending applicant access checkout?** **No** — same gate (they are not `canSeeBilling`).
- **Does `canSeeBilling` block the creator application?** **No** — it gates the *purchase surface*, not the checklist/form. The unapproved visitor still gets `ApplicationChecklist` + `CreatorApplication` at `?intent=creator` (BillingClient.tsx:425-431, 517-526). This is the design intent.
- **Does approval assign CREATOR?** **Yes** — `approve_creator_application` sets `role='CREATOR'` in the same transaction (202609220001:205-207; fixed version 202610160001:71-75). Admin-only (`isAdmin`/role=ADMIN check, :190-194).
- **Is subscription required before setup?** **Yes** — flow ladder: capability without paid ACTIVE → `CREATOR_SUBSCRIPTION_REQUIRED`; paid ACTIVE without setup → `CREATOR_SETUP_REQUIRED` (server.ts:403-405). `enforceFlow` sends `/creator/workspace` visitors back accordingly.
- **Payment succeeds but browser closes?** Handled:
  - Checkout writes `pendingSubscriptionId/PlanId/SinceAt` (checkout/route.ts:173-186); a stale pending row is reconciled with Razorpay (`isPendingSubscriptionUnpayable`, checkout/route.ts:294-357) and blocked with "Checkout already in progress" banner (BillingClient.tsx:314-331).
  - Webhook is the authoritative activation; it does not depend on the browser. Claimed via `claimProviderEvent` idempotency (webhook:163-173).
- **Payment fails / stays pending?** `payment.failed`/`subscription.halted` → `PAST_DUE` (webhook:79-80, 96-97), zero entitlements, dunning banner with retry URL (BillingClient.tsx:382-408). Pending checkout expires after 30 min (`expire_by`, checkout/route.ts:123).

### State machine (corrected)

```
[Guest] → /login → [Authenticated]
Authenticated:
  ├─ CREATOR_SUBSCRIPTION_REQUIRED (role=CREATOR, plan=FREE / non-ACTIVE)
  │    → /settings/billing?intent=creator   (workspace & "/" redirect here)
  ├─ CREATOR_SETUP_REQUIRED (paid ACTIVE, !creatorProfileComplete)
  │    → /creator/setup
  ├─ CREATOR_ACTIVE → /creator/workspace
  └─ ONBOARDING_COMPLETE → /feed
```

No contradictory transitions found. One design note: the flow uses `planStatus=ACTIVE` as the sole "entitled" gate (server.ts:290), so `CANCELLED`-at-cycle-end accounts (still within paid period) resolve to `CREATOR_SUBSCRIPTION_REQUIRED` — matching the webhook's deliberate "stay ACTIVE until cancel_at" rule (webhook:81-92).

---

## 3. Google Form compatibility

- **No Google Form integration exists in the repo.** Search for `forms.gle`, `docs.google.com/forms`, "audience size", "content frequency" → zero matches.
- Native `CreatorApplication` fields (CreatorApplication.tsx:193-203, form :317-419): displayName, tagline, bio, categoryId, instagramHandle, youtubeHandle, websiteUrl, contentSampleUrl, contentSampleType, portfolioUrls.
- The proposed Google Form fields (audience size, video frequency, content formats, preferred language, equipment, motivation) **do not exist** in the native application record.
- **Verdict**: the Google Form, if shipped, would be a **second, incompatible source of truth** that cannot feed `/applications` (admin console reads `CreatorApplication`/`BrandApplication`/`EliteGrant` tables only). Recommendation: either extend `submit_creator_application`/schema with the extra fields and use the form only as a marketing channel that posts into the same table via the same API, or drop the form.
- Integrity: application writes are server-authoritative (route validates, uses `submit_creator_application` RPC, rate-limited `SIGNUP` bucket, route.ts:38-41).

---

## 4. Signup / OAuth username handling

- **Email signup**: username required & validated client-side (SignupFormFields) and server-side (`USERNAME_PATTERN`, actions.ts:316); uniqueness enforced inside `complete_my_onboarding` (202609250001:391-393).
- **Google OAuth**: `handle_new_user` trigger backfills the User row with a **derived unique username** from the email prefix (202609260001:21-43), with collision loop + reserved-word list (up to 100 attempts). `complete_my_onboarding` skips username update when `p_username` is null (202609250001:370-398). **So every OAuth account gets a valid unique username even though the callback passes null** (auth/callback/route.ts:85-96).
- **Residual risk**: username derived from email prefix is user-visible (e.g. `johndoe1`). Acceptable but should be presented to the user for change in Settings → Profile. Not a blocker.

---

## 5. Razorpay payment lifecycle audit

| Concern | Finding | Evidence |
|---|---|---|
| Signature verification | HMAC-SHA256 over raw body, constant-time compare; missing/invalid → 401 | webhooks/razorpay/route.ts:113-126 |
| Webhook secret absent | 503 fail-closed | :107-111 |
| Idempotency | `claimProviderEvent` (unique `(source, provider_event_id)`); duplicates acked, no re-effects | :163-173; subscriptions.ts:162-184 |
| Event mapping | `transitionFor`: activated/charged/halted/cancelled/completed/failed/refund; `subscription.cancelled` ignored while `cancel_at` is future (no early revoke) | :63-104 |
| Plan trust | plan derived from server catalog only; unconfigured plan ids rejected | :63-78, :196-205, :247-292 |
| Amount/currency validation | enforced when a payment entity exists; intro price only on first cycle; mismatch → reject, never activate | :255-292 |
| User resolution | planRef first, pending-checkout binding second (first activation); notes never trusted | :207-245 |
| Approval gate on activation | webhook re-checks `gateBillingPurchase` on first activation (`CREATOR_APPROVAL_REQUIRED`) | :321-337 |
| Atomic pending clear | `applySubscriptionEventWithPendingClear` clears pending columns in same transaction | :339-352 |
| Old-plan cancel on upgrade | `cancelSubscriptionAtCycleEnd` on ACTIVATED while another plan ACTIVE | :298-310 |
| Settlement | `settleProviderEvent` records outcome; unhandled → 500 for retry | :394-402 |
| Reconciliation | `reconcile_subscriptions` cron (server.ts not applicable; migration 202609160004) + `reconcile_stale_pending_checkouts` (202610180002) |
| Renewals | `subscription.charged` → RENEWED/ACTIVE, amount re-validated | webhook:66-78, :255-275 |
| Refunds | refund.created/processed → REFUNDED; disputes journaled for manual review only | :98-100, :182-190 |
| Cancel modes | cycle-end default (`cancel_at_cycle_end: true`); immediate supported for explicit surrender (Elite accept) | razorpay.ts:134-157 |

**Only-writer check**: `protect_user_plan` blocks non-service_role writes; no code path outside `apply_plan_event`/`applySubscriptionEventWithPendingClear` writes plan columns (checked `UPDATE "User" SET plan` in all migrations/TS).

---

## 6. Security & database enforcement

| Area | Verdict | Evidence |
|---|---|---|
| Plan columns write-protected | VERIFIED | REVOKE + trigger (202609160002:58-88) |
| Application ownership (creator) | VERIFIED | `get_my_creator_application` auth-scoped (creator/application/route.ts:15) |
| Approval/rejection admin-only | VERIFIED | RPC checks isAdmin/ADMIN (202609220001:190-194, :271-276) |
| Role assignment only via approval RPC | VERIFIED | `set role='CREATOR'` only in approve RPCs (202609220001:205; 202610160001:71) |
| Checkout gating | VERIFIED | `gateBillingPurchase` at checkout + webhook |
| Rate limiting | VERIFIED | checkout (IP+user), application (SIGNUP bucket), feedback etc. |
| Application submission validation | VERIFIED | `validateCreatorDisplayName` + RPC-level checks |
| Re-submission after rejection | VERIFIED | rejected application loads into form; "Update application" (CreatorApplication:307-314, 431-433) |
| Data isolation (view another's app) | VERIFIED | RPCs are auth.uid()-scoped; no bulk endpoint for clients |

No path found for a user to self-assign CREATOR/BRAND or write plan fields.

---

## 7. Automated test coverage (existing)

Relevant existing Playwright suites (not re-run in this audit — read-only):
- `tests/e2e/auth.spec.ts` — login layout invariants
- `tests/e2e/creator-subscription.spec.ts` — billing page, checkout API paths (200/404/503), invalid planId, unauthenticated rejection
- `tests/e2e/creator-onboarding.spec.ts`, `creator-capability.spec.ts`, `creator-elite.spec.ts`
- `tests/e2e/brand-application.spec.ts`
- `tests/e2e/onboarding-hashtags-oauth.spec.ts` — OAuth + username guarantees
- `tests/e2e/flow-baseline.spec.ts`, `guards.spec.ts`, `upload-gate.spec.ts`, `path-screen.spec.ts`
- Unit: `entitlements`, `account-paths.test.ts`, `billing-gate`, `plan-status-transitions.test.ts`, `subscriptions.test.ts`, admin `applications/route.test.ts`, `MfaChallengeClient.test.tsx`

**Not executed here** (needs dev server + Supabase env + fixture creds; would touch DB state). No production verification is claimed for live payments.

---

## 8. Contradictions / findings summary

1. **[Corrected]** Creator journey is **apply → approve → subscribe → setup → workspace**; the earlier report's phrasing allowed misreading. No pay-before-approval path exists (verified at UI + checkout + webhook).
2. **[Missing]** Google Form is not integrated; its fields don't exist in the native schema. If used, it becomes a second source of truth. Needs a decision: extend native form vs. drop form.
3. **[Noted]** OAuth username is auto-derived (email prefix) — valid & unique, but user-visible; consider a post-hoc edit affordance.
4. **[Partially verified]** "Onboarding components are dead code" — true today, but only after confirming no hidden import (none found). Marked for cleanup not deletion.
5. **[Needs runtime proof]** Full end-to-end payment lifecycle (checkout modal → webhook → activation) is only covered by unit/integration tests, not by a paid live test. Known limitation.

---

## 9. Recommended fixes (ranked — none implemented)

1. **P0 — Decide & document the Google Form strategy** (extend native `submit_creator_application` + schema with the missing fields, or drop the form). Today the form would orphan applicants from `/applications`.
2. **P1 — Add an e2e test asserting an unapproved user receives 403 from `/api/billing/checkout`** (guard against regressing BUG-001 gate; the existing creator-subscription spec allows 200/404/503 but not 403 — it predates the gate assertion).
3. **P2 — Surface the auto-derived OAuth username for editing** in Settings → Profile so users aren't stuck with `<email-prefix>123`.
4. **P3 — (Optional) remove truly-unreferenced onboarding components** after a full import scan (done here: none found).

---

*End of audit. Read-only; no changes made.*
