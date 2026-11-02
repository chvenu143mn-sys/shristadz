# Retry and Recovery

## Queue states

`push_delivery_queue.status`: `pending` → `processing` → `sent` | `failed` (after 5 attempts) | `skipped` | `dead` (age ceiling).

Ledger states (`notification_deliveries.state`): `PENDING` → `PROCESSING` → `ACCEPTED` | `RETRY_PENDING` | `FAILED` | `SUPPRESSED` | `EXPIRED`.

## Claiming

- `claim_notification_deliveries` (ledger) and `process_push_queue` (queue) claim with `FOR UPDATE SKIP LOCKED`.
- Claim token + lease `lease_expires_at`: a stuck `PROCESSING` row is reclaimed after lease expiry (`expire_stale_*` sweeps on pg_cron).
- A row must not be processed simultaneously by the immediate dispatcher and cron — the lease mechanism prevents double-claim.

## Retry

- Exponential backoff with jitter, capped; `next_attempt_at` gates when a row is eligible.
- Max attempts: 5 (queue), ledger honors per-device attempt ceilings.
- Retry classification: transient network/5xx → retry; 4xx auth/config → fail fast; token gone → mark expired.

## Quiet hours deferral (2026-11-01)

When a user is inside quiet hours for a type, the sender returns `deferred` and sets `next_attempt_at` to the next allowed instant (queue + ledger PENDING rows). The row is delivered after the window ends — it is not dropped. Security/account types are exempt.

## Recovery

- Expired leases are swept by `expire_stale_push_queue` / `expire_stale_notification_deliveries` (age-only; idempotent; cron-scheduled).
- Notification-missing rows are settled (`skipped`/`notification_missing`) rather than retried 5 times.
