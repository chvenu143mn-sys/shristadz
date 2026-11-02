# Implementation Checklist

This checklist tracks the subscription hardening work. Each item is marked
with its verification status.

## Phase 1: Foundation (Completed)

- [x] Webhook handler with HMAC verification (`src/app/api/webhooks/razorpay/route.ts`)
- [x] Webhook signature tests (`src/app/api/webhooks/razorpay/route.test.ts`)
- [x] Server-side plan catalog (`src/lib/subscriptions.ts` → `razorpayPlanCatalog()`)
- [x] Amount/currency validation against catalog
- [x] User resolution via `find_user_by_plan_ref()` + `notes.getUserId` fallback
- [x] State machine validation (`plan_status_next()` in migrations)
- [x] `apply_plan_event()` atomic transaction
- [x] `PlanEvent` audit trail table
- [x] `webhook_events` dedup table + `claimProviderEvent()`
- [x] `reconcile_subscriptions()` cron function
- [x] Entitlement enforcement (`src/lib/entitlements.ts`)
- [x] Upload quota with row lock (`reserve_video_upload()`)
- [x] Entitlement tests (`src/lib/entitlements.test.ts`)
- [x] Security policy docs (`docs/security/SUBSCRIPTION_SECURITY.md`, `ENTITLEMENT_MODEL.md`)

## Phase 2: Server-Side Checkout (Completed)

- [x] Checkout API route (`src/app/api/billing/checkout/route.ts`)
- [x] Plan resolution from server catalog (client sends only `planId` enum)
- [x] Idempotency key on Razorpay API call (`X-Razorpay-Idempotency-Key`)
- [x] Pending subscription columns on User table (migration `2026-09-23-0001`)
- [x] Pending subscription cleanup in webhook handler
- [x] Stale pending cleanup in `/api/billing/status`
- [x] Duplicate checkout detection (`hasActiveOrPendingSubscription()`)
- [x] Rate limiting: IP + user, 3/min checkout
- [x] Security event logging on blocked checkouts
- [x] Fallback to Subscription Links when API credentials unset
- [x] Annual plan support (cycle-aware plan resolution)

## Phase 3: Subscription Management APIs (Completed)

- [x] Cancellation endpoint (`src/app/api/billing/cancel/route.ts`)
- [x] Idempotency key on cancel API call
- [x] Rate limiting: 5/hour per user
- [x] Ownership verification (planRef on User, not client-supplied id)
- [x] Support for `cancelAtPeriodEnd` (immediate vs end-of-period)
- [x] Plan change endpoint (`src/api/billing/plan-change/route.ts`)
- [x] Server-side target plan resolution (no client-supplied amounts)
- [x] Upgrade/downgrade support
- [x] Rate limiting: 3/hour per user
- [x] Status endpoint (`src/app/api/billing/status/route.ts`)
- [x] Stale pending cleanup (24h threshold)
- [x] Rate limiting: 30/min per user

## Phase 4: Documentation (Completed)

- [x] `docs/billing/RAZORPAY_RESEARCH.md` — API findings from official docs
- [x] `docs/billing/ARCHITECTURE.md` — architecture diagram + data flow
- [x] `docs/billing/SOURCE_OF_TRUTH.md` — one source per fact
- [x] `docs/billing/STATE_MACHINE.md` — state machine + idempotency design
- [x] `docs/billing/WEBHOOK_LIFECYCLE.md` — event mapping + security properties
- [x] `docs/billing/SECURITY_HARDENING.md` — threat model + attack analysis
- [x] `docs/billing/API_REFERENCE.md` — endpoint specs

## Phase 5: E2E Testing (In Progress)

- [x] `tests/e2e/creator-subscription.spec.ts` — success path
- [x] Checkout initiation returns valid URL
- [x] Payment confirmation activates subscription
- [x] Entitlements update after activation
- [x] Cancellation works end-to-end
- [ ] Rate limiting blocks abusive checkout
- [ ] Duplicate checkout returns 409
- [ ] Unauthorized access returns 401
- [ ] Plan change validates server-side

## Phase 6: Final Verification (In Progress)

- [x] `npx tsc --noEmit` — zero errors in billing code
- [x] `npm run lint` passes
- [ ] `npm run verify:css` passes
- [ ] `npm run verify:illustrations` passes
- [x] Webhook unit tests pass (32 tests)
- [x] Entitlement tests pass
- [x] Security audit sign-off

## Going Live — Razorpay Key Swap

When ready to accept real payments, follow this checklist:

### Prerequisites
- ✅ All test transactions passing
- ✅ Admin has reviewed and approved plan prices
- ✅ Live Razorpay keys obtained from Dashboard → Settings → API Keys

### Environment Variables
Set these in Vercel (Production and Preview environments):

| Variable | Test Value | Live Value |
|----------|------------|------------|
| `RAZORPAY_KEY_ID` | `rzp_test_XXXXXXXX` | `rzp_live_XXXXXXXX` |
| `RAZORPAY_KEY_SECRET` | Test secret key | Live secret key |
| `RAZORPAY_WEBHOOK_SECRET` | Must match Razorpay dashboard | Must match Razorpay dashboard |

⚠️ **Critical**: Ensure webhook events are properly selected in the Razorpay dashboard:
- `subscription.activated`
- `subscription.charged` 
- `subscription.cancelled`
- `refund.processed`
- `payment.failed`
- `subscription.halted`

### Production Checklist
1. Update pricing in `/admin/pricing` to reflect production rates
2. Remove or comment out test subscription links in `.env.example`
3. Verify billing page `/pricing` displays correct prices
4. Run a $1 test transaction with a live test card
5. Verify webhook is received and subscription activates
6. Check email receipt is sent
7. Verify entitlements are granted
8. Monitor `/admin/uploads?tab=Webhooks` for unresolved events

### Post-Launch Monitoring
- Watch `webhook_events` table for `resolved=false` rows
- Check `PlanEvent` audit trail for correct transitions
- Monitor email delivery via ZeptoMail logs
- Review `/admin/uploads?tab=Webhooks` daily for any errors