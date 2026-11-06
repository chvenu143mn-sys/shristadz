# Manual test-card procedure — staging Razorpay checkout (creator plan)

**Scope:** complete the last, human-only step of the staging payment journey: the
third-party Razorpay card entry (cross-origin iframe — cannot be automated from
this harness). Use **test mode only**; never live credentials or real money.

## Environment

| Item | Value |
|---|---|
| App | staging build (Vercel Preview or local dev wired to staging) |
| Supabase (staging) | `zgqlenwboqozrcpdkbvm.supabase.co` |
| Razorpay mode | Test (key prefix `rzp_test_`); the dashboard shows a **Test Mode** badge |
| Plan IDs (test) | Silver monthly `plan_TguZyc8i5f7rtL` · Silver annual `plan_TguZzDlFM0JBvX` · Gold monthly `plan_TguZzlRTFCjt2X` · Gold annual `plan_Tgua0GAwRHFaIQ` |
| Webhook | `POST /api/webhooks/razorpay` (main app) — events `subscription.activated`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`, `payment.failed`, `refund.created`, `refund.processed` |

## Test account

Sign up a fresh account on the staging app (or use an existing staging creator
with an **approved** application — the approval gate is enforced server-side so
an unapproved buyer is refused even after paying).

## Card details (Razorpay test)

| Field | Value |
|---|---|
| Card number | `4111 1111 1111 1111` |
| Expiry | any future date (e.g. `12/30`) |
| CVV | any 3 digits (e.g. `123`) |
| Name | any |
| Phone | any 10-digit number (e.g. `9999999999`) |
| OTP (if asked) | `123123` |

## Steps

1. Log in as the approved staging creator.
2. Go to **Settings → Plan & billing → intent creator** (`/settings/billing?intent=creator`).
3. Click **Start Creator Silver** (insert `₹399/mo`).
4. In the Razorpay popup (test mode), enter the card details above and pay.
5. The popup confirms; wait ~5–10s for the webhook.
6. Verify (see below) the account flipped to **Creator Silver — Active**.

## Verify after payment

- UI: billing page shows `Creator Silver · Active · Renews <+1 month>` and
  `Videos this month 0 / 20`.
- DB (staging, service role): `User` row for the creator has
  `plan=PRO`, `planStatus=ACTIVE`, `planRef=<sub_...>`,
  `pendingSubscriptionId=null`, and AuditLog/plan-event rows exist.
- Webhook idempotency: same `subscription.activated` delivery is acknowledged
  as a duplicate without double effects.

## Cleanup

- Payment is a sandbox event — nothing real is charged; no refund step needed.
- If a subscription was created, it can be cancelled from the test dashboard or
  left to expire.

## Guardrails

- Never enter a real card anywhere in this flow.
- Never use the Live key; confirm the popup's **Test Mode** badge.
- If the activation does not appear within ~60s, check the webhook log for the
  event; the event is re-deliverable, and the endpoint is idempotent.
