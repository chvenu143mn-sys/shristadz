# Subscription State Machine & Idempotency Design

## Overview

This document defines the server-side state machine for creator subscriptions,
including idempotency guarantees for checkout, webhook processing, and plan changes.

## Core Principle

The database (`apply_plan_event()`) is the **single source of truth** for plan
transitions. Every state change — whether from a webhook, admin action, or cron job —
flows through this validated, audited transaction.

## State Machine

```
                    ┌────────────────────────────────────────┐
                    │                                        │
                    ▼                                        │
             ┌───────────┐                                  │
             │   NONE    │ ────────► ┌──────────┐            │
             │ (no plan) │           │  ACTIVE  │            │
             └───────────┘           └──────────┘            │
                   │                   │    │  │              │
                   │ activation        │    │  │ renewal      │
                   ▼                   │    │  │ (30 days)    │
         ┌───────────────────┐         │    │  ▼              │
         │ subscription.wait │ ◄───────│    │┌──────────┐     │
         │     (pending)     │         │    ││ PAST_DUE │     │
         └───────────────────┘         │    │└──────────┘     │
                                       │    │  │  │           │
                          failure ◄────┘    │  │  │ recovery  │
                               │            │  │  ▼           │
                               │            │  │┌──────────┐  │
                               │            │  ││ CANCELLED│  │
                               │            │  │└──────────┘  │
                               │            │  │              │
                               │            │  │ period end  │
                               │            │  ▼              │
                               │            │┌─────────┐      │
                               │            ││ EXPIRED │      │
                               │            │└─────────┘      │
                               │                               │
                               │    refund ◄───────────────────┘
                               │      │
                               │      ▼
                               │   ┌──────────┐
                               └──►│ REFUNDED  │
                                   └──────────┘
                                       │
                                       │ dispute
                                       ▼
                                   ┌────────────┐
                                   │ CHARGEBACK │
                                   └────────────┘
```

### State Descriptions

| State | Meaning | Access | Recovery Path |
|---|---|---|---|
| `NONE` | No subscription | Free plan | Subscribe |
| `ACTIVE` | Paying subscriber | Paid entitlements | Renewal via `subscription.charged` |
| `PAST_DUE` | Payment failed, retrying | FREE entitlements | Recovery via `subscription.activated` or `subscription.charged` |
| `CANCELLED` | User cancelled | FREE entitlements | Resubscribe |
| `EXPIRED` | Period ended, not renewed | FREE entitlements | Resubscribe |
| `REFUNDED` | Payment refunded | FREE entitlements | Resubscribe |
| `CHARGEBACK` | Disputed/chargeback | FREE entitlements | Resubscribe after dispute resolved |

### Valid Transitions

```
NONE       → ACTIVE    (subscription.activated or admin grant)
NONE       → PAST_DUE  (first charge fails, then subscription.halted)
ACTIVE     → PAST_DUE  (subscription.halted, payment.failed)
ACTIVE     → CANCELLED (subscription.cancelled)
ACTIVE     → EXPIRED   (subscription.completed, reconciliation)
PAST_DUE   → ACTIVE    (subscription.activated, subscription.charged)
PAST_DUE   → EXPIRED   (subscription.completed, reconciliation)
PAST_DUE   → CANCELLED (subscription.cancelled)
PAST_DUE   → REFUNDED  (refund.created, refund.processed)
PAST_DUE   → CHARGEBACK (chargeback)
CANCELLED  → EXPIRED   (subscription.completed, reconciliation)
CANCELLED  → ACTIVE    (new subscription.activated)
EXPIRED    → ACTIVE    (new subscription.activated)
EXPIRED    → REFUNDED  (refund inside the window after the plan completed)
REFUNDED   → EXPIRED   (reconciliation)
REFUNDED   → ACTIVE    (new subscription.activated)
CHARGEBACK → EXPIRED   (reconciliation)
CHARGEBACK → ACTIVE    (new subscription.activated)
```

All other transitions are **rejected** by `plan_status_next()`. They throw and
the transaction rolls back. The webhook handler records the rejection for
reconciliation visibility.

`subscription.cancelled` only moves to `CANCELLED` once `cancel_at` has passed.
Razorpay fires that event the moment the customer *requests* a cancel at cycle
end, with `cancel_at` in the future — access must survive until then, and
`reconcile_subscriptions` expires them when the paid period lapses.

`plan_status_next()` is the contract this table describes, and
`src/lib/subscriptions/plan-status-transitions.test.ts` fails if the SQL and
this document ever drift apart.

## Idempotency Guarantees

### 1. Webhook Processing (`claimProviderEvent`)

**Problem:** Razorpay redelivers webhook events. A duplicate event must not
trigger duplicate side effects.

**Solution:**
```sql
CREATE TABLE webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  provider_event_id text NOT NULL,
  payload jsonb,
  resolved boolean DEFAULT false,
  error_message text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (source, provider_event_id)
);
```

- The unique index on `(source, provider_event_id)` makes the claim insert atomic.
- The first request gets `claimed = true`; concurrent duplicates get `23505` and return `false`.
- Duplicates return `200 { ok: true, duplicate: true }` with zero business effects.

**Implementation:** `claimProviderEvent()` in `src/lib/subscriptions.ts`

### 2. Checkout Creation (API idempotency key)

**Problem:** A user double-clicks the "Upgrade" button, or opens multiple tabs.
This could create multiple Razorpay subscriptions.

**Solution:**
1. **Server-side pre-check:** Before calling Razorpay, check if the user already has
   an `ACTIVE` or `PAST_DUE` subscription. If so, return the existing checkout URL
   or reject with 409.
2. **Razorpay idempotency key:** Pass `X-Razorpay-Idempotency-Key` header on the
   API call. Use a deterministic key: `getnayi_sub_{userId}_{planId}_{cycle}`.
   This ensures that even if the pre-check misses (race window), Razorpay itself
   deduplicates.
3. **Rate limiting:** `checkout` rate limit (e.g., 3 per minute per user) prevents
   flooding.

**Implementation:** `/api/billing/checkout` route

### 3. Plan Changes

**Problem:** A user clicks "Change Plan" multiple times rapidly.

**Solution:** Same as checkout — idempotency key on the Razorpay update API call,
plus a pre-check for existing plan changes in progress.

### 4. Cancellations

**Problem:** Double-clicking "Cancel subscription."

**Solution:**
1. Pre-check: subscription must be `ACTIVE` or `PAST_DUE`
2. Razorpay idempotency key on the cancel API call
3. Rate limit: 5 cancellations per hour per user (generous, since cancellations are rare)

### 5. Webhook Out-of-Order / Replay

**Problem:** Razorpay may deliver events out of order (e.g., `subscription.charged`
arrives before `subscription.activated`).

**Solution:**
- `apply_plan_event()` validates transitions against the current state via
  `plan_status_next()`. An out-of-order event that would move the subscription
  backwards is rejected (returns 500 for retry).
- `planRenewsAt` only moves forward while `ACTIVE`:
  ```sql
  -- Renewal rolls forward, never backward:
  planRenewsAt = GREATEST(existing, now() + INTERVAL '30 days')
  ```
- The retry behavior: out-of-order events return 500, so Razorpay will retry with
  backoff. By the time it redelivers, the earlier event will have been processed.

## Race Condition Matrix

| Scenario | Defense | Outcome |
|---|---|---|
| Double-click checkout | Idempotency key + pre-check | Single subscription created |
| Multiple tabs checkout | Server-side `planRef` check | Second request gets 409 |
| Webhook redelivery | DB unique constraint | Duplicate acknowledged, no effect |
| Out-of-order webhook | State machine validation | Wrong order rejected, retried |
| Concurrent quota use | Row lock on `UsageCounter` | Exactly one succeeds per slot |
| Concurrent status change | `SELECT ... FOR UPDATE` | Serialized, last writer wins |
| Cancellation + webhook | `apply_plan_event` atomicity | No partial state |

## Implementation: Checkout API

```
POST /api/billing/checkout
{
  "planId": "PRO",
  "cycle": "monthly"
}
→
{
  "checkoutUrl": "https://rzp.io/l/..."
  "subscriptionId": "sub_XXX"  // Our record, not yet active
}
```

Steps:
1. Require auth (`getCurrentUser()`)
2. Rate limit (3/min per user)
3. Resolve plan from `razorpayPlanCatalog()` — ignore client amount
4. Check if user already has ACTIVE/PAST_DUE subscription → 409 if so
5. Resolve or create Razorpay customer (cached in DB)
6. POST to Razorpay `/v1/subscriptions` with:
   - `plan_id` from catalog
   - `notes.userId` = our user id
   - `X-Razorpay-Idempotency-Key` = deterministic hash
7. Store `subscriptionId` as pending (NOT `planRef` — that's set on webhook)
8. Return `short_url` for redirect

## Implementation: Cancellation API

```
POST /api/billing/cancel
{
  "cancelAtPeriodEnd": true
}
→
{
  "ok": true,
  "effectiveAt": "2026-10-15T00:00:00Z"
}
```

Steps:
1. Require auth
2. Rate limit (5/hour per user)
3. Fetch user's `planRef` — if null, return 404 (no subscription)
4. POST to Razorpay `/v1/subscriptions/<planRef>/cancel?cancel_at_cycle_end=1`
5. Idempotency key for safety
6. Return success — actual status change confirmed via webhook

## Implementation: Plan Change API

```
POST /api/billing/plan-change
{
  "toPlanId": "ELITE"
}
→
{
  "ok": true,
  "effectiveDate": "2026-10-15T00:00:00Z"
}
```

Steps:
1. Require auth
2. Rate limit (3/hour per user)
3. Validate `toPlanId` against `razorpayPlanCatalog()`
4. Must be upgrading (higher tier) — downgrades handled via cancel + resubscribe
5. POST to Razorpay `/v1/subscriptions/<planRef>` with new `plan_id`
6. Webhook fires on next cycle → `subscription.activated` with new plan
7. UI shows "Upgrade pending" until webhook confirms

## Pending State Tracking

For checkout and plan changes, we track the "pending" subscription before it's
activated by webhook:

```sql
-- Add to User table
ALTER TABLE "User" ADD COLUMN "pendingSubscriptionId" text;
ALTER TABLE "User" ADD COLUMN "pendingPlanId" text;
ALTER TABLE "User" ADD COLUMN "pendingSinceAt" timestamptz;
```

- Set on checkout/plan-change API call
- Cleared by webhook (`subscription.activated`) which moves it to `planRef`
- Used by pre-check to reject duplicate checkouts
- A cron reconciles stale pending records (older than 24h)