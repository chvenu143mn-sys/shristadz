# Delivery Reliability

## Guarantees (what we actually provide)

- **At-least-once processing** — not exactly-once. Providers (FCM, browser push) are best-effort transports.
- **Per-device delivery ledger** — `notification_deliveries`, one row per (notification, device). A success on one device never marks another device delivered.
- **Durable queue** — `push_delivery_queue` (per notification+user) drives web push; the ledger complements it.
- **Atomic claim** — `claim_notification_deliveries`/`process_push_queue` use `FOR UPDATE SKIP LOCKED` + lease expiry + attempt caps (see `RETRY_AND_RECOVERY.md`).
- **Idempotency** — unique `idempotency_key` per notification+device prevents duplicate ledger rows; broadcast batches use an idempotency key server-side.

## Architecture

```
Producers (RPCs/triggers)
   → Notification row (canonical)
   → push_delivery_queue (immediate + cron retry)
   → send-push Edge Function
        → Web Push (VAPID) / FCM (HTTP v1)
   → notification_deliveries (per-device outcome)
```

## Error handling

- Provider response classified: 2xx = accepted; 4xx/5xx = retryable per type; permanent token faults → `mark_device_registration_expired` / `mark_push_subscription_expired`.
- Terminal states: `ACCEPTED`, `FAILED`, `SUPPRESSED`, `EXPIRED` are terminal; `PENDING`/`RETRY_PENDING` may retry.
- Exactly-once is **not claimed**; dedupe + idempotency are the controls.
