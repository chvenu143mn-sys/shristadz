# SUBSCRIPTION SECURITY — Getnayi

## Overview

Getnayi uses Razorpay for subscription payments. The subscription flow is: checkout creation ? webhook verification ? plan application ? entitlements enforcement.

## Payment Flow

### 1. Checkout Creation
- Client calls Razorpay API to create checkout
- Plan/pricing comes from server-side `src/lib/subscriptions.ts`
- `razorpayPlanCatalog()` reads plan IDs from env vars (RAZORPAY_PLAN_PRO_MONTHLY, etc.)
- NEVER trusts client-provided price or plan

### 2. Webhook Processing (src/app/api/webhooks/razorpay/route.ts)
- Verifies HMAC signature with `RAZORPAY_WEBHOOK_SECRET`
- Uses constant-time comparison
- Idempotency via `webhook_events` table
- Plan derived from `configForPlan()` (server-side catalog)
- Payment amount validated against configured amount

### 3. Plan Application (src/lib/subscriptions.ts)
- `applyPlanEvent()` calls `apply_plan_event` RPC
- State machine: NONE/ACTIVE/PAST_DUE/CANCELLED/EXPIRED/REFUNDED/CHARGEBACK
- Audit trail in `subscription_audit` table
- Transition validation in SQL function

### 4. Entitlement Enforcement (src/lib/entitlements.ts)
- `getEntitlements(userId)` reads subscription from DB
- `entitlementsFor(sub)` derives entitlements from plan + status
- Only ACTIVE status grants paid entitlements
- Upload quota: FREE=4/month, PRO=20/month, ELITE=1000/month
- Quota enforced atomically via `reserve_video_upload` RPC with row lock

## Security Controls

### Server-Side Authority
- Plan IDs from env vars, not client input
- Amount/currency validated server-side
- Quota limits hardcoded in entitlements.ts (not DB-configurable in client)

### Idempotency
- `claimProviderEvent()` uses unique constraint on (source, provider_event_id)
- Duplicate webhooks safely skipped
- Returns `ok: true, duplicate: true` for safe acknowledgment

### Error Handling
- 500 response for errors ? Razorpay retries
- Event stays claimed but unresolved for reconciliation
- Never activates paid features on payment errors

## Vulnerabilities

### 1. Missing RPC: config_for_plan
- Called in: src/lib/subscriptions.ts (line 49), razorpay webhook (line 68)
- NOT defined in any migration
- Impact: Webhook cannot verify plan configuration ? all subscription webhooks fail
- **Status: CONFIRMED**

### 2. Missing RPC: find_user_by_plan_ref
- Called in: src/lib/subscriptions.ts (line 147)
- NOT defined in any migration
- Impact: Webhook cannot resolve user from subscription ID
- **Status: CONFIRMED**

## Subscription Table Schema (from migration)

| Column | Type | Notes |
|---|---|---|
| id | bigint | Primary key |
| user_id | text | Foreign key to User |
| provider | text | "razorpay" |
| provider_ref | text | Provider subscription ID |
| plan | text | FREE/PRO/ELITE |
| status | text | NONE/ACTIVE/PAST_DUE/CANCELLED/EXPIRED/REFUNDED/CHARGEBACK |
| started_at | timestamptz | Subscription start |
| renews_at | timestamptz | Next billing date |
| cancel_at_period_end | boolean | Cancellation flag |
| created_at | timestamptz | Record creation |
| updated_at | timestamptz | Last update |

## Subscription Audit Table

| Column | Type | Notes |
|---|---|---|
| id | bigint | Primary key |
| user_id | text | User ID |
| event | text | State transition event |
| from_plan/to_plan | text | Plan change |
| from_status/to_status | text | Status change |
| amount_paise | integer | Amount charged |
| currency | text | Currency code |
| provider_ref | text | Provider event ID |
| actor | text | Who made the change |
| meta | jsonb | Additional context |
| created_at | timestamptz | Audit timestamp |

## Test Coverage Needed

1. Webhook signature verification (valid + invalid)
2. Duplicate event idempotency
3. Amount/currency mismatch rejection
4. Unconfigured plan rejection
5. Concurrent webhook delivery
6. Plan status transitions (all combinations)
7. Quota enforcement under concurrency
8. Expired/cancelled subscription access denial
