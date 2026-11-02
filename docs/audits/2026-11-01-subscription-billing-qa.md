# Subscription / Billing page — QA report

- **Surface:** `/settings/billing` (main app, signed-in) + public `/pricing`
- **Date:** 2026-11-01
- **Branch:** `main`
- **App:** `http://localhost:3000` (local dev, Next.js 15.5.26)
- **Razorpay mode:** test (`rzp_test_TgZ4ohlKnZStLe`)
- **Method:** browser-driven (clicks/typing via accessibility tree + DOM), network captures, console logs, and direct DB reads. Screenshots were unavailable in this environment (`Screenshot needs a visible tab`), so evidence is DOM/network/DB based.
- **Scope:** report-only. No source was modified. No fixes applied. *(Superseded by the **Resolution** section at the end of this report — all six findings were dispositioned the same day.)*

**Test account (created for this pass):** `qabilling1793517091195@gmail.com` (id `564b25f1-…`), `role=USER`, `plan=FREE`, `planStatus=NONE`, `totpEnabled=false`. Created via the Supabase Admin API because UI signup is broken (BUG-004).

---

## Summary

| ID | Severity | Status | Title |
|---|---|---|---|
| BUG-001 | **High** | Confirmed | Unapproved users can complete a real paid checkout — the approval gate is UI-only |
| BUG-002 | **High** | Confirmed | Paying while unapproved charges the user but yields no upload entitlement ("paid, still blocked") |
| BUG-003 | Medium | Confirmed | Razorpay checkout telemetry blocked by CSP `connect-src` (risk-signal loss) |
| BUG-004 | Medium | Open — operator action | Email signup fails with HTTP 500 `Error sending confirmation email` (root cause: ZeptoMail send credits exhausted, **not** the SMTP password — see Resolution) |
| BUG-005 | Low | Confirmed | Public `/pricing` Free card reads "Temporarily unavailable" |
| BUG-006 | Low | Observed once | Transient `403` on `/api/notifications/unread` during a login transition |

All six findings were fixed or dispositioned in the **Resolution** section at the end of this report (2026-11-01, same day).

Environment failures seen during a dev-server restart (`500` on `/api/categories`, `/api/legal/status`, `/api/me`) were re-tested warm and all return `200` — **not product bugs**, excluded.

---

## BUG-001 — Unapproved users can complete a real paid checkout (High)

**Status:** Confirmed · reproduced 2× with live Razorpay subscriptions
**Where:** `src/features/settings/CreatorApplication.tsx:139-159` → `src/app/api/billing/checkout/route.ts:194-412` → `src/app/api/billing/verify/route.ts:189`

**What happens.** On `/settings/billing?intent=creator` an account with **no creator application and no approval** is shown the "Become a creator" plan cards. Tapping **Creator Silver** or **Creator Gold** immediately calls `onCheckout(plan)`, which starts a real Razorpay checkout:

```tsx
// src/features/settings/CreatorApplication.tsx
if (plan === "PRO" || plan === "GOLD") {
  onCheckout(plan);   // ← bypasses the application form AND the approval gate
  return;
}
```

`POST /api/billing/checkout` validates auth, `planId`, cycle, and duplicates — but has **no approval / creator-capability check**:

```
searched src/app/api/billing/checkout/route.ts for: approved | hasCreatorCapability | capability | 403
→ no matches
```

The Razorpay subscription is created and the checkout modal opens ("Continue with Creator Silver" → live `api.razorpay.com/v1/checkout/public` iframe).

**Evidence.**
- Before any interaction: `CreatorApplication` rows for the account = `0`, `plan=FREE`, `planStatus=NONE`.
- After tapping Silver: `pendingSubscriptionId=sub_TupctGLzMEe3w8`, `pendingPlanId=PRO`, `pendingSinceAt=2026-11-01 07:39:26+00`.
- After tapping Gold: `pendingSubscriptionId=sub_Tuw0pso378YZQf`, `pendingPlanId=GOLD`.
- Both are **real Razorpay subscription IDs** minted against the test account; the hosted modal actually opened.

**Why it matters.** Every user-facing statement on the same page says checkout is locked until approval:

- `ApplicationChecklist.tsx:59-64` — step "Choose your plan": *"Plan details and checkout unlock the moment you are approved"* (rendered state: **locked**).
- `ReadOnlyPlans.tsx:49-52` — *"Payment opens as soon as your application is approved — you are never charged before then."*
- `BillingClient.gating.test.tsx:144-147` asserts the phrase *"never charged before then"* is present.

An unapproved, never-applied account can therefore be **charged** on a surface that promises it cannot be. This is the inverse of the funnel the code intends: the form is only reachable through the **Free** card, while the two paid cards skip straight to payment.

**Note on intent.** This is not an accidental regression — it is the D5 decision in `docs/superpowers/plans/2026-10-16-creator-funnel-repair.md:215-245` ("paid cards run `handleCheckout` in place"), and `CreatorApplication.gating.test.tsx:213-233` asserts it. But D5 only solved "don't navigate away on a paid card"; it did not add the approval check the rest of the design assumes. The behaviour is a bug regardless of intent: the approval gate is defeated and the copy is false.

---

## BUG-002 — Paying while unapproved charges the user but grants no upload entitlement (High)

**Status:** Confirmed
**Where:** `src/app/api/billing/verify/route.ts:189` (+ `src/lib/entitlements.ts:318-360`)

Even when a payment *succeeds*, `/api/billing/verify` applies the plan with no approval gate:

```ts
await applyPlanEvent({
  userId: user.id,
  event: "ACTIVATED",
  toPlan: config.plan,
  toStatus: "ACTIVE",          // ← no creatorApproval check
  reason: "checkout_modal",
  ...
});
```

`apply_plan_event` sets `plan=PRO/GOLD, planStatus=ACTIVE`, so `entitlementsFor()` hands the account the **paid** limits (20/60 uploads). But the upload path gates on approval *first*:

```ts
// src/lib/entitlements.ts:318-359
export async function gateVideoUpload(userId: string) {
  if (await creatorApprovalRequiredInternal()) {        // AppSetting creator_approval_required = true
    if (!(await isApprovedCreator(userId))) {
      return { ok: false, code: "CREATOR_APPROVAL_REQUIRED",
               message: "Only approved creators can upload. Apply to become a creator." };
    }
  }
  ...
}
```

DB confirms the gate is armed: `AppSetting.creator_approval_required = "true"`.

**Result:** an unapproved user who pays ₹399 or ₹799 is charged, their billing page shows an active Creator plan — and every upload still returns **403 `CREATOR_APPROVAL_REQUIRED`**. They pay for capacity they cannot use until an admin later approves them, with no automated refund path.

---

## BUG-003 — Razorpay checkout telemetry blocked by CSP `connect-src` (Medium)

**Status:** Confirmed (reproduced while the checkout modal was open)
**Where:** `src/middleware.ts:296-360` (`connectSrc` / `buildCsp`)

Console, at the exact moment the Razorpay modal opened:

```
Connecting to 'https://lumberjack.razorpay.com/v1/track?key_id=rzp_test_TgZ4ohlKnZStLe'
violates the following Content Security Policy directive: "connect-src 'self' … https://api.razorpay.com …".
The action has been blocked.
```

`buildCsp` allowlists `https://api.razorpay.com` and `https://checkout.razorpay.com` (script/frame), but **not** Razorpay's telemetry/risk endpoints (`lumberjack.razorpay.com`, and the `/v2/logz` beacon). Both are blocked by `connect-src`.

**Why it matters.** `lumberjack` is Razorpay's checkout telemetry/risk-signal channel. Blocking it from checkout pages can degrade Razorpay's fraud/risk scoring and breaks their logging. The connect-src allowlist comment (`middleware.ts:290`) claims "checkout modal script host and its API host" are covered — the telemetry host was missed.

---

## BUG-004 — Email signup fails with HTTP 500 `Error sending confirmation email` (Medium)

**Status:** Confirmed (direct GoTrue probe)
**Where:** Supabase Auth SMTP (`signUpWithPassword` → GoTrue)

Calling GoTrue signup directly with the project's anon key:

```
POST {NEXT_PUBLIC_SUPABASE_URL}/auth/v1/signup
→ status: 500
→ {"code":500,"error_code":"unexpected_failure","msg":"Error sending confirmation email",
    "error_id":"01a19766-47e8-7224-90da-5088fac85937"}
```

No new user can complete email signup — the confirmation email cannot be sent, so registration dead-ends at the SMTP/GoTrue layer. (This is why the QA test account had to be created via the Admin API with `email_confirm=true`.)

---

## BUG-005 — Public `/pricing` Free card reads "Temporarily unavailable" (Low)

**Status:** Confirmed
**Where:** `src/app/(main)/pricing/page.tsx:73-74, 168-181`

The Free plan is always available (`FREE.entitlements` apply to any non-ACTIVE status), but its card renders the outage-style fallback because `canBuyMonthly`/`canBuyAnnual` are `false` for FREE:

```
Free … 4 videos per month · 720p uploads · Standard review queue
Temporarily unavailable
```

"Temporarily unavailable" reads as a service outage, not "included by default", which is misleading on the public pricing page. (Separately, every paid card's CTA links to `/settings`, not `/settings/billing` — a minor friction point, noted for completeness.)

---

## BUG-006 — Transient `403` on `/api/notifications/unread` (Low, observed once)

**Status:** Observed once, not reproducible

During one page render the console showed:

```
Failed to load resource: 403 (Forbidden)  →  http://localhost:3000/api/notifications/unread
```

The route itself only returns `401`/`429`/`500` (`unread/route.ts:19-25`), so a `403` can only come from middleware (e.g. `MFA_REQUIRED`, `FORBIDDEN_ORIGIN`). The account has **MFA disabled** (`totpEnabled=false`), and later probes of the same route while authenticated returned `200 {"count":0}`. Most likely a session-cookie race during a login transition.

A fresh `/api/notifications/unread` call **without** a session correctly returns `401 {"error":"Unauthorized"}` — that path is fine. Logged as low-confidence; needs a repro to confirm.

---

## What was verified working

- Plan/read-only detail ordering and copy (checklist → application → "Plans" reference list) — matches the `BillingClient.gating.test.tsx` contract.
- `?intent=creator` correctly suppresses `ComparisonTable`/`EliteStrip` and shows exactly one reference list (`ReadOnlyPlans`) for an unapproved visitor — intended (plan D2), not a bug.
- Free card → "Apply to be a creator" form opens; a real submission persists (`CreatorApplication.status=PENDING`, `displayName="QA Billing Creator"`) and the UI switches to "Application under review".
- All 5 FAQ accordions expand with consistent answers.
- Consent dialog ("Your privacy choices") toggles + save write the expected `getnayi-consent:*` localStorage keys.
- `/pricing` renders the plan catalog with correct prices (₹399 / ₹3,990 annual, ₹799 / ₹7,990 annual).
- Returning `401` for `/api/notifications/unread` when signed out.

---

## Cleanup / artifacts

- Two real Razorpay **test-mode** subscriptions were created against the throwaway QA account while reproducing BUG-001: `sub_TupctGLzMEe3w8` (PRO) and `sub_Tuw0pso378YZQf` (GOLD). The dangling `pending*` columns on the QA user were cleared at the end of this pass; no charge was ever completed.
- A `CreatorApplication` row (`8782399f-…`, `PENDING`) remains on the QA account from the FREE-form test.

---

## Reproduction (BUG-001, shortest path)

1. Sign in as an account with `role=USER`, `plan=FREE`, `planStatus=NONE`, **no** `CreatorApplication`.
2. Go to `/settings/billing?intent=creator`.
3. Observe "Getting started" step 3 "Choose your plan" marked **locked**, and the note "you are never charged before then".
4. Tap **Creator Silver** → a real Razorpay checkout starts immediately (no application, no approval).
5. DB: `User.pendingSubscriptionId` is set to a new `sub_…` and `pendingPlanId='PRO'`.

---

## Resolution (fix pass, 2026-11-01)

All six findings dispositioned the same day. BUG-001/002/003/005 have code fixes with regression tests (TDD — every test was confirmed red against the unfixed code first). BUG-004 requires one dashboard action outside the repo; BUG-006 has no repro and no code change.

### BUG-001 + BUG-002 — server-side purchase gate (fixed)

- New shared gate `src/lib/billing-gate.ts` — `gateBillingPurchase()` asks the **same predicate the billing page renders Buy from** (`canSeeBilling` via `creatorApprovalRequired` + `hasCreatorCapability` + brand application) before any money can move. Fail-**closed** with a loud `console.error` on any DB read error: at checkout no money has moved, so a refused checkout is retryable, whereas a wrongly granted paid plan is not.
- Wired into all three paths where a plan can start or activate:
  - `POST /api/billing/checkout` → `403 CREATOR_APPROVAL_REQUIRED` before any Razorpay subscription is minted (no `pending*` row written).
  - `POST /api/billing/verify` → `403` + `plan_transition_rejected` audit before `applyPlanEvent`, in the webhook-unbound branch only.
  - `POST /api/webhooks/razorpay` → applies to the **first activation only**; renewals and negative transitions always apply, so a customer who already paid for the period is never revoked mid-period by an approval state that did not change the day they paid. The refusal settles the provider event with `CREATOR_APPROVAL_REQUIRED` so Razorpay does not retry a denial forever.
- Client: `CreatorApplication` gained a required `approved` prop — an unapproved visitor tapping Silver/Gold now opens the application form **in place** (still no `router.push`, preserving D5) instead of starting a payment the server would refuse. `BillingClient` handles a verify `403 CREATOR_APPROVAL_REQUIRED` with an honest message instead of "confirmation is delayed".
- Tests: `src/lib/billing-gate.test.ts` (9), checkout route (+2), verify route (+2), webhook route (+3), `CreatorApplication.gating.test.tsx` (D5 rewritten into two tests: unapproved → form; admitted → checkout).

### BUG-003 — CSP `connect-src` telemetry host (fixed)

- `connectSrc`/`buildCsp` moved out of `src/middleware.ts` into `src/lib/csp.ts` so the policy is testable at all, and `https://lumberjack.razorpay.com` added to the allowlist (Razorpay's checkout risk-signal channel).
- Tests: `src/lib/csp.test.ts` (7), including a wiring guard that fails if the middleware ever grows a second local copy of the policy.

### BUG-004 — email signup 500 (root cause CORRECTED 2026-11-02: ZeptoMail send credits exhausted)

**Status:** Open — operator action (top up ZeptoMail send credits). The Supabase SMTP config is **correct and was never the problem**; nothing to re-enter.

**Corrected root cause.** The original disposition blamed the stored SMTP password. That was wrong. Evidence gathered 2026-11-02:

- The token in `.env.local` (bare 144-char `PHt…` send-mail token) authenticates against ZeptoMail's **REST** API: `POST https://api.zeptomail.in/v1.1/email` → `429 {"code":"TM_5001","details":[{"code":"LE_102","message":"Credit exhausted"}]}`. A deliberately bogus token returns `401 SERR_157 "Invalid API Token"` — so the real token is **valid**; the account has **no send credits** (confirmed in the Zoho ZeptoMail dashboard).
- ZeptoMail's **SMTP** endpoint reports that account-level block as `535 5.7.8 Authentication Failed` — misleading, it looks like a bad password. A direct AUTH LOGIN probe over STARTTLS (raw `SslStream` → `smtp.zeptomail.in:587`) returns the identical `535` for: the real bare token, the `Zoho-enczapikey`-prefixed token, the token paired with the sender address as username, the currently-stored password, a bogus 144-char token, and a bogus username. GoTrue's log shows the same string (`2026-11-02T12:50:30Z … "error":"535 \"5.7.8 Authentication Failed\""`), which is why `POST /auth/v1/signup`/`/otp` 500.
- The stored Supabase SMTP password **is** the real token: the Management API returns a derived 64-hex fingerprint for `smtp_pass` (an encrypted/HMAC form — **not** plaintext, and **not** `sha256(password)`; verified by hash comparison). Writing the real token back reproduces the exact fingerprint the project already had (`d33bd216…`), so no re-entry was ever needed. A sentinel write persisted unchanged for 150 s, proving `smtp_pass` writes do apply (the dashboard's own `UpdateGoTrueConfigBody` schema names the field `SMTP_PASS`; other fields round-trip immediately).
- Config verified correct: `smtp.zeptomail.in` / `587` / `emailapikey` / `Getnayi` / `alerts@getnayi.com` / `smtp_max_frequency=60`, `external_email_enabled=true`, `mailer_autoconfirm=false`.

**Fix (operator, not code).** Add send credits to the ZeptoMail account (Zoho → ZeptoMail → Billing/Plan), or move SMTP to a provider with quota. No Supabase or repo change is required — once the account can send, the existing config works as-is. Until then every email signup 500s and accounts must be created via the Admin API with `email_confirm=true`.

**Re-test note.** A `535 5.7.8` from `smtp.zeptomail.in` is not necessarily a wrong password — check the account's credit/plan state first (REST returns the explicit `TM_5001`/`LE_102` reason; SMTP does not).

### BUG-005 — `/pricing` Free card copy (fixed)

- New `FREE` branch on the card: **"Included with every account"** → `/signup`, replacing the outage-style "Temporarily unavailable" fallback (FREE is by design never purchasable, so it fell through to the "not for sale" fallback). Paid cards ("Get …" → `/settings`) and the invite-only Elite branch are untouched.
- Tests: `src/app/(main)/pricing/page.test.tsx` (3).

### BUG-006 — transient `403` on `/api/notifications/unread` (no change — no repro, fail-closed is intentional)

**Analysis.** The route itself returns only `401`/`429`/`500`; a `403` can only come from `src/middleware.ts`, which has exactly three sources: the OPTIONS preflight origin denial (N/A for a GET), `FORBIDDEN_ORIGIN` (cross-origin API call — N/A for same-origin `localhost:3000`), and the fail-closed MFA gate (`MFA_REQUIRED`). For an account with `totpEnabled=false` the gate should answer `not-required` from `get_my_mfa_state`, but `mfaGateFor` returns `unreachable` on any transient failure — RPC timeout (3s), a `401`/`403` from a token that had just rotated mid-login, or missing env — and `unreachable !== "not-required"` → `403 MFA_REQUIRED`. A leftover pending-MFA ticket cookie produces the same answer. Both explanations fit "observed once during a login transition; later authenticated probes returned `200 {"count":0}`".

**Disposition.** No code change: the `403` is the designed fail-closed answer (refuse without proof rather than serve protected data), the consumer is a badge poll that self-heals on the next tick, and weakening the gate on a single unverified observation would be the wrong trade. Reopen if it recurs twice within one session.
