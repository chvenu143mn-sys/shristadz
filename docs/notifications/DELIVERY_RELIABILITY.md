# Delivery Reliability

Purpose: Getnayi's delivery guarantees — what the engine actually provides.
Current-state reference (verified 2026-11-14). For the full state machine,
retry/lease mechanics, and fan-out details, see
`docs/notifications/RETRY_AND_RECOVERY.md`; for the schema,
`DATA_MODEL.md`; for the pipeline, `ARCHITECTURE.md`.

## Guarantees (what we actually provide)

- **At-least-once**, not exactly-once. FCM and browser push are best-effort
  transports; provider acceptance is not user-visible delivery.
- **Per-device ledger**: `notification_deliveries` holds one row per
  notification+**device** (unique `idempotency_key` = `<notification>:<kind>:<device-id>`).
  One device's success never marks another delivered.
- **Per-user queue**: `push_delivery_queue` (one row per notification+**user**)
  drives web push. It is complementary to the ledger, not a duplicate.
- **Atomic claim** to prevent double-processing:
  - Ledger: `claim_notification_deliveries` uses `FOR UPDATE SKIP LOCKED` +
    a claim-token lease (`lease_expires_at`); expired leases are reclaimed
    inside the claim function.
  - Queue: `process_push_queue` uses `FOR UPDATE SKIP LOCKED` + attempt caps
    **with no lease** — the queue's lease columns are added but not yet
    written by any code. `expire_stale_push_queue` is an age-only ceiling.
- **Idempotency key** per notification+device (ledger) prevents duplicate
  ledger rows. *Note:* broadcast/campaign dedupe is via `NOT EXISTS` on
  `Notification.data->>'campaignId'`, not the `idempotency_key` column; the
  queue's `dedupe_key` column is unused.
- **Expiry wiring**: provider 404/410 → `mark_push_subscription_expired` /
  `mark_device_registration_expired`; ledger rows end `FAILED` for permanent
  token faults.

## What is NOT live

- **Native FCM delivery is dormant.** The FCM adapter (`providers/fcm.ts`)
  is a no-op without Firebase credentials; no real-device FCM delivery has
  been verified. The guarantees above are **web-push-only** today.
- The FCM leg runs only when registered devices exist
  (`devices.length > 0`) — unreachable in production until Firebase is
  configured.

## Error handling

Classification (web branch): 2xx → accepted; 404/410 → permanent token fault
(terminal: subscription/device invalidated); other 4xx (incl. 400) →
retryable in the web branch; 5xx / status 0 → retryable. FCM's
`classifyProviderStatus` makes non-429 4xx terminal. A missing dispatch secret
or transport error marks the queue row `pending` + backoff (never terminal)
until attempts ≥ 5.

The full state machine (queue + ledger statuses, transitions, terminal sets,
retry parameters) is in `RETRY_AND_RECOVERY.md` — it is authoritative and is
not restated here to avoid drift.

Last reviewed: 2026-11-14.
