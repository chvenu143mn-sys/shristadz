# Razorpay Subscriptions API — Research Findings

## Source
Official Razorpay documentation: https://razorpay.com/docs/api/subscriptions/
Last updated: 2026-09-23

## Overview

Razorpay Subscriptions allow merchants to collect recurring payments. A **subscription**
is a recurring payment agreement created on top of a **plan**. Plans define the item,
pricing, and billing cycle.

## Key Concepts

| Concept | Description |
|---|---|
| **Plan** | Defines what the customer pays (amount, currency, interval). Created in dashboard or via API. Identified by `plan_XXXXXXXX`. |
| **Subscription** | An instance of a plan tied to a customer. Identified by `sub_XXXXXXXX`. |
| **Subscription Link** | A hosted payment page for a plan — one-time checkout to the subscription. Identified by `rzp.io/l/...` short links. |
| **Customer** | A Razorpay entity representing the payer. Identified by `cust_XXXXXXXX`. Required for server-side checkout. |
| **Payment** | An individual charge attempt. Identified by `pay_XXXXXXXX`. |

## API Endpoints (Server-side)

All subscription APIs require **authentication via API key** (Basic Auth with key as username,
empty password). Test mode uses `rzp_test_*` keys; live mode uses `rzp_live_*`.

### 1. Create a Customer
```
POST https://api.razorpay.com/v1/customers
```
**Request body:**
```json
{
  "name": "Creator Name",
  "email": "creator@example.com",
  "contact": "+919999999999"
}
```
**Response:** `{ "id": "cust_XXXXXXXX", "entity": "customer", ... }`

### 2. Create a Plan (if not using dashboard-created plans)
```
POST https://api.razorpay.com/v1/plans
```
**Request body:**
```json
{
  "period": "monthly",
  "interval": 1,
  "item": {
    "id": "item_XXXXXXXX",
    "name": "Creator Pro",
    "amount": 39900,
    "currency": "INR",
    "description": "20 videos/month, 1080p, analytics"
  }
}
```
**Response:** `{ "id": "plan_XXXXXXXX", "entity": "plan", ... }`

### 3. Create a Subscription
```
POST https://api.razorpay.com/v1/subscriptions
```
**Request body:**
```json
{
  "plan_id": "plan_XXXXXXXX",
  "customer_id": "cust_XXXXXXXX",
  "total_count": 12,
  "customer_details": {
    "name": "Creator Name",
    "email": "creator@example.com",
    "contact": "+919999999999"
  },
  "notes": {
    "user_id": "<getnayi_user_id>"
  },
  "notify": true
}
```
- `total_count`: Number of cycles. For ongoing subscriptions, omit (or set high).
- `notify`: `true` sends a confirmation SMS/email.
- `notes`: Custom metadata (max 5 keys, 500 chars each). Use `user_id` for identity binding.

**Response:** `{ "id": "sub_XXXXXXXX", "entity": "subscription", "status": "created", ... }`

### 4. Subscription Checkout (Hosted Page)
Two options:
- **Checkout Link**: Use a pre-created Subscription Link from the dashboard (what currently exists).
- **Checkout Session**: Create a checkout session via API for more control.

#### Checkout Session API
```
POST https://api.razorpay.com/v1/checkout/subscriptions/<subscription_id>/verify
```
Or use the **Checkout API**:
```
POST https://api.razorpay.com/v1/checkout
```

For server-side initiation with hosted page, the flow is:
1. Create customer
2. Create subscription (with `notify: true`)
3. Get the `short_url` from the subscription response → redirect user
4. Webhook fires on payment completion

### 5. Cancel a Subscription
```
POST https://api.razorpay.com/v1/subscriptions/<subscription_id>/cancel
```
**Query params:**
- `cancel_at_cycle_end=1` — cancel at period end (no proration, keeps access until then)
- `cancel_at_cycle_end=0` (default) — cancel immediately

**Response:** `{ "id": "sub_XXXXXXXX", "status": "cancelled" }`

### 6. Update a Subscription (Plan Change)
```
POST https://api.razorpay.com/v1/subscriptions/<subscription_id>
```
**Request body:**
```json
{
  "plan_id": "plan_NEW_PLAN_ID",
  "customer_details": { ... },
  "notes": { ... }
}
```
This changes the plan going forward. Proration is handled by Razorpay.

### 7. Fetch a Subscription
```
GET https://api.razorpay.com/v1/subscriptions/<subscription_id>
```
Returns current status, plan, customer, next charging date, etc.

## Webhook Events

Subscribed events (must be selected in dashboard):

| Event | Description | When |
|---|---|---|
| `subscription.created` | Subscription was created | New subscription, status = `created` |
| `subscription.activated` | Subscription activated after first payment | First successful charge |
| `subscription.charged` | Renewal payment was collected | Automatic monthly |
| `subscription.halted` | Subscription paused due to payment failure | Payment failed, retry in progress |
| `subscription.cancelled` | Subscription was cancelled | User cancelled |
| `subscription.completed` | Subscription completed all cycles | End of term, not renewed |
| `subscription.paused` | Subscription paused by user | Manual pause |
| `subscription.resumed` | Subscription resumed after pause | Manual resume |
| `subscription.updated` | Subscription details or plan changed | Any update |
| `payment.failed` | Payment failed | Any charge that fails |
| `payment.captured` | Payment captured | Successful charge |
| `refund.created` | Refund initiated | Refund requested |
| `refund.processed` | Refund completed | Refund completed |

## Subscription States

| Status | Description |
|---|---|
| `created` | Subscription created, awaiting first payment |
| `authenticated` | Customer authenticated but payment not yet confirmed |
| `activated` | First payment successful, subscription active |
| `charged` | Renewal payment successful |
| `halted` | Payment failed, subscription paused |
| `cancelled` | Subscription cancelled (user or admin) |
| `completed` | All cycles completed |
| `paused` | Manually paused by user |
| `resumed` | Resumed from pause |

## Authentication

- **API Key**: HTTP Basic Auth — `api_key:` as username, empty password
- Test keys start with `rzp_test_`, live keys with `rzp_live_`
- **Webhook signature**: HMAC-SHA256 of the raw body, verified using `x-razorpay-signature` header

## Idempotency

Razorpay supports idempotency via the `X-Razorpay-Idempotency-Key` header on POST requests.
If the same key is used within 24 hours, the request returns the same result without duplicate effects.

**Note:** The idempotency key is valid for 24 hours. For subscription creation, this prevents
duplicate subscriptions on retry/double-click.

## Current Implementation Gap

The existing codebase uses **Subscription Links** — pre-created hosted payment pages
identified by short URLs (`RAZORPAY_LINK_PRO`, `RAZORPAY_LINK_ELITE`). This approach:

**Pros:**
- Zero code for first cohort of paying creators
- Hosted page handles all payment flows (UPI mandate, retries, etc.)

**Cons:**
- No server-side control over subscription creation
- Cannot pass `notes.userId` for identity binding at subscription creation time
- No idempotency keys on checkout
- No way to handle concurrency (double-click creates duplicate subscriptions)
- Cannot programmatically cancel or update subscriptions
- Cannot create subscription checkout sessions server-side

## Recommendation

Migrate to server-side **Subscription Checkout API** for full control:

1. Create a customer in Razorpay (cached per user to avoid duplicates)
2. Create a subscription via API with `notes: { userId }` for identity binding
3. Use idempotency keys to prevent duplicates
4. Redirect to the subscription's `short_url` for payment
5. Verify the payment signature server-side (if using Checkout SDK)
6. Implement server-side cancel/upgrade endpoints
7. Webhook remains the source of truth for state changes