# Unified Notification Engine — Architecture

Status: **current-state reference** (verified 2026-11-14). The migrations
described here are **applied / live** unless a section explicitly says
dormant. Where this document conflicts with the repo, the code wins.

## 1. What this is, and what it is not

Getnayi's notification engine delivers **web push (PWA)** today, and is
extended with a **per-device native path** (FCM) that is **dormant until
Firebase credentials exist**. This document describes the engine's
architecture: pipeline, data model, delivery semantics, and the device
ledger. It is not an implementation plan — `docs/superpowers/plans/2026-10-31-unified-notification-backend.md` is the plan record (reconciled against the applied state).

### Live vs dormant (explicit)

- **Live:** Web Push pipeline (`Notification` → trigger → `push_delivery_queue`
  → `send-push` Edge Function → VAPID web push); per-device delivery ledger
  (`notification_deliveries`) with state machine; quiet-hours deferral; deep-link
  validation; preference gate; expiry sweeps (pg_cron); engagement tracking.
- **Dormant:** FCM native adapter (`providers/fcm.ts` — "DORMANT: no Firebase
  project, no service account, no-op in production"); native device
  registrations exist (the Expo app `apps/mobile/` registers devices) but **no
  real FCM delivery has ever been verified**. Provider acceptance (HTTP 200)
  ≠ user-visible delivery.

## 2. The pipeline

Producers (RPCs/triggers) insert into `"Notification"` → AFTER INSERT trigger
`dispatch_push_on_notification()` attaches the trigger (migration
`202611140006`) → enqueues `push_delivery_queue` (per user) → `send-push`
Edge Function delivers via Web Push (VAPID) or FCM (dormant) → outcomes
recorded per-device in `notification_deliveries`.

- `process_push_queue` (pg_cron `*/2`) selects pending rows and re-dispatches.
- `cleanup_push_queue` (hourly) retains sent/failed rows >7 days.
- Insights: `notification_events` (`shown/opened/clicked/dismissed`) — the
  sender records `shown`; clients report `opened`/`clicked`.

## 3. Data model

| Table | Grain | Notes |
|---|---|---|
| `"Notification"` | one event | `type` is text (not enum); additive columns `actorId/route/expiresAt/dedupeKey/collapseKey/schemaVersion` |
| `push_delivery_queue` | per notification+user | queue statuses `pending/processing/sent/failed/skipped/dead`; lease columns exist but are unused by `process_push_queue` |
| `notification_deliveries` | per notification+device | ledger states `PENDING/PROCESSING/ACCEPTED/RETRY_PENDING/FAILED/SUPPRESSED/EXPIRED`; unique idempotency key |
| `device_registrations` | per device | FCM tokens (hash only in admin surfaces); native device registry |
| `push_subscriptions` | per browser | PWA endpoints |

See `docs/notifications/DATA_MODEL.md` for the full schema contract.

## 4. Delivery semantics

- **At-least-once**: provider acceptance ≠ delivery; duplicates possible after
  crash-between-send-and-commit (no sender-side idempotency key consumed yet).
- **Per-device ledger**: one device's success never marks another delivered.
- **Owner/registry**: canonical type→preference→eligibility registry lives in
  `src/lib/notifications/types.ts`; the edge mirror
  (`supabase/functions/send-push/types.ts`) is drift-tested by
  `edge-mirror.test.ts`. Per-user preferences in `user_notification_preferences`
  (`get_my_notification_preferences`/`set_my_notification_preferences`,
  owner-scoped; service-side `get_user_notification_preferences`).
- **Deep links**: `buildNotificationRoute`/`isSafeInternalRoute` (same-origin
  relative paths); edge `routes.ts`/`urls.ts` mirror; `sw.js` validates apex/www.

## 5. Delivery state machine

- Queue: `pending → processing → sent | failed | skipped | dead`
- Ledger: `PENDING → PROCESSING → ACCEPTED | RETRY_PENDING | FAILED | SUPPRESSED | EXPIRED`
- Claim: `FOR UPDATE SKIP LOCKED` in both paths; ledger uses claim token +
  lease (`claim_notification_deliveries` reclaims expired leases →
  `RETRY_PENDING`); queue lease columns unused → do not attribute lease
  reclaim to the queue.
- Terminal states: `ACCEPTED/FAILED/SUPPRESSED/EXPIRED` (ledger); queue
  `sent/failed/skipped/dead`.
- Retry: ledger `backoffSeconds` (full jitter, cap 1h), claim gates
  `attempts < 5`; queue `power(2, attempts)` min cap 60, 5-attempt cap;
  `next_attempt_at` gates eligibility. `deferred` (quiet hours) is a sender
  response, not a stored state.
- Classification: 2xx→accepted; 404/410→permanent token fault (`failed`);
  other 4xx→fail-fast; 429→retryable; 5xx/status 0→retryable.

## 6. Provider adapters

- **Web Push**: VAPID `send-push` (live).
- **FCM HTTP v1**: `providers/fcm.ts` (dormant). WebCrypto (no
  `firebase-admin`), data-only payloads, APNs constants, fail-closed.
  Credentials: `FCM_PROJECT_ID`/`FCM_CLIENT_EMAIL`/`FCM_PRIVATE_KEY` in Edge
  Function secrets (never in DB/docs). `fcm_enabled`/`fcm_project_id`
  `app_setting` switches gate the native leg.

## 7. Defects found and fixed (condensed)

Full defect log (A–N) is in the plan record / `NOTIFICATION_SECURITY.md`.
Headline fixes, with status:

- **Apex/www deep links** — fixed (relative deep-link routing, `sw.js`
  validation).
- **Preference drift** (`platform_updates`) — fixed via registry + edge mirror
  + drift gate.
- **Case-sensitivity** (`broadcast`/`legal`) — normalized via aliases.
- **RLS permissive → restrictive** — 10 tables reformulated in
  `202610310006` (live).
- **Sweep scheduling** — `expire_stale_*` wired to pg_cron (05:10/05:20) in
  `202610310006` (live).
- **Max-age ceiling** — `expire_stale_push_queue` age-only + scheduled (live).
- **Trigger attachment** — `trg_notification_dispatch` attached in
  `202611140006` (live).
- **Like-aggregation cap + error guard** — `202611140005` (live).

## 8. Slice boundaries

- Additive, hand-applied migrations; never ORM-push. The queue stays the web
  driver while the ledger becomes the per-device source of truth; a convergence
  path (ledger single-source, queue retired) is planned but not yet executed.
- Deferred: campaigns/admin console (shipped separately — see
  `CAMPAIGNS_DESIGN.md`, `ADMIN_OPERATIONS.md`); real-device FCM verification
  (blocked on Firebase/device); engagement beyond `sent` for native.

## 9. Operational notes

- Secrets: `push_dispatch_secret`, `vapid_private_key` (rotate if surfaced);
  FCM keys in edge secrets.
- Dry-run validators: `scripts/dry-run-*.mjs` (migrations/ledger/fanout/
  device-rpc/provider-config/RLS).
- Observability gap: no alerting for stuck `PROCESSING`/dead-letter/retry
  storms yet (known).

Last reviewed: 2026-11-14.
