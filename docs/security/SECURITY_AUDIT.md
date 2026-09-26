# SECURITY AUDIT — Getnayi

Date: 2026-09-20
Method: code inspection + official framework docs + live Supabase schema query.
Supplied findings were treated as claims and verified; several were refuted.

## Verified findings

| # | Claim | Verdict | Severity |
|---|---|---|---|
| 1 | Admin `proxy.ts` is dead code | **REFUTED** — Next.js 16 renamed middleware to `proxy`; `proxy.ts` is the active convention | — |
| 2 | `/admin*` redirect missing | CONFIRMED — dormant by design; no code path activates it | Low |
| 3 | `get_my_auth_profile` missing from migrations | CONFIRMED — reproduced in `202609200001_reproduce_missing_rpcs.sql` | High (reproducibility) |
| 4 | `find_user_by_plan_ref` missing from migrations | CONFIRMED — reproduced in same migration | Medium |
| 5 | `config_for_plan` missing RPC | REFUTED — it is a TypeScript function, not an RPC | — |
| 6 | `apply_plan_event` missing | REFUTED — defined in `202609160003` | — |
| 7 | CSP / security headers missing | REFUTED — configured in both apps' `next.config.js` | — |
| 8 | Bunny webhook allowlist optional/insecure | REFUTED — HMAC is primary; allowlist is a second factor | — |
| 9 | iOS splash assets missing | REFUTED — all 10 present in `public/splash/` | — |
| 10 | Push endpoint under-validated | PARTIALLY CONFIRMED — **fixed** (URL + https + key-shape validation) | Low |
| 11 | Creator earnings / affiliate present | CONFIRMED — **removed** (see `FEATURE_REMOVALS.md`) | Explicit |
| 12 | Product Q&A UI missing | REFUTED — `ProductQA.tsx` exists and is wired into `ProductFooter` | — |
| 13 | DB-backed user settings table missing | CONFIRMED — no settings table/API; deferred (P2) | Low |

## Controls verified present

- **Admin auth**: gate ticket (HMAC, UA-bound), Supabase session, admin role from DB, TOTP MFA cookie, idle timeout — all in `apps/admin/src/proxy.ts`. **Runtime-verified 2026-09-20** on a live dev server: anon pages/APIs redirect to `/login`, valid admin reaches `/dashboard`, wrong password stays on `/login`, non-admin is bounced, removed `/earnings` 404s. Gate-ticket + TOTP steps remain untested locally (key unset, TOTP off).
- **CSP + headers**: enforced CSP + report-only CSP with `report-uri`, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP — both apps.
- **Bunny webhook**: fail-closed secret, HMAC-SHA256 timing-safe, signature metadata check, rate limit, replay guard, duration/playability ceiling.
- **Razorpay webhook**: HMAC, idempotency via `webhook_events`, server-side plan catalog, amount/currency validation, no client-trusted price.
- **RLS**: enabled on every table; `is_admin()` SECURITY DEFINER (recursion-fixed).
- **Rate limiting**: Upstash Redis with in-memory fallback.
- **Secrets**: service-role confined to server-only modules; `.env.local` gitignored; gitleaks pre-commit + CI.

## Changes made by this audit

1. `202609200001_reproduce_missing_rpcs.sql` — reproduce `get_my_auth_profile` + `find_user_by_plan_ref` (applied).
2. `202609200002_remove_creator_earnings.sql` — drop earnings tables/RPC, strip `earningsPaise` from `get_video_analytics` (applied).
3. `src/app/api/push/subscribe/route.ts` — endpoint URL/scheme + key-shape validation.
4. Creator-earnings + affiliate code removal across main and admin apps.

## Remaining risks

| Risk | Severity | Mitigation | Owner action |
|---|---|---|---|
| `/admin*` returns 404 (no redirect) | Low | Documented; implement deliberately if needed | Product decision |
| `script-src 'unsafe-inline'` in CSP | Low | Report-only CSP collects telemetry; nonce build is future work | Eng (P2) |
| Bunny allowlist may be empty in prod | Low | HMAC is primary control | Ops: set `BUNNY_WEBHOOK_ALLOWED_IPS` |
| Admin auth not runtime-tested here | Resolved | Static + runtime verified | Optional: test gate-ticket + TOTP with `ADMIN_ACCESS_KEY` set |

## Not claimed

No vulnerability is marked "fixed" merely because code changed. Each fix has a
reproduction (migration applied + verified by query; code removal verified by grep +
build route table; push validation behind the existing auth gate).

## Razorpay billing security (2026-09-23)

### Verified controls

- **Checkout initiation (`POST /api/billing/checkout`)**: The client sends only `planId` ("PRO" | "ELITE") and `cycle`. The server resolves the Razorpay plan_id and expected amount from the server-side `razorpayPlanCatalog()`. The client never sends a trusted amount, price, or plan_id. Idempotency key is generated server-side (user-scoped) to prevent duplicate subscriptions on double-click or multiple tabs.
- **Webhook verification (`POST /api/webhooks/razorpay`)**: HMAC-SHA256 signature validated over the raw request body using `timingSafeEqual` (constant-time). Malformed payloads are rejected with 400. Replay protection via unique index on `webhook_events(event_id)`. Unknown event types are rejected (fail-closed).
- **Identity binding**: The primary user resolution is `find_user_by_plan_ref(subscriptionId)` — the Razorpay `sub_XXX` id stored in `User.planRef`. The `notes.userId` / `notes.getnayi_user_id` in the webhook payload is a **fallback only**, never trusted for identity.
- **Plan/amount validation**: The webhook validates `payment.amount` against the two-value allowlist built from `RazorpayPlanConfig.amountPaise` (standard price) and `introAmountPaise` (introductory first-cycle price, when configured), plus `payment.currency` against `RazorpayPlanConfig.currency`. Anything outside that allowlist is rejected with a `payment_mismatch` security event logged.
- **State machine**: Plan transitions are enforced by `applyPlanEvent()` (SQL function) which validates the transition and writes the audit row in one transaction. The client cannot trigger an invalid transition.
- **Pending subscription columns**: `User.pendingSubscriptionId`, `pendingPlanId`, `pendingSinceAt` — NOT authoritative for entitlements. Prevents duplicate checkouts during in-flight processing. Cleared on **any** applied webhook event for that `subscriptionId` (not just `subscription.activated`), reconciled against Razorpay by the checkout route when the stored subscription is already `cancelled`/`completed`/`expired`/`failed` (fail-closed — an unreachable API keeps the block), and finally after 24h stale via the status endpoint.
- **Server-side entitlements**: `entitlementsFor(sub)` checks `planStatus === "ACTIVE"` AND `plan !== "FREE"`. The browser response alone never grants creator access — every API route calls `getSubscription(user.id)` to read from the database.
- **Cancellation (`POST /api/billing/cancel`)**: Authenticated (session required), authorized (ownership verified by `planRef`), rate-limited (IP + user, 5/hour), idempotent (Razorpay idempotency key — cancelling an already-cancelled sub is a no-op). The cancel endpoint validates the user owns the subscription before calling Razorpay's API.
- **Plan changes (`POST /api/billing/plan-change`)**: The client sends only `toPlanId`. The server resolves the new plan_id from the catalog and validates ownership. No client-supplied amount or price is trusted.
- **Rate limiting**: `BILLING_CHECKOUT` (3/min per IP + 3/min per user), `BILLING_CANCEL` (5/hour per user), `BILLING_STATUS` (10/min per IP), `BILLING_PLAN_CHANGE` (3/hour per user). Webhooks are **not** rate-limited (they use idempotency + HMAC).
- **Environment separation**: Test mode uses `rzp_test_*` keys; production uses `rzp_live_*` keys. All server-side only. Webhook secrets are per-environment.

### Secrets handling

- `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` are server-side only (never sent to client, never in `NEXT_PUBLIC_` vars).
- `RAZORPAY_WEBHOOK_SECRET` (or `RAZORPAY_WEBHOOK_SECRET_TEST_PROD`) is server-side only.
- `RAZORPAY_PLAN_PRO_MONTHLY`, `RAZORPAY_PLAN_PRO_ANNUAL`, `RAZORPAY_PLAN_ELITE_MONTHLY`, `RAZORPAY_PLAN_ELITE_ANNUAL` — plan IDs from the Razorpay dashboard; server-side only.
- `RAZORPAY_LINK_PRO`, `RAZORPAY_LINK_ELITE`, `RAZORPAY_LINK_PRO_ANNUAL`, `RAZORPAY_LINK_ELITE_ANNUAL` — Subscription Link fallbacks for when API credentials are not configured.
- All billing-related secrets are in `.env.local` (gitignored) or Vercel environment variables.

### Audit trail

- `PlanEvent` table is append-only: every plan transition (activation, renewal, cancellation, refund) writes a row with `event`, `from_status`, `to_status`, `provider_event_id`, `created_at`.
- `webhook_events` table deduplicates incoming webhooks by `event_id` (unique constraint).
- `subscription_activated`, `subscription_denied`, `plan_transition_rejected`, `payment_mismatch` security events are logged via `src/lib/security-log.ts` for monitoring.

### Remaining billing risks

| Risk | Severity | Mitigation |
|---|---|---|
| Webhook processing failure leaves pending state | Low | Status endpoint cleans stale pending (>24h) |
| Race: user clicks checkout twice before redirect | Low | Idempotency key on User row blocks duplicate |
| Plan change during active checkout | Low | Pending columns prevent checkout while in-flight |
