# Payment Architecture

## Provider

**Razorpay** (India). Chosen for UPI AutoPay and eMandate support, which is how Indian
creators actually pay for subscriptions.

There was **no payment integration of any kind** before this work — no gateway SDK, no
order/payment tables, no payment env vars. `AGENTS.md` and `PRODUCT.md` both stated
"no payments in Phase 1". This is a greenfield build.

## Product choice: Subscription Links, not Payment Links

Razorpay Payment Links are **one-time**. Using them for a subscription would mean
re-billing every creator manually every month and silently churning when that was missed.

Razorpay **Subscription Links** authorise a UPI mandate once and auto-debit monthly.
The creator confirms once with a UPI PIN; subsequent months need no re-authentication
because the plan amount is well under the ₹15,000 frictionless-debit threshold.

Both Plans and Subscription Links are created in the Razorpay dashboard, so the first
cohort of paying creators needs **zero payment code**.

## Flow

```
Creator → /settings/billing → "Upgrade to Pro"
   ↓  (static Subscription Link URL from RAZORPAY_LINK_PRO)
Razorpay hosted page → UPI mandate + payment
   ↓
Razorpay → POST /api/webhooks/razorpay
   ↓  HMAC over raw body · timingSafeEqual · event-id dedupe
Validate: configured plan id · amount · currency · resolvable user
   ↓
apply_plan_event()  ← single transaction
   ├─ validate transition (plan_status_next)
   ├─ update User.plan / planStatus / planRenewsAt / planRef
   └─ append PlanEvent (audit)
   ↓
Entitlements change immediately (read from User on every request)
```

Access is **never** granted from a redirect, a query parameter, client state, or a
payment-page return URL. Only a verified webhook (or an admin grant) changes a plan.

## Configuration

Server-side only. None of these are `NEXT_PUBLIC_`.

| Variable | Purpose |
|---|---|
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signing secret. Route returns 503 if unset. |
| `RAZORPAY_PLAN_PRO_MONTHLY` | Razorpay plan id granting `PRO` |
| `RAZORPAY_PLAN_ELITE_MONTHLY` | Razorpay plan id granting `ELITE` |
| `RAZORPAY_LINK_PRO` | Subscription Link URL for Pro |
| `RAZORPAY_LINK_ELITE` | Subscription Link URL for Elite |

A plan id absent from the catalog is simply **not purchasable**, and webhooks for it are
rejected. There is no fallback guess.

Amounts are hardcoded in `razorpayPlanCatalog()` (`PRO` 9900 paise = the ₹99 launch price, `ELITE` 99900 paise)
so the expected value is ours, not the payload's. **If you change a price in the Razorpay
dashboard you must change it here too**, or every renewal webhook will be rejected as an
amount mismatch. That is the intended failure direction — a loud rejection rather than
silent mispricing.

## Prices

| Plan | Standard | Launch |
|---|---|---|
| Creator Pro | ₹399/month | ₹99/month |
| Elite | invite-only | — |

The ₹99 launch price is **loss-leading against Bunny Stream delivery bandwidth**. A single
popular video can deliver more bandwidth in a month than ₹99 covers. The video cap is what
protects the margin; if you raise the cap without re-pricing, you are paying creators to
publish. Model this against the real Bunny invoice before promoting the launch price
broadly.

## Manual activation (first ~100 Pros)

Until volume justifies webhook automation, an admin can grant a plan directly.

- `POST /api/users` in the admin app, body `{ id, plan, reason }`
- Reason is **mandatory** (min 3 characters) and stored
- Routed through `apply_plan_event()` as `MANUAL_GRANT` / `MANUAL_REVOKE`
- Audit-logged with before/after and the admin's id
- Rate-limited by `ADMIN_API` (20/min)

There is no hidden permanent grant: every manual entitlement is traceable in `PlanEvent`
with an actor.

## Refunds and chargebacks

| Situation | Status | Access |
|---|---|---|
| Refund issued | `REFUNDED` | Entitlements fall back to FREE immediately, because only `ACTIVE` grants paid features |
| Chargeback | `CHARGEBACK` | Same; plus a fraud signal in `PlanEvent` for review |
| Cancellation at period end | `CANCELLED` | Access continues until `planRenewsAt`, then reconciliation expires it |
| Payment failure | `PAST_DUE` | Falls back to FREE; 2-day grace before reconciliation expires the row |

**Policy decision still needed:** whether a refund should revoke access immediately or run
to period end. The current implementation revokes immediately (the safe default). If you
prefer access-until-period-end, that is a change to `ENTITLED_STATUSES` and needs a
documented refund policy to match.

## Failure matrix

| Failure | State | Recovery | User sees |
|---|---|---|---|
| Payment succeeds, webhook lost | unchanged | 6-hourly reconciliation expires/keeps consistent; operator sees `unresolvedWebhooks` | Pro delayed → contact support |
| Duplicate webhook | no second effect | idempotent by event id | nothing |
| Webhook out of order | newer state preserved | state machine refuses backwards moves | nothing |
| Provider outage | no change | Razorpay retries; reconciliation backstops | payment pending |
| DB error mid-activation | transaction rolls back | 500 → Razorpay retries | retry message |
| Admin grants wrongly | `PlanEvent` + `admin_audit_log` | revoke via the same admin flow | — |

## What is deliberately absent

- No card data, ever. Razorpay holds all payment instruments; nothing sensitive touches
  our servers or database.
- No in-app checkout, cart, or logistics. Getnayi is a discovery layer above Amazon,
  Flipkart and D2C stores.
- No affiliate rev-share yet. Every outbound product tap already flows through one
  chokepoint (`decorate()` in `src/app/api/r/affiliate/route.ts`), so injecting our own
  affiliate tags later is a small change in one file — but no affiliate provider is
  onboarded, so platform commission is currently ₹0.
