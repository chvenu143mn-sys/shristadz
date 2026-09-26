# Razorpay Webhook Lifecycle & Event Mapping

## Webhook Configuration

The webhook endpoint is `POST /api/webhooks/razorpay`, configured in the Razorpay
Dashboard under **Settings → Webhooks**.

### Subscribed Events

| Event | When It Fires | Internal Transition | Status Change |
|---|---|---|---|
| `subscription.created` | Subscription object created in Razorpay | No transition (pending) | — |
| `subscription.activated` | First payment collected, subscription active | ACTIVATED | ACTIVE |
| `subscription.charged` | Recurring payment collected | RENEWED | ACTIVE |
| `subscription.halted` | Payment failed, subscription paused | PAST_DUE | PAST_DUE |
| `subscription.cancelled` | Subscription cancelled (user or expiry) | CANCELLED | CANCELLED |
| `subscription.completed` | All billing cycles completed | EXPIRED | EXPIRED |
| `subscription.paused` | User paused subscription | PAUSED (not yet mapped) | ACTIVE → PAUSED |
| `subscription.resumed` | User resumed subscription | RESUMED (not yet mapped) | PAUSED → ACTIVE |
| `subscription.updated` | Plan changed or details updated | PLAN_CHANGED | Plan change pending |
| `payment.failed` | A charge attempt failed | PAST_DUE | ACTIVE → PAST_DUE |
| `payment.captured` | A charge was captured | No state change | (no-op) |
| `refund.created` | Refund initiated | REFUNDED | Any → REFUNDED |
| `refund.processed` | Refund completed | EXPIRED | REFUNDED → EXPIRED |

### Not Yet Mapped Events

| Event | Reason | Action |
|---|---|---|
| `subscription.paused` | Pause state not in `PlanStatus` enum | Log, no transition |
| `subscription.resumed` | Resumption not in `PlanStatus` enum | Log, no transition |
| `chargeback` | Requires dispute object | Log for manual review |

These events are received but ignored by the state machine. They are logged
to `webhook_events` for audit purposes but do not change `User.planStatus`.

## Idempotency & Ordering

### Duplicate Events

Razorpay redelivers events if the endpoint returns a non-2xx status. The
`webhook_events` table has a unique index on `(source, provider_event_id)`:

```sql
CREATE UNIQUE INDEX webhook_events_provider_event_id_idx
ON webhook_events (source, provider_event_id);
```

The first request succeeds. A redelivery with the same `x-razorpay-event-id`
hits the unique constraint, returns the existing record, and the response is:

```json
{ "ok": true, "duplicate": true }
```

### Out-of-Order Events

Razorpay does not guarantee delivery order. The state machine in
`apply_plan_event()` validates every transition via `plan_status_next()`.
An impossible transition (e.g., EXPIRED → ACTIVE without a new
subscription) raises an exception, the transaction rolls back, and the
webhook returns 500 — causing Razorpay to retry.

**Key design decision:** Out-of-order events return 500, not 200. This
forces Razorpay to retry. By the time the retried event arrives, the earlier
event will have been processed, and the transition will be valid.

Example:
```
Time 1: webhook receives subscription.charged (RENEWED) but user state is NONE
        → apply_plan_event raises: NONE → ACTIVE is valid (skipping CREATED)
        → Wait, that's wrong. Let me reconsider.

Actually: NONE → ACTIVE (ACTIVATED) is valid
          ACTIVE → EXPIRED (somehow via charged? No, charged → ACTIVE/RENEWED)

The real scenario: subscription.charged arrives before subscription.activated
  1. charged → RENEWED, but state is NONE → rejected (NONE → ACTIVE is
     not a valid RENEWED transition... actually RENEWED keeps ACTIVE)

Clarification: RENEWED means "already ACTIVE, new cycle". If the current
status is NONE, that's an impossible transition. The event returns 500,
Razorpay retries, and by then subscription.activated has processed.
```

### Replay Attacks

A replay attack requires HMAC forgery, which is computationally infeasible
without the webhook secret. The idempotency guard provides defense-in-depth:
even if an attacker could forge an HMAC, they cannot replay an already-
processed event.

## Security Properties

### 1. Signature Verification

```ts
const expected = createHmac("sha256", secret).update(raw, "utf8").digest("hex");
if (!safeEqualHex(signature, expected)) return 401;
```

The body is read via `request.text()` **before** JSON parsing, because
JSON re-serialization changes byte order and would break the HMAC.

### 2. Amount Validation

Every payment-bearing event is checked against the server-side catalog:

```ts
const acceptedAmounts = [config.amountPaise, config.introAmountPaise].filter(
  (v): v is number => typeof v === "number"
);
if (amount === null || !acceptedAmounts.includes(amount) || currency !== config.currency) {
  return { ok: true, rejected: "amount_mismatch" };
}
```

`acceptedAmounts` is the standard price plus, when one is configured, the
introductory first-cycle price — nothing else is ever accepted, and both values
come from the catalog, never the payload.

### 3. User Resolution

Two-step resolution (never trust notes alone):

1. **Primary:** `find_user_by_plan_ref(subscriptionId)` — matches the
   `sub_XXX` id stored on `User.planRef`
2. **Fallback:** `subscription.notes.getnayi_user_id` — only used if the
   primary lookup fails, and logged for visibility

If neither resolves, the event is marked unresolved and no activation
occurs. The webhook returns 200 with `unresolved: true` so Razorpay does
not retry infinitely.

### 4. Plan Validation

The plan is derived from the Razorpay `subscription.plan_id` via
`configForPlan()`, which looks up the **server-side catalog**. An unknown
plan id is **rejected**, never activated:

```ts
const config = configForPlan(subscription.plan_id);
if (!config) return { kind: "reject", reason: "unconfigured plan" };
```

## Event Processing Flow

```
                     ┌─────────────────────┐
                     │  Razorpay → POST     │
                     │  /api/webhooks/razorpay │
                     └──────────┬──────────┘
                                │
                                ▼
                     ┌─────────────────────┐
                     │  Verify HMAC        │
                     │  (timingSafeEqual)  │
                     └──────────┬──────────┘
                                │
                    401 if     │ HMAC invalid
                    signature   │ HMAC valid
                    mismatch    ▼
                                │
                                ▼
                     ┌─────────────────────┐
                     │  claimProviderEvent│
                     │  (dedupe)           │
                     └──────────┬──────────┘
                                │
                     200 if    │ duplicate
                     skipped   │ first time
                                ▼
                     ┌─────────────────────┐
                     │  Parse event body   │
                     │  (event, payload)   │
                     └──────────┬──────────┘
                                │
                                ▼
                     ┌─────────────────────┐
                     │  transitionFor()    │
                     │  (plan lookup +    │
                     │   transition check)│
                     └──────────┬──────────┘
                                │
                    200 if    │ reject/ignore
                    rejected  │ validated
                                ▼
                     ┌─────────────────────┐
                     │  Amount validation  │
                     └──────────┬──────────┘
                                │
                    200 if    │ mismatch
                    rejected  │ valid
                                ▼
                     ┌─────────────────────┐
                     │  find_user_by_plan_ref│
                     │  (notes.userId fallback)│
                     └──────────┬──────────┘
                                │
                    200 if    │ resolved
                    unresolved│ user found
                                ▼
                     ┌─────────────────────┐
                     │  applyPlanEvent()   │
                     │  (atomic tx)       │
                     └──────────┬──────────┘
                                │
                                ▼
                     ┌─────────────────────┐
                     │  settleProviderEvent│
                     │  (mark processed)   │
                     └──────────┬──────────┘
                                │
                                ▼
                     ┌─────────────────────┐
                     │  200 OK             │
                     │  { ok: true }       │
                     └─────────────────────┘
```

## Pending Subscription Cleanup

Any applied webhook event for that subscription clears the pending columns on
`User` — not just activation:

```sql
UPDATE "User"
SET "pendingSubscriptionId" = NULL,
    "pendingPlanId" = NULL,
    "pendingSinceAt" = NULL
WHERE id = :userId
  AND "pendingSubscriptionId" = :subscriptionId;
```

This runs inside the webhook handler, after `applyPlanEvent()` succeeds. Only
clearing on `ACTIVATED` left the guard stuck for `cancelled`, `halted`,
`completed` and refund outcomes, locking the customer out of checkout.

Two other paths clear it:

- **Checkout reconciliation** — `POST /api/billing/checkout` fetches the stored
  subscription before refusing a duplicate; if it is already
  `cancelled` / `completed` / `expired` / `failed` the row is dropped and the
  checkout proceeds. Fails closed: an unreachable API or missing credentials keep
  the block in place. Abandoned payment pages also carry `expire_by = now + 30min`
  so they become unpayable instead of staying `created` forever.
- **Stale cleanup** — a cron job (`reconcile_subscriptions()`) also cleans up
  pending records older than 24 hours.
