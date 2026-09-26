# Billing Architecture

## Overview

Getnayi's billing system uses Razorpay Subscriptions for recurring creator subscriptions.
This document defines the architecture, data flow, and source-of-truth mapping for all
billing-related state.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Main App (:3000)                            │
│                                                                     │
│  /settings/billing?intent=creator  ──►  /api/billing/checkout     │
│           │                                   │                      │
│           │ (props: plan, status, quota)     │ (server-side:         │
│           │                                 │  idempotency key,     │
│           │                                 │  notes.userId,        │
│           │                                 │  server-side plan)    │
│           ▼                                 ▼                      │
│  ┌──────────────────────┐      POST /v1/subscriptions (Razorpay)   │
│  │   BillingClient      │             │                           │
│  │  (Client Component)  │             │                           │
│  └──────────────────────┘             │                           │
│        │                              │                           │
│        │ (redirect)                   │                           │
│        ▼                              ▼                           │
│  Razorpay Hosted Page ──User pays──► Webhook                        │
│           │                           │                             │
│           │                           │ /api/webhooks/razorpay    │
│           │                           │  • HMAC verify              │
│           │                           │  • Idempotency              │
│           │                           │  • Amount/currency check    │
│           │                           │  • State machine            │
│           │                           │  • apply_plan_event()       │
│           │                           ▼                            │
│           │                    ┌─────────────────┐                │
│           │                    │  Postgres (SB)  │                │
│           │                    │  apply_plan_event│                │
│           │                    │  PlanEvent row  │                │
│           │                    │  User columns   │                │
│           │                    └─────────────────┘                │
│           │                           │                            │
│           │                           │                            │
│           │              (entitlements change immediately)          │
│           │                           │                            │
│           │                           ▼                            │
│           │                    /api/videos/...                        │
│           │                    gateVideoUpload()                      │
│           │                                                           │
└─────────────────────────────────────────────────────────────────────┘
```

## Source of Truth Mapping

There is exactly **one** source of truth per fact. Do not duplicate.

| Fact | Source | Not sourced from |
|---|---|---|
| Current plan | `User.plan` (DB) | Client state, URL params, React props |
| Plan status | `User."planStatus"` (DB) | Webhook payload alone, return URL |
| Renewal date | `User."planRenewsAt"` (DB) | Client calculation, payment page |
| Provider subscription id | `User."planRef"` (DB) | Razorpay webhook payload `subscription.id` |
| User identity (from webhook) | `find_user_by_plan_ref(planRef)` | `subscription.notes.userId` (fallback only) |
| Plan amount/currency | `razorpayPlanCatalog()` (env) | Webhook payload `payment.amount` |
| Purchasable plan ids | Env: `RAZORPAY_PLAN_PRO_MONTHLY` | Webhook or client-supplied |
| Upload quota | `UsageCounter` row | `User.videoCount` |
| Creator role | `User.role` (DB) | Client-side role check |
| Billing config (marketing) | `AppSetting` (`pricing_config`) | Hardcoded component props |
| Plan transition history | `PlanEvent` (append-only) | Application logs |
| Webhook dedupe | `webhook_events` (`provider_event_id`) | In-memory tracking |

## Data Flow

### 1. Checkout Initiation (Server-side)

```
Client: /settings/billing → click "Upgrade to Pro"
  ↓
API: POST /api/billing/checkout { planId: "PRO", cycle: "monthly" }
  ↓
Server: razorpayPlanCatalog() → resolves plan config by env var
  ↓
Server: check_rate_limit(user.id, "checkout")
  ↓
Server: idempotency check — does an active sub already exist?
  ↓
Server: POST https://api.razorpay.com/v1/subscriptions
   • plan_id from catalog (server-side)
   • notes.userId = user.id (identity binding)
   • notes.getnayi_referral = planId + cycle
   • idempotency key = user.id + planId + cycle
  ↓
Razorpay: returns subscription + short_url
  ↓
Server: store planRef on User? (NO — only on webhook confirmation)
  ↓
Server: return { checkoutUrl: short_url }
  ↓
Client: redirect to checkoutUrl
```

**Key principle:** The server resolves the plan config from `razorpayPlanCatalog()`.
The client only sends `planId: "PRO"` — never an amount or a Razorpay plan ID.

### 2. Payment Confirmation (Webhook)

```
Razorpay → POST /api/webhooks/razorpay
  ↓
HMAC verify raw body against RAZORPAY_WEBHOOK_SECRET
  ↓
Idempotency: claimProviderEvent(eventId)
  ↓
transitionFor(event, subscription):
   • plan resolved from plan_id via catalog
   • amount/currency validated against catalog
   • user resolved via find_user_by_plan_ref(subId)
  ↓
applyPlanEvent({ userId, event, toPlan, toStatus, providerRef: subId })
  ↓
PlanEvent row + User column update in single transaction
  ↓
Entitlements change immediately on next read
```

### 3. Access Enforcement (Per-request)

Every protected operation re-derives state from the database:

- Upload: `gateVideoUpload(userId)` → checks `User.role` + `reserve_video_upload()`
- Analytics: `canViewAnalytics(userId)` → reads `User.plan` + `User."planStatus"`
- Creator workspace: flow state machine checks `User.role` + `User."planStatus"`

## Subscription State Machine

Enforced by `plan_status_next()` inside `apply_plan_event()`.

```
Razorpay event → Internal transition

subscription.created   → (no plan change; subscription pending)
subscription.activated → ACTIVATED → ACTIVE, plan from catalog
subscription.charged   → RENEWED   → ACTIVE, planRenewsAt += 30d
subscription.halted    → PAST_DUE  → PAST_DUE
subscription.cancelled → CANCELLED → CANCELLED
subscription.completed → EXPIRED   → EXPIRED
payment.failed         → PAST_DUE  → PAST_DUE
refund.created         → REFUNDED  → REFUNDED
refund.processed       → EXPIRED   → EXPIRED (after refund, access ends)
```

Invalid transitions (e.g., ACTIVE → NONE) are rejected by `plan_status_next()`.

## Concurrency & Race Condition Handling

| Vector | Defense |
|---|---|
| Double-click checkout | Idempotency key on Razorpay API call + rate limit on `/api/billing/checkout` |
| Multiple tabs creating sub | Server-side check: if user already has ACTIVE/PAST_DUE sub, reject new checkout |
| Simultaneous webhook deliveries | `unique(source, provider_event_id)` — atomic insert, duplicates become 500s for retry |
| Concurrent quota reservations | Row lock on `UsageCounter` + `ON CONFLICT ... WHERE used < limit` |
| Concurrent status checks + updates | `SELECT ... FOR UPDATE` in `apply_plan_event()` |

## Plan Changes (Upgrade/Downgrade)

```
Client: POST /api/billing/plan-change { toPlan: "ELITE" }
  ↓
Server: resolve from catalog, not from client
  ↓
Server: verify current subscription is ACTIVE
  ↓
Server: POST /v1/subscriptions/<subId> (Razorpay update)
   • idempotency key
  ↓
Webhook fires on next billing cycle → ACTIVATED with new plan
```

**Important:** The upgrade takes effect on the next billing cycle via webhook.
The UI shows "Upgrade pending" until the webhook confirms.

## Cancellation

```
Client: POST /api/billing/cancel { cancelAtPeriodEnd: true }
  ↓
Server: verify ownership (planRef matches user)
  ↓
Server: rate limit + idempotency key
  ↓
Server: POST /v1/subscriptions/<subId>/cancel
   • cancel_at_cycle_end=1
  ↓
Webhook fires: subscription.cancelled → CANCELLED
  ↓
User keeps access until planRenewsAt, then reconciled to EXPIRED
```

## Reconciliation

`reconcile_subscriptions()` runs every 6 hours via cron:

- Expires subscriptions whose `planRenewsAt` is past + 2-day grace
- Only EXPIRES, never grants access
- Logs to PlanEvent for audit trail
- Returns consistency report

## Error Handling

| Error | Response | Behavior |
|---|---|---|
| Webhook HMAC fails | 401 | No state change, security event logged |
| Webhook duplicate | 200 | Acknowledged, no effect |
| Amount mismatch | 200 | Rejected, recorded for reconciliation |
| Unresolvable user | 200 | Recorded for reconciliation, no activation |
| Webhook processing error | 500 | Retry by Razorpay, event left unresolved |
| Checkout race condition | 409 | "Subscription already in progress" |
| Checkout rate limit | 429 | With retry-after |
| Unauthorized cancel | 403 | User does not own the subscription |

## Environment Separation

| Environment | RAZORPAY_KEY_ID | RAZORPAY_KEY_SECRET | Webhook mode |
|---|---|---|---|
| Local (test) | rzp_test_* | rzp_test_* | Test mode, test webhook |
| E2E (test) | rzp_test_* | rzp_test_* | Test mode |
| Staging | rzp_test_* | rzp_test_* | Test mode (or separate live test account) |
| Production | rzp_live_* | rzp_live_* | Live mode |

All Razorpay secrets are server-side only — never in `.env.local` committed to git,
never exposed as `NEXT_PUBLIC_*`.