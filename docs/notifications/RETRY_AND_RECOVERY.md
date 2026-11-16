# Retry and Recovery

Purpose: the retry/lease/recovery contract for notification delivery — how the
system guarantees at-least-once delivery without silently dropping or duplicating
rows. This is a current-state reference (verified against code 2026-11-14), not
a proposal. Companion docs: `docs/notifications/ARCHITECTURE.md` (pipeline),
`DATA_MODEL.md` (schema), `DELIVERY_RELIABILITY.md` (guarantees),
`ADMIN_OPERATIONS.md` (console).

## Two tracking stores

Delivery is tracked in **two** stores with **two different state machines**:

| Store | Grain | Role |
|---|---|---|
| `push_delivery_queue` | per notification+**user** | legacy web-push driver (INSERT via trigger; `process_push_queue` cron) |
| `notification_deliveries` | per notification+**device** | per-device delivery ledger (states/transitions in `src/lib/notifications/delivery-states.ts`) |

**Queue states:** `pending → processing → sent | failed | skipped | dead`
**Ledger states:** `PENDING → PROCESSING → ACCEPTED | RETRY_PENDING | FAILED | SUPPRESSED | EXPIRED`

Mapping between the two (the ledger is authoritative for per-device outcomes):

| Queue | Ledger | Meaning |
|---|---|---|
| `sent` | `ACCEPTED` | delivered to the provider |
| `failed` (5 attempts) | `FAILED` | exhausted retries |
| `skipped` | `SUPPRESSED` | intentionally not sent (e.g. notification-missing) |
| `dead` (age ceiling) | `EXPIRED` | aged out |

A queue row is *not* guaranteed to have a matching ledger row for every device;
the ledger is the newer per-device path. The queue is the web-push driver; the
ledger complements it for native + per-device outcomes. Cross-store consistency
is enforced by the sender writing both (best-effort) and by age-based sweeps
(see below).

## Claiming

- `claim_notification_deliveries` (ledger) and `process_push_queue` (queue)
  both select with `FOR UPDATE SKIP LOCKED` to avoid double-claim between the
  immediate dispatcher and the cron.
- **Ledger** rows carry a claim token + `lease_expires_at`; a lease that
  expires is reclaimed inside `claim_notification_deliveries`
  (`PROCESSING` + expired lease → `RETRY_PENDING`). Claim token is `null` for
  the un-leased path (the sender acks with a null token).
- **Queue** lease columns (`claim_token`/`claimed_at`/`lease_expires_at`,
  `processing` status) exist but are **deliberately not used yet** by
  `process_push_queue`; the queue relies on `FOR UPDATE SKIP LOCKED` + attempt
  caps. Do not claim the queue "uses lease expiry".
- Freshness note: ledger expiry reclaim happens **inside the claim function** —
  `expire_stale_*` sweeps are *age-based settlement*, not lease reclaim.

## Retry

- **Ledger:** `backoffSeconds` (full jitter, capped at 1h) in
  `delivery-states.ts`; claim query gates `attempts < 5` (per-device ceiling).
- **Queue:** backoff is `power(2, attempts)` minutes capped at 60 (no jitter);
  5-attempt cap (`attempts >= 5` → `failed`); `next_attempt_at` gates when a
  row is eligible again.
- `next_attempt_at` lives on each row; the sender/cron re-reads the row when
  it becomes due; setting it is durable (row state), so deferral survives
  restarts.
- **Classification** (`classifyProviderStatus`, mirrored in the edge sender):
  - 2xx → accepted (`ACCEPTED`).
  - 404/410 (token gone) → subscription/device invalidated
    (`mark_push_subscription_expired` / `mark_device_registration_expired`),
    row ends `FAILED` (ledger) / `failed` (queue). This is a **permanent
    token fault**, terminal even though it is 4xx-class.
  - Other 4xx (incl. 400, 401, 403) → fail-fast terminal.
  - 429 → retryable (rate limit; respects backoff).
  - 5xx / status 0 (network) → retryable.
  - Unknown/unclassified → retryable.
- An error during dispatch marks the queue row `pending` + backoff (not
  terminal) until attempts ≥ 5; an aggregation/trigger error is guarded so the
  originating NOT is never lost.

## Quiet hours deferral (2026-11-01)

- `send-push` consults `notification_quiet_hours_next_allowed()`
  (`202611010002_quiet_hours.sql`). Within a window, non-exempt types are
  **deferred, never dropped**: the sender sets `next_attempt_at` on the row
  (queue `pending`/`processing`; ledger `PENDING`/`RETRY_PENDING`) and returns
  `deferred`. `deferred` is a **sender response code**, not a stored state.
- `SECURITY` and `ACCOUNT_UPDATE` are always exempt; per-user `exempt_types`
  adds more (see `USER_PREFERENCES.md`).
- Interplay with ceilings: a deferral does **not** consume an attempt; a
  message deferred past the age ceiling can still settle `dead`/`EXPIRED` —
  long quiet windows should be configured accordingly.

## Recovery / sweeps

- `expire_stale_notification_deliveries(72)` → ledger rows past 72h settle to
  `EXPIRED`; `expire_stale_push_queue(72)` → queue rows past 72h settle to
  `dead`. Both are **age-only, idempotent**, and cron-scheduled daily
  (`202610310006`: 05:10 / 05:20).
- A row whose notification no longer exists is settled `skipped` /
  `notification_missing` (sender path) instead of exhausting retries —
  `notification_missing` is a *settlement reason*, not a ledger state.
- No alerting/metrics exist yet for stuck `PROCESSING`, dead-letter counts, or
  retry storms — a known observability gap.

## Guarantees

- **At-least-once**, not exactly-once: provider acceptance (2xx) is not
  user-visible delivery; duplicates are possible after a crash between send
  and commit (no cross-boundary idempotency key is consumed by the sender yet).
- A device's success never marks another device delivered (ledger rows are
  per-device).

Last reviewed: 2026-11-14.
