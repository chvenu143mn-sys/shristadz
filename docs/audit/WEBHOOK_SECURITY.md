# WEBHOOK SECURITY — Getnayi

## Razorpay Webhook

### File: src/app/api/webhooks/razorpay/route.ts

### Security Controls (VERIFIED)

1. **HMAC Signature Verification** (line 95-113)
   - Reads `RAZORPAY_WEBHOOK_SECRET` from env
   - Computes HMAC-SHA256 of raw body
   - Uses `timingSafeEqual` for constant-time comparison
   - Returns 401 on mismatch
   - Logs security event on failure

2. **Idempotency** (line 142-152)
   - Uses provider event ID or derived fingerprint as idempotency key
   - `claimProviderEvent` inserts to `webhook_events` table
   - 23505 (unique violation) = already processed = safe skip
   - Never processes the same event twice

3. **Server-Side Plan Config** (line 55-60, 192-214)
   - Plan is derived from `configForPlan(razorpayPlanId)` using server-side catalog
   - NEVER trusts client-provided plan, price, or currency
   - Rejects unconfigured plan IDs
   - Validates payment amount against configured amount

4. **User Resolution** (line 176-188)
   - First tries `findUserByPlanRef(subscriptionId)`
   - Falls back to `notes.userId` from subscription
   - Cross-checks planRef lookup (prevents forged notes)

5. **Error Handling** (line 230-237)
   - Returns 500 on error to trigger Razorpay retry
   - Event stays claimed but unresolved for reconciliation
   - Never activates on inconsistent payment data

### Missing RPC Issue

The webhook calls `configForPlan()` and `findUserByPlanRef()` which are NOT defined in migrations:
- `config_for_plan(razorpay_plan_id text)` - should return plan config
- `find_user_by_plan_ref(provider_ref text)` - should return user by subscription ref

The webhook will fail with "function does not exist" errors.

## Bunny Stream Webhook

### File: src/app/api/webhooks/bunny/route.ts

### Security Controls

1. **IP Allowlist** (documented in AGENTS.md)
   - `BUNNY_WEBHOOK_ALLOWED_IPS` env var
   - When empty, allows ALL IPs (permissive default)
   - Need to verify actual IP enforcement in code

2. **Event Validation**
   - Verifies event type is valid
   - Checks video status (4 = encoding finished)
   - Rejects unexpected event types

## Webhook Event Storage

| Field | Type | Purpose |
|---|---|---|
| source | text | "razorpay" or "bunny" |
| provider_event_id | text | Unique event ID |
| payload | jsonb | Raw event body |
| resolved | boolean | Whether event was processed |
| error_message | text | Error details if failed |
| created_at | timestamptz | Insert time |

## Security Recommendations

1. **Implement missing RPCs**: config_for_plan and find_user_by_plan_ref need migration definitions
2. **Restrict Bunny IP allowlist**: Never deploy with empty allowlist in production
3. **Add replay protection**: Already using idempotency via webhook_events table
4. **Validate payload schema**: Add JSON schema validation for webhook payloads
5. **Add alert on failures**: Log and alert on webhook processing errors
