# Subscriptions v2 — Silver/Gold lineup, in-app checkout, yearly pricing

Date: 2026-09-27 · Status: **implemented** (code verified 2026-11-14; kept as design record)
Scope: main app + admin app + Razorpay account + DB migration (hand-authored)

> Reconciliation (2026-11-14, EGM consolidated review): the implementation has
> moved past this document. Key deltas: the verify route re-checks the creator
> approval gate (BUG-002), applies only when the webhook hasn't bound the
> subscription, cancels a prior active plan at cycle end, and — after this
> review — **no longer grants ACTIVE while the Razorpay subscription is
> `authenticated` (UPI mandate pending)**: activation is deferred to the
> webhook until the first charge is captured. Checkout gates the intro offer to
> monthly cycles only. ELITE is invite-only (checkout 404s; plan-change cannot
> reach it because the catalog contains no ELITE plan). The Razorpay modal theme
> uses the `accentCta` token (not banned `#FF6A00`), and CSP allowlists
> `checkout.razorpay.com` + `lumberjack.razorpay.com`. Where this document
> conflicts with the code, the code wins (see AGENTS.md drift law).

## 1. Background & goals

The current subscription surface has one buyable plan ("Creator Pro" ₹399), a broken
yearly path (never wired, amount validated wrong), a generic Razorpay hosted redirect
page, and no visible first-month offer. Approved in conversation:

1. Recreate the Razorpay catalog from scratch: **Creator Silver ₹399/mo**, **Creator
   Gold ₹799/mo** (new tier), **Elite ₹999 by invitation only** (no self-serve purchase).
2. Add **yearly billing** on the pricing page (2 months free).
3. Replace the hosted-page redirect with an **in-app Razorpay checkout modal**,
   keeping the hosted page as a fallback.
4. Show the **intro offer honestly**: base price with a "First month ₹99 via UPI
   AutoPay" hint (Gold: first month ₹399), instead of presenting ₹99 as the price.

Pricing was derived from: Razorpay effective take ~3.4% (2% platform + ~0.9%
subscription add-on + 18% GST), Bunny video costs, and a production ops stack (Sentry,
PostHog, Resend, Grafana Cloud, Pingdom-class monitoring, ₹1/SMS OTP) that is ~₹2.1k/mo
at launch and scales with volume. Contribution margin: ~68% Silver, ~78% Gold. Product
fixed costs (~₹11k/mo) are covered at ~37 paying subscribers. Office, studio, staff and
marketing are stage-gated from aggregate margin — not priced into the unit cost.

## 2. Product decisions (locked)

| Plan (internal id) | Display name | Monthly | Yearly | Uploads/mo | Purchase path |
|---|---|---|---|---|---|
| FREE | Free | ₹0 | — | 4 | — |
| PRO | **Creator Silver** | ₹399 | ₹3,990 (≈₹333/mo) | 20 | checkout modal |
| GOLD (new) | **Creator Gold** | ₹799 | ₹7,990 (≈₹666/mo) | 60 | checkout modal |
| ELITE | Elite | ₹999 | — | 100 | **invite only** (admin grant) |

- Internal id `PRO` is **kept** for Silver: existing subscribers are unaffected (display
  rename only). `GOLD` is a new internal id everywhere.
- Elite entitlements: `videoLimit` 1000 → **100** (approved amendment). Audit DB for
  any existing `plan='ELITE'` rows and report them before the migration runs.
- Intro offers (Razorpay, dashboard-created): Silver "First month ₹99" = flat ₹300 off,
  1 cycle, UPI-only, **per-customer** redemption limit; Gold "First month ₹399" = flat
  ₹400 off, 1 cycle, UPI-only, per-customer. No offer on yearly billing.
- Yearly price = 10 × monthly (2 months free): ₹399×10 = ₹3,990; ₹799×10 = ₹7,990.
- Pricing page copy uses base prices; the intro offer is a conditional hint passed from
  the server (only when the offer env var is set).

## 3. Razorpay account changes (test mode first)

Create via API (plans support POST; offers do not — `POST /v1/offers` returns 405):

| Plan name | Period | Amount | notes |
|---|---|---|---|
| Getnayi Creator Silver | monthly | ₹399 | `getnayi_role: silver_standard` |
| Getnayi Creator Silver | yearly | ₹3,990 | `getnayi_role: silver_annual` |
| Getnayi Creator Gold | monthly | ₹799 | `getnayi_role: gold_standard` |
| Getnayi Creator Gold | yearly | ₹7,990 | `getnayi_role: gold_annual` |

No Elite plan is created (admin-granted plan needs no Razorpay object).

**Status 2026-09-27 (done via Razorpay CLI, test mode):**
- All four plans created and appended to `.env.local`:
  `RAZORPAY_PLAN_SILVER_MONTHLY=plan_TguZyc8i5f7rtL` (₹399),
  `RAZORPAY_PLAN_SILVER_ANNUAL=plan_TguZzDlFM0JBvX` (₹3,990),
  `RAZORPAY_PLAN_GOLD_MONTHLY=plan_TguZzlRTFCjt2X` (₹799),
  `RAZORPAY_PLAN_GOLD_ANNUAL=plan_Tgua0GAwRHFaIQ` (₹7,990).
- Stale test subscription `sub_TggL5N1jI8CfcK` cancelled; both old plans now have
  **zero active subscriptions** (deletion guard satisfied).
- Old-plan/old-offer deletion is **deferred until Production env no longer
  references them** (post-deploy): Production still holds
  `RAZORPAY_PLAN_PRO_MONTHLY` + `RAZORPAY_OFFER_PRO_INTRO` (both 14–15h old), so
  deleting now would break live checkout. The CLI has no plan-delete command;
  if no REST delete endpoint exists either, the old plans remain as harmless
  unreferenced residue and the old offer is deactivated from the dashboard.

Deletion guard: cancel all stale test subscriptions first; delete a plan only if
Razorpay reports zero subscriptions against it, otherwise archive/leave it. Before
touching anything, check whether Production keys are LIVE mode and whether any LIVE
subscription exists on the old plans (see §9 Risk A).

Dashboard status (verified 2026-09-27, test mode):
- **Webhook — VERIFIED, secret untouched.** Detail page
  `dashboard.razorpay.com/app/webhooks/TgePfmzwIllZF9`: URL
  `https://getnayi.com/api/webhooks/razorpay`, status Enabled, **exactly the 8
  spec events** (`subscription.activated/charged/halted/cancelled/completed`,
  `payment.failed`, `refund.created/processed`), created 26 Sep 2026 05:05 PM by
  the account owner. Secret shown only as "provided during webhook setup" —
  never regenerated; `RAZORPAY_WEBHOOK_SECRET` in Production matches it.
  It cannot be pulled via `vercel env pull` (redacted to `[SENSITIVE]`);
  local `.env.local` may leave it unset (local webhook testing only needs it).
  - ⚠ **Live mode has NO webhook** (live webhook list empty) — the config above
    is TEST-mode only. **Post-deploy step:** create the live webhook with the
    same URL + same 8 events + the same secret as `RAZORPAY_WEBHOOK_SECRET`
    (secret value must be supplied by the account owner; do not invent one).
  - Stray test webhook `https://your-production-app-domain.run.app/api/subscription/webhook`
    (3 events, Enabled) — placeholder-domain residue, harmless, left in place
    (no blind deletes).
- **Two intro offers — CREATED via dashboard UI and verified** (offers REST API
  is read-only here: `GET /v1/offers` works, `GET /v1/offers/{id}` → 404,
  `POST /v1/offers` → 405; note `GET /v1/offers` list lags the dashboard and
  does not show dashboard-created offers — dashboard JSON is the source of truth,
  and attaching `offer_id` via `POST /v1/subscriptions` works regardless):
  - `RAZORPAY_OFFER_SILVER_INTRO=offer_TguzjS57EGXLhi` — "Getnayi Silver Intro 99":
    flat ₹300 off (`flat_cashback` 30000), min ₹399 (39900), UPI-only,
    `redemption_type: single` (first cycle only), `product_type: subscription`,
    no `max_offer_usage` (unlimited global; per-customer 1 comes from
    `redemption_type: single`), `default_offer: false`, valid to 27-09-2027.
  - `RAZORPAY_OFFER_GOLD_INTRO=offer_TgvEQ0YnK1YqBe` — "Getnayi Gold Intro 399":
    flat ₹400 off (40000), min ₹799 (79900), same restrictions, valid to 27-09-2027.
  - Both written to `.env.local`; both **attach-tested via the public API**
    (test subscription created with the offer, then cancelled — free, test mode).

## 4. Server catalog & env

`razorpayPlanCatalog()` in `src/lib/subscriptions.ts` (env-driven; unset = not
purchasable):

| Env var | plan | amountPaise | introAmountPaise | cycle |
|---|---|---|---|---|
| `RAZORPAY_PLAN_SILVER_MONTHLY` | PRO | 39900 | 9900 | monthly |
| `RAZORPAY_PLAN_SILVER_ANNUAL` | PRO | 399000 | — | annual |
| `RAZORPAY_PLAN_GOLD_MONTHLY` | GOLD | 79900 | 39900 | monthly |
| `RAZORPAY_PLAN_GOLD_ANNUAL` | GOLD | 799000 | — | annual |

- Replaces `RAZORPAY_PLAN_PRO_MONTHLY`, `RAZORPAY_PLAN_PRO_ANNUAL`,
  `RAZORPAY_PLAN_ELITE_MONTHLY`, `RAZORPAY_PLAN_ELITE_ANNUAL` (removed from catalog).
- Fixes the existing annual bug: old config validated annual charges at 39900 paise
  (₹399/yr) — a real ₹3,990 yearly debit would have been **rejected by the webhook**.
- Offer env vars: `RAZORPAY_OFFER_SILVER_INTRO`, `RAZORPAY_OFFER_GOLD_INTRO`
  (replace `RAZORPAY_OFFER_PRO_INTRO`; `RAZORPAY_OFFER_ELITE_INTRO` removed).
- `RAZORPAY_LINK_*` vars: no longer gate purchase; kept only for dunning/legacy
  fallback in the checkout route's link-fallback path. Documented as optional.
- Files: `.env.example` rewritten to the new names; `.env.local` updated locally;
  Production mirrored via Vercel CLI (§8).
- Webhook amount validation needs no code change: it already accepts only
  `[amountPaise, introAmountPaise]` from the catalog.

## 5. App model changes (main app)

- `src/lib/entitlements/types.ts`: `PlanId = "FREE" | "PRO" | "GOLD" | "ELITE"`;
  `isPlanId` accepts GOLD; entitlements map adds GOLD (videoLimit 60, feature set
  parity with PRO unless the existing map says otherwise — read exact fields at
  build); ELITE `videoLimit` 1000 → 100. Unit tests updated (`entitlements.test.ts`).
- Rank/order: `PLAN_RANK` in BillingClient and `PLAN_ORDER` in
  `settings/billing/page.tsx` become FREE < PRO < GOLD < ELITE.
- `src/lib/plan-presentation.ts`: `planDisplayName` → PRO "Creator Silver",
  GOLD "Creator Gold"; `isInvite` stays ELITE; `toPlanOffer` carries the new names,
  yearly prices and intro-offer hints. `LAUNCH_PRICE_PAISE` (9900) becomes the Silver
  intro amount sourced from the catalog — presentation reads standard price as the
  displayed price.
- `src/lib/pricing-config.ts` defaults: four cards (Free, Creator Silver ₹399,
  Creator Gold ₹799, Elite by invitation); Silver keeps badge "Recommended" and
  `targetPlan: "PRO"`; yearly defaults `annualPricePaise` 399000 / 799000 with
  `annualWasPricePaise` 478800 / 958800; copy renames Creator Pro → Creator Silver
  (hero/subhead/ctaLabel "Start Creator Silver", ctaReassurance unchanged).
  `mergeConfig` keeps its defensive fallbacks; stored `pricing_config` AppSetting row
  (if present) is re-saved from the admin panel or reset so stale Creator Pro cards
  do not override the new defaults — check at build whether a stored row exists.
- `settings/billing/page.tsx`: passes purchase-gating props derived from
  `resolveRazorpayPlan` (§6), plus per-plan intro-offer hints derived from offer env
  presence. Removes `links`/`annualLinks` as the sellability source.
- `BillingClient.tsx`:
  - `linkFor()` and link-based `annualSellable` replaced by server-provided
    `purchasable` flags ({monthly, annual} per plan).
  - Hardcoded `=== "PRO"` offer checks (lines ~201, ~422–434) become plan-aware for
    PRO and GOLD (each shows its own intro hint when active).
  - Price cards show the base price; intro hint renders as
    "First month ₹99 via UPI AutoPay, then ₹399/month" (Gold: 399 → 799) using the
    existing `st-priceTierHint` class (no new CSS → visual gate stays deterministic).
  - Elite card: "By invitation — keep earning to qualify." note + "Request an invite"
    mailto button; never calls checkout.
- `api/billing/checkout/route.ts`: `getPlanOfferId` maps PRO → `RAZORPAY_OFFER_SILVER_INTRO`,
  GOLD → `RAZORPAY_OFFER_GOLD_INTRO`; response gains `keyId` (from `RAZORPAY_KEY_ID`).
  Link fallback path unchanged (last resort only).
- `api/billing/plan-change/route.ts`: accepts `GOLD` alongside PRO/ELITE; read the
  route's transition rules at build and extend symmetric upgrades (PRO↔GOLD).
- Role/flow untouched: `isCreatorRole` reads `role`, not plan.

## 6. In-app checkout modal + verify route

Client (`BillingClient.handleCheckout`):

1. POST `/api/billing/checkout` → `{ subscriptionId, keyId, checkoutUrl, pendingPlanId }`.
2. If `subscriptionId` + `keyId` present: load `https://checkout.razorpay.com/v1/checkout.js`
   once (module-level cached promise), then
   `new window.Razorpay({ key: keyId, subscription_id, name: "Getnayi", description:
   "<plan display> — ₹<price>/month", theme: { color: "#FF6A00" }, prefill: { name,
   email }, handler, modal: { ondismiss } })` and `.open()`.
3. `handler(response)` → POST `/api/billing/verify` with
   `{ razorpay_payment_id, razorpay_subscription_id, razorpay_signature }` →
   on ok: `router.refresh()` + success toast ("Payment received — your plan is
   activating"); when subscription status is `authenticated` (UPI mandate pending):
   toast "Payment received. Your plan activates once the UPI mandate is approved."
4. Script load failure / missing fields → fallback `window.location.href = checkoutUrl`
   (current behavior, preserved).
5. "Starting…" state stays lit until the modal opens or the fallback redirect begins;
   `modal.ondismiss` clears it with a neutral toast.

New route `POST /api/billing/verify` (nodejs, force-dynamic, session-authenticated):

1. Rate limit per user (reuse `rate-limit` helpers, same shape as checkout).
2. Verify `HMAC-SHA256(`${payment_id}|${subscription_id}`, RAZORPAY_KEY_SECRET)` with
   `timingSafeEqual`; 401 on mismatch. Missing secret → 503 (fail closed).
3. Re-fetch `GET /v1/subscriptions/{id}` server-side. Accept only status
   `authenticated` or `active`; resolve `configForPlan(plan_id)` — unknown plan → 400
   (never trusted from the client).
4. Resolve the user: session user must match `pendingSubscriptionId === subscriptionId`
   OR subscription `notes.getnayi_user_id === session user` OR `findUserByPlanRef` hit
   (must return the session user). Otherwise 403 — a valid signature for someone
   else's subscription must not activate this session.
5. `applyPlanEvent({ event: "ACTIVATED", toPlan: config.plan, toStatus: "ACTIVE",
   providerRef: subscriptionId, actor: "verify", reason: "checkout_modal", ... })` —
   the same audited SQL transition the webhook uses — then clear pending columns with
   the same `pendingSubscriptionId` equality guard the webhook uses.

Webhook route is unchanged: it remains the primary path for renewals, failures,
cancellations, refunds, and activation when the browser never returns. Verify and
webhook are idempotent with respect to each other (both funnel through
`apply_plan_event`; webhook delivery additionally dedupes on `webhook_events`).

## 7. Admin app

- `(panel)/pricing/page.tsx`: local `PlanId` type + GOLD; option labels "Creator
  Silver"/"Creator Gold"/"Elite"; defaults mirror the new four-card config.
- `(panel)/users/page.tsx`: plan filter array + GOLD.
- `api/users/route.ts`: `PLANS` set + GOLD.
- No Prisma/service-role pattern changes.

## 8. Env & secrets rollout

1. Local: write new plan/offer ids into `.env.local` after creation; delete stale
   `RAZORPAY_PLAN_PRO_*`, `RAZORPAY_PLAN_ELITE_*`, `RAZORPAY_OFFER_PRO_INTRO`,
   `RAZORPAY_OFFER_ELITE_INTRO` entries.
2. Vercel: `npm i -g vercel` (done) → `vercel login` (human approves prompt) →
   `vercel env ls` audit (compare against §9 Risk A: is `RAZORPAY_KEY_ID` test or
   live? any live subscribers?) → add every `RAZORPAY_*` var to Production → remove
   obsolete ones → confirm webhook secret presence (503 path).
3. `.env.example` updated in the same change as the catalog rename.
4. Doppler adoption is explicitly out of scope (noted as a future free-tier option).

## 9. Risks & guards

- **Risk A — live subscribers on old plans (PROD).** If Production keys are LIVE mode
  with active subscriptions on old plan ids, dropping those ids from the catalog makes
  webhook events for them "unconfigured plan" → rejected, never activating. Guard:
  during the Vercel audit, list live subscriptions; if any exist on old plan ids, keep
  those ids in the catalog as legacy aliases mapping to PRO (no checkout uses them)
  instead of deleting them, and do not delete the Razorpay plans.
- **Risk B — CHECK constraint names.** Postgres default names (`User_plan_check`,
  `User_pendingPlanId_check`) must be confirmed from `pg_constraint` before writing
  the migration; the migration drops and re-adds both with `GOLD` included, and is
  applied via Supabase SQL editor/MCP (never schema-sync tooling).
- **Risk C — stored `pricing_config` AppSetting row** may override new defaults;
  checked at build, reset from admin panel if stale.
- **Risk D — checkout.js blocked by adblock**: fallback to hosted redirect keeps the
  purchase path alive.
- **Risk E — offer misuse**: offers are dashboard objects; per-customer redemption
  limit must be verified in the dashboard (current offer has global `COUNT 1`).
- OneDrive `.next` EINVAL: production build runs in
  `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck` (established practice).

## 10. Verification (completion gate — no exceptions)

1. Unit: entitlements/plan-presentation/pricing tests updated for GOLD + Elite 100.
2. `npm run typecheck`, `npm run lint`, `npm run verify:css`,
   `npm run verify:illustrations`, `npm run verify:tokens`.
3. `npm run test:visual` — pass with **zero** baseline updates (UI additions are
   content-level inside existing classes; if a diff appears, fix code, never
   baselines). `test:visual:update` is forbidden.
4. Production build in the temp copy.
5. Live E2E (test mode): fresh test account → billing page shows 4 cards + yearly
   toggle (monthly/yearly prices 399/3990, 799/7990) → buy Silver monthly via modal →
   test payment (`success@razorpay`) → verify route → DB `plan=PRO, planStatus=ACTIVE`,
   quota 20, pending cleared → buy Gold → `GOLD/ACTIVE`, quota 60 → Razorpay dashboard
   shows first charge at **₹99** (offer applied) → Elite card shows invite note only.
6. Report: any pre-existing `ELITE` rows, plan counts before/after, catalog contents
   after env sync.

## 11. Out of scope

- Doppler, New Relic paid tiers, marketing/legal/studio/office cost lines (business
  planning, not code).
- Changing `role`/creator-onboarding flow, annual intro offers, Elite self-serve
  checkout, refunds UI, plan proration.
- Git commits of implementation code without explicit instruction; the spec file
  itself is committed with the design.
