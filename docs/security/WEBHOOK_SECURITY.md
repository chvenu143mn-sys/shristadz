# Webhook Security

Applies to every inbound provider webhook. The only payment webhook is Razorpay;
Bunny Stream is the other provider webhook and follows the same pattern.

## Rule

**Treat every webhook as hostile until the signature verifies.**

Never trust from a webhook payload: the user id, the plan, the amount, the currency,
the email, or any metadata as proof of identity. Those are *claims*; the signature proves
the sender, not the contents' truth, and the contents must still be checked against our
own configuration.

## Razorpay webhook — `/api/webhooks/razorpay`

### 1. Fail closed without a secret

```ts
const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
```

No secret means nothing can be authenticated, so the route refuses to operate rather than
accepting unverified events.

### 2. Signature over the raw body

The body is read with `request.text()` **before** any parsing, because JSON
re-serialisation changes byte order and would break the HMAC.

```ts
const expected = createHmac("sha256", secret).update(raw, "utf8").digest("hex");
if (!safeEqualHex(signature, expected)) return 401;
```

`safeEqualHex` uses `timingSafeEqual`, so a bad signature cannot be discovered byte by
byte. A missing `x-razorpay-signature` header is rejected before any work happens.

### 3. Idempotency

Razorpay redelivers events. The dedupe key is the **provider's own event id**
(`x-razorpay-event-id`, falling back to a derived fingerprint), stored in
`webhook_events.provider_event_id` with a unique index on (`source`, `provider_event_id`).

`claimProviderEvent()` inserts and treats a `23505` unique violation as "already
processed". A duplicate returns `{ ok: true, duplicate: true }` and performs **no**
business effect. Concurrent duplicates cannot both proceed because the insert is atomic.

### 4. Amount and currency validation

The expected amount comes from `razorpayPlanCatalog()` in `src/lib/subscriptions.ts`, keyed
by the configured Razorpay plan id — never from the payload.

```ts
const acceptedAmounts = [config.amountPaise, config.introAmountPaise].filter(
  (v): v is number => typeof v === "number"
);
if (amount === null || !acceptedAmounts.includes(amount) || currency !== config.currency) {
  // record + security log, then refuse
  return NextResponse.json({ ok: true, rejected: "amount_mismatch" });
}
```

The allowlist is at most two numbers — the standard price and, when configured, the
introductory first-cycle price (`introAmountPaise`, so a ₹99 launch offer on a ₹399 plan
validates). It is built from the server-side catalog only. A webhook claiming ₹1 for a
₹399 plan is recorded and rejected. It never activates.

### 5. Identity binding

The local user is resolved by `find_user_by_plan_ref(subscription.id)` — a lookup of the
subscription id we stored when the link was created. `subscription.notes.userId` is used
only as a fallback, never as the primary binding, so a forged note cannot attach a payment
to somebody else's account.

### 6. Event mapping

| Razorpay event | Internal | Effect |
|---|---|---|
| `subscription.activated` | `ACTIVATED` | → `ACTIVE`, plan from catalog |
| `subscription.charged` | `RENEWED` | → `ACTIVE`, period rolls forward |
| `subscription.halted` | `PAST_DUE` | → `PAST_DUE` |
| `subscription.cancelled` | `CANCELLED` | → `CANCELLED` |
| `subscription.completed` | `EXPIRED` | → `EXPIRED` |
| `payment.failed` | `PAST_DUE` | → `PAST_DUE` |
| `refund.created` / `refund.processed` | `REFUNDED` | → `REFUNDED` |
| anything else | — | acknowledged, ignored |

A plan-bearing event whose plan id is **not in our catalog** is rejected and recorded for
reconciliation (not silently ignored, so drift is visible).

### 7. Ordering

State changes go through `apply_plan_event()`, which validates the transition against the
current status. An out-of-order older event that would move the subscription backwards is
refused by the state machine. `planRenewsAt` only ever moves forward while `ACTIVE`, so a
late renewal cannot shorten access.

### 8. Failure handling

| Situation | Behaviour |
|---|---|
| Signature invalid | 401, security event logged, nothing changed |
| Duplicate delivery | 200, no effect |
| Amount/currency mismatch | 200, rejected, logged |
| Unknown event type | 200, ignored |
| Processing error | **500** so Razorpay retries; event left claimed and unresolved |
| No resolvable user | 200, `unresolved: true`, recorded for reconciliation |

A 500 leaves the event in `webhook_events` with `resolved = false`, which the consistency
report surfaces. That is the deliberate trade: better an unresolved event an operator can
see than a silent activation.

## Bunny Stream webhook — `/api/webhooks/bunny`

Same shape, plus an IP allowlist and a replay fingerprint.

1. **Secret required** — `BUNNY_STREAM_READ_ONLY_API_KEY`; 503 if unset.
2. **IP allowlist** — `BUNNY_WEBHOOK_ALLOWED_IPS` (empty = allow all).
   ⚠️ Leaving it empty disables this second factor. Set it in production.
3. **Rate limited** — 120/min per IP, applied *before* the HMAC so an invalid-signature
   flood cannot burn CPU.
4. **HMAC-SHA256** over the raw body with `timingSafeEqual`, and it requires
   `x-bunnystream-signature-version: v1` and `...-algorithm: hmac-sha256`.
5. **Replay dedupe** — derived fingerprint `bunny:<guid>:<status>` with a unique index.
6. **Asset sanity** — on encode-done, fetches the stream and rejects a missing/zero
   duration, or a duration above `MAX_DURATION_SECONDS` (600s).

## Reconciliation

Webhooks can be lost. `reconcile_subscriptions()` runs every 6 hours via
`/api/cron/subscription-reconcile` and:

- expires subscriptions whose paid period lapsed beyond a 2-day grace window,
- records each expiry through `apply_plan_event()` so the `PlanEvent` trail explains it,
- returns a consistency report (before/after) for operators.

It is **one-directional**: it only expires. It never grants access, because granting from
local state alone would be "activate without verified payment". Re-granting requires a
verified webhook or an explicit admin action.

`subscription_consistency_report()` counts drift:
`activeWithNoRenewal`, `paidPlanButNotActive`, `overdueStillActive`,
`activeWithNoProviderRef`, `planEventsLast24h`, `unresolvedWebhooks`.

Both functions are `service_role` only.
