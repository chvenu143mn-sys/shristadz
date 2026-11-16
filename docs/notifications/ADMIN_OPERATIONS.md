# Admin Operations (notification console)

Purpose: the admin app's notification operations console — read-only heads-up
views over the real delivery tables, so operators can see aggregate state at a
glance. Companion docs: `docs/notifications/README.md` (index),
`ARCHITECTURE.md` (pipeline), `DATA_MODEL.md` (schema), `NOTIFICATION_TYPES.md`
(registry), `RETRY_AND_RECOVERY.md` (retry/lease semantics),
`DELIVERY_RELIABILITY.md` (guarantees). Last reviewed: 2026-11-14.

## Access & security

All console routes live in the **admin app** (`apps/admin/`), not the main app.
Every route guards with `requireAdminWithRateLimit` (admin session + gate +
MFA/idle + DB-backed rate-limit registry) and reads via the service-role
client (`createAdminClient()`). RLS is therefore bypassed intentionally — the
admin session check is the gate. No route writes today; all are GET-only.

## Pages

| Page | Route | Data |
|---|---|---|
| Overview | `(panel)/notifications/overview` → `GET /api/notifications/overview` | Notification totals (all / last 24h); `push_delivery_queue` counts by status (pending/processing/sent/failed/dead/skipped, last 24h); `notification_deliveries` counts by state + `RETRY_PENDING` count; web subscriptions count; native device counts (Android/iOS active, total); provider health. |
| Native Devices | `(panel)/notifications/devices` → `GET /api/notifications/devices` | `device_registrations` rows: platform, provider, `token_hash` (only), permission_state, status, last-seen/error. Raw FCM tokens never leave the server. |
| Delivery Queue | `(panel)/notifications/queue` → `GET /api/notifications/queue` | `notification_deliveries` rows (per-device) plus legacy `push_delivery_queue` backlog counts (pending/failed/dead). |
| Web subscriptions | `(panel)/push-health` → `GET /api/push-health` | Browser `push_subscriptions` rows. |

### Provider health (overview)

`GET /api/notifications/overview` calls the `notification_configuration_health`
RPC and maps its nested `{ webPush, nativeFcm }` result to flat booleans:
`fcmConfigured` = `nativeFcm.projectConfigured`, `fcmEnabled` =
`nativeFcm.enabled`, `webPushConfigured` = `webPush.healthy`. **Fallback:**
if the RPC returns null (older deployment), the route falls back to the legacy
`app_setting` read — `fcm_enabled === "true"` sets both `fcmConfigured` and
`fcmEnabled`, and `webPushConfigured` is `false`. Operators should read
"configured" as credential presence, not as proof a delivery succeeded (FCM
delivery is unverified until a real-device test runs).

### `token_hash`

`device_registrations` stores a SHA-256 hash of the raw FCM token
(`token_hash`); the raw token is server-only and never selected into admin
responses. The devices API returns the hash (displayed truncated to 12 chars)
— a hash, not a truncated copy, so it cannot be reversed.

### Queue vs ledger

- `push_delivery_queue` is the **per-user** delivery driver (legacy web-push
  path; one row per notification+user).
- `notification_deliveries` is the **per-device** delivery ledger (one row per
  notification+device; states per `delivery-states.ts`).
- "Legacy backlog" = rows in `push_delivery_queue` not yet reflected in the
  ledger. Distinctions are documented in `DATA_MODEL.md` and
  `RETRY_AND_RECOVERY.md`.

## Roadmap (not yet implemented)

These are explicit non-goals until an owner and timeline are set; each has a
design doc to link when started:

- **Retry / replay / cancel** from the console — requires an approved, audited
  RPC path (write path with `logAdminAction`) — see `RETRY_AND_RECOVERY.md`.
- **Test-notification tool** (send a sample to a chosen device).
- **Templates** for recurring broadcasts.
- **Campaigns with approval workflow** — see `CAMPAIGNS_DESIGN.md`.
- **Provider-health detail page** (drill-down per provider/signal).
- **Analytics funnel** (sent → shown → opened → clicked per channel).

## Notes for operators

- "Audit-logged where they write" is currently untestable: all routes are
  GET-only. The statement becomes checkable when write actions ship.
- No console route fabricates numbers — every figure is a live read.

Last updated: 2026-11-14.
