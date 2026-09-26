# Billing API Reference

## Overview

All billing API routes are server-side, require authentication (where applicable),
and derive their data from the database. The client never sends trusted values
for plan, amount, subscription_id, or quota.

## Endpoints

### POST `/api/billing/checkout`

Initiate a subscription checkout.

#### Request

```
POST /api/billing/checkout
Content-Type: application/json
Authorization: Bearer <session_token>

{
  "planId": "PRO",        // Required: "PRO" | "ELITE"
  "cycle": "monthly"    // Optional: "monthly" | "annual" (default: "monthly")
}
```

#### Response — Success (200)

```json
{
  "checkoutUrl": "https://rzp.io/l/xxxxx",
  "subscriptionId": "sub_XXXXXXXX",  // Present when using server-side creation
  "pendingPlanId": "PRO"
}
```

The `checkoutUrl` redirects the user to Razorpay's hosted payment page for
the subscription. The subscription is stored in `pendingSubscriptionId` on
the User row until the webhook confirms activation.

#### Response — Already Subscribed (409)

```json
{
  "error": {
    "code": "ALREADY_SUBSCRIBED",
    "message": "You are already on this plan"
  }
}
```

#### Response — Checkout in Progress (409)

```json
{
  "error": {
    "code": "CHECKOUT_IN_PROGRESS",
    "message": "A subscription is already being set up. Please wait for confirmation."
  }
}
```

#### Response — Rate Limited (429)

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many checkout attempts"
  }
}
```
Includes `Retry-After` header.

#### Security Properties

- Rate limited: 3/min per IP + 3/min per user
- Plan resolved server-side from catalog (client cannot influence amount)
- Idempotency key sent to Razorpay (`X-Razorpay-Idempotency-Key`)
- Duplicate checkout prevented via `pendingSubscriptionId` check

---

### POST `/api/billing/cancel`

Cancel an active subscription.

#### Request

```
POST /api/billing/cancel
Content-Type: application/json
Authorization: Bearer <session_token>

{
  "cancelAtPeriodEnd": true   // Optional, default: true
}
```

- `true`: Subscription remains active until the current billing period ends,
  then expires. User keeps access until then.
- `false`: Subscription is cancelled immediately, access revoked on next
  webhook processing.

#### Response — Success (200)

```json
{
  "ok": true,
  "message": "Subscription will be cancelled at the end of the current billing period",
  "effectiveAt": "2026-10-15T00:00:00Z"
}
```

`effectiveAt` is `planRenewsAt` when `cancelAtPeriodEnd: true`, or `now()`
when `cancelAtPeriodEnd: false`.

#### Response — No Active Subscription (404)

```json
{
  "error": {
    "code": "NO_ACTIVE_SUBSCRIPTION",
    "message": "You do not have an active subscription to cancel"
  }
}
```

#### Security Properties

- Rate limited: 5/hour per IP + 5/hour per user
- User must own the subscription (verified via `planRef`)
- Idempotency key sent to Razorpay
- Security event logged

---

### POST `/api/billing/plan-change`

Change the plan of an active subscription (upgrade or downgrade).

#### Request

```
POST /api/billing/plan-change
Content-Type: application/json
Authorization: Bearer <session_token>

{
  "toPlanId": "ELITE"
}
```

#### Response — Success (200)

```json
{
  "ok": true,
  "message": "Plan change to ELITE initiated",
  "effectiveAt": "2026-10-15T00:00:00Z",
  "newPlan": "ELITE"
}
```

`effectiveAt` is the next billing date. The plan change takes effect via
webhook on the next billing cycle.

#### Response — Already on Plan (400)

```json
{
  "error": {
    "code": "SAME_PLAN",
    "message": "You are already on this plan"
  }
}
```

#### Security Properties

- Rate limited: 3/hour per IP + 3/hour per user
- Target plan resolved server-side from catalog
- User must have active subscription (`planRef` verified)
- Idempotency key sent to Razorpay
- The actual plan change is confirmed only via webhook

---

### GET `/api/billing/status`

Fetch the current subscription status.

#### Request

```
GET /api/billing/status
Authorization: Bearer <session_token>
```

#### Response — Success (200)

```json
{
  "plan": "PRO",
  "status": "ACTIVE",
  "startedAt": "2026-09-15T00:00:00Z",
  "renewsAt": "2026-10-15T00:00:00Z",
  "providerRef": "sub_XXXXXXXX",
  "entitlements": {
    "videoLimit": 20,
    "maxResolution": "1080p",
    "analytics": true,
    "priorityModeration": true,
    "verifiedBadge": true
  },
  "quota": {
    "used": 3,
    "limit": 20,
    "remaining": 17
  },
  "pendingCheckout": null
}
```

When a checkout is in progress:

```json
{
  "pendingCheckout": {
    "planId": "PRO",
    "since": "2026-09-20T14:30:00Z"
  }
}
```

#### Security Properties

- Rate limited: 30/min per IP
- All data derived from the database (no client trust)
- Stale pending checkouts (>24h) are cleaned up automatically
- A pending checkout whose subscription is already cancelled/completed/expired at
  Razorpay is cleared on the next `POST /api/billing/checkout` instead of blocking for 24h
- `status` is read from `User."planStatus"` — only changed by webhook

---

### POST `/api/webhooks/razorpay`

Razorpay webhook endpoint. Called by Razorpay's event delivery system.

#### Request

```
POST /api/webhooks/razorpay
Content-Type: application/json
X-Razorpay-Signature: <hmac-sha256-signature>
```

The signature is HMAC-SHA256 of the raw request body, verified against
`RAZORPAY_WEBHOOK_SECRET`.

#### Response — Success (200)

```json
{
  "ok": true
}
```

```json
{
  "ok": true,
  "duplicate": true
}
```

```json
{
  "ok": true,
  "ignored": "invoice.something"
}
```

```json
{
  "ok": true,
  "rejected": "amount_mismatch"
}
```

```json
{
  "ok": true,
  "unresolved": true
}
```

#### Response — Unauthorized (401)

Returned when the HMAC signature doesn't match or the secret is unset (503).

```json
{
  "error": "Invalid signature"
}
```

#### Response — Server Error (500)

Returned when processing fails (e.g., database error). Razorpay will retry.

#### Security Properties

- HMAC verification over raw body (timing-safe compare)
- Fail-closed without secret (503)
- Idempotency via unique index on `(source, provider_event_id)`
- Amount/currency validation against server catalog
- Plan validation (unconfigured plans rejected)
- User resolution via `planRef` (primary) or `notes.getnayi_user_id` (fallback)
- State machine validation (impossible transitions → 500 → retry)
- Never logs raw payloads or signatures
