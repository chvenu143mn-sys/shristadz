# Billing Security Hardening

## Threat Model

All attacks against the billing system are classified by the STRIDE model:

| Threat | Description | Mitigation |
|---|---|---|
| **Spoofing** | Attacker claims to be a paying user | HMAC-verified webhooks, server-side user resolution, signed session cookies |
| **Tampering** | Attacker modifies amount/plan/user_id | Server-side catalog lookup, amount validation, identity binding via `planRef` |
| **Repudiation** | User denies payment | Append-only `PlanEvent` audit trail |
| **Information Disclosure** | Attacker learns plan/pricing | Amounts never sent to client; prices displayed from server config |
| **Denial of Service** | Flood checkout/webhook | Rate limiting (IP + user), webhook dedupe |
| **Elevation of Privilege** | User gets paid features for free | State machine validation, server-side entitlement checks |

## Attack Vectors & Defenses

### 1. Plan/Amount Tampering

**Attack:** Client sends `{ planId: "ELITE", amount: 99 }` to get ELITE for ₹0.99.

**Defense:**
- The client only sends `planId: "PRO"` (an enum value, not a price).
- The server resolves the Razorpay plan_id and expected amount from
  `razorpayPlanCatalog()` — all server-side.
- The webhook validates `payment.amount` against the catalog's
  `amountPaise` + optional `introAmountPaise` allowlist.

**Code:** `src/app/api/billing/checkout/route.ts` + `src/lib/subscriptions.ts`

### 2. Identity Binding via Webhook Notes

**Attack:** Attacker intercepts a webhook and changes `subscription.notes.userId`
to a victim's user id, gaining access to the victim's account.

**Defense:**
- The primary user resolution path is `find_user_by_plan_ref(subscriptionId)`,
  which matches the Razorpay `sub_XXX` id stored in `User.planRef`.
- `notes.userId` is a **fallback only**, used when `planRef` is not set
  (e.g., during initial activation before the webhook confirms).
- Even the fallback is logged and monitored.

**Code:** `src/app/api/webhooks/razorpay/route.ts`

### 3. Return URL Spoofing

**Attack:** User pays, then manually changes the redirect URL's query params
to `/settings/billing?status=active` to trick the frontend.

**Defense:**
- The frontend **never** trusts the return URL. It always fetches the current
  subscription status from `/api/billing/status`, which reads from the database.
- `planStatus` is only ever changed by `apply_plan_event()` triggered by a
  verified webhook.

**Code:** `src/app/api/billing/status/route.ts` + webhook handler

### 4. Concurrent Checkout Race Condition

**Attack:** User double-clicks "Upgrade" → two subscriptions created → double charge.

**Defense (defense in depth):**
1. **Client-side:** Button disabled after first click (UX only, not security)
2. **Server-side:** `hasActiveOrPendingSubscription()` checks for existing
   ACTIVE/PAST_DUE/pending subscription before creating a new one
3. **Razorpay:** Idempotency key header prevents duplicate subscriptions at the API
4. **Webhook:** Even if two subscriptions are created, only the one matching
   `planRef` is activated; the other is recorded for reconciliation

**Code:** `src/app/api/billing/checkout/route.ts` + `src/lib/razorpay.ts`

### 5. Subscription Hijacking

**Attack:** User A knows User B's subscription id and calls cancel/plan-change.

**Defense:**
- Every billing API route requires an authenticated session.
- The subscription id is fetched from `User.planRef` — the server looks up
  the user's own subscription, never trusts a client-supplied id.
- If `planRef` doesn't match, the operation returns 404.

**Code:** All `/api/billing/*` routes use `getCurrentUser()` + query by `userId`

### 6. Subscription Link URL Tampering

**Attack:** Attacker modifies the Subscription Link URL in DevTools to point
to their own Razorpay account.

**Defense:**
- Subscription Link URLs are read from server env vars (`RAZORPAY_LINK_*`)
  in `page.tsx` and passed as props — never hardcoded in the client.
- The webhook validates the amount against the server-side catalog, so a
  subscription to a different account (with a different amount) would be
  rejected.

### 7. Webhook Forgery

**Attack:** Attacker sends a fake webhook to activate their subscription
without paying.

**Defense:**
1. **HMAC-SHA256 verification:** The webhook computes HMAC over the raw body
   using `RAZORPAY_WEBHOOK_SECRET` and compares with the `x-razorpay-signature`
   header using `timingSafeEqual`.
2. **Fail-closed:** If `RAZORPAY_WEBHOOK_SECRET` is unset, the route returns 503.
3. **Amount validation:** Even a "valid" webhook for wrong amount is rejected.
4. **Plan validation:** Unknown plan ids are rejected, never activated.

**Code:** `src/app/api/webhooks/razorpay/route.ts`

### 8. Webhook Replay / Out-of-Order

**Attack:** Attacker captures a valid webhook and resends it later.

**Defense:**
- Idempotency: `webhook_events` table has unique index on `(source, provider_event_id)`.
- Out-of-order events: The state machine validates transitions; impossible
  transitions return 500, causing Razorpay to retry (by which time ordering
  resolves).

**Code:** `src/lib/subscriptions.ts` (`claimProviderEvent`, `applyPlanEvent`)

### 9. Rate Limiting

All billing endpoints have rate limits (IP + user):

| Endpoint | IP Limit | User Limit |
|---|---|---|
| POST `/api/billing/checkout` | 3/min | 3/min |
| POST `/api/billing/cancel` | 5/hour | 5/hour |
| POST `/api/billing/plan-change` | 3/hour | 3/hour |
| GET `/api/billing/status` | 30/min | 30/min |

These are intentionally generous — a legitimate user rarely hits them.
They prevent automated abuse (botting checkout, brute-forcing cancellation).

**Code:** `src/lib/rate-limit.ts`

### 10. Admin Privilege Escalation

**Attack:** A creator modifies their own subscription through the admin panel.

**Defense:**
- The admin app (`apps/admin/`) uses a service-role client but has its own
  session cookie and gate ticket.
- Admin actions are logged to `PlanEvent` with `actor` set to the admin's user id.
- `apply_plan_event()` blocks self-promotion via the state machine.

## Secrets Management

| Secret | Location | Rotation |
|---|---|---|
| `RAZORPAY_WEBHOOK_SECRET` | `.env.local` / Vercel env | Dashboard → Webhooks |
| `RAZORPAY_KEY_ID` | `.env.local` / Vercel env | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | `.env.local` / Vercel env | Same as above |
| `RAZORPAY_LINK_PRO` | `.env.local` | Dashboard → Subscriptions → Payment Links |

**Rules:**
- No secrets in tracked files (enforced by `.githooks/pre-commit` + gitleaks)
- All Razorpay secrets are server-side only — never `NEXT_PUBLIC_*`
- Webhook secret is validated via env var in the route handler itself

## Logging Policy

**Never log:**
- Webhook signatures or HMAC values
- Full Razorpay API request/response bodies
- Customer PII (email, name, phone)
- `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_KEY_SECRET`

**Always log (to `PlanEvent` or `webhook_events`):**
- Event type, subscription id, user id, transition attempted
- Amount mismatch rejections (without full payload)
- Unknown plan id rejections
- Unresolved user events
- Failed security checks (rate limit, auth failures)

**Security events** (logged to `security_events` table):
- Checkout blocked due to existing/pending subscription
- Cancellation requests
- Plan change requests
