# User Preferences (notification controls)

Purpose: document how per-user notification preferences and quiet hours are
stored, exposed, and enforced. This is the consumer-facing companion to
`docs/notifications/NOTIFICATION_TYPES.md` (type registry) and
`docs/notifications/ARCHITECTURE.md` (pipeline). "Spec Part 10D" in code
comments refers to the unified-notification-platform request; this file is its
user-controls surface.

## Model

Per-user preferences live in the `user_notification_preferences` table (one
row per user), the source of truth. Columns are booleans, one per toggle key.
Defaults for a new user are all ON except `price_drops`, `brand_opportunities`,
and (removed) `marketing_email` — see the Settings page defaults.

Two RPC surfaces exist:

- **User-scoped** (main app routes): `get_my_notification_preferences` /
  `set_my_notification_preferences` — callable only for `auth.uid()` (RLS /
  owner check enforces this). Exposed at `GET|POST /api/push/preferences`
  (`src/app/api/push/preferences/route.ts`), which allows only
  `ALLOWED_KEYS` (validated; unknown keys are ignored, not stored).
- **Service-side** (edge sender): `get_user_notification_preferences` —
  service-role only; `send-push` uses it to gate each recipient.

The sender's type→toggle map is `PREFERENCE_KEYS` in
`supabase/functions/send-push/types.ts` (a drift-tested mirror of
`src/lib/notifications/types.ts` `SPECS`). The `edge-mirror.test.ts` suite
fails on any divergence. Every preference key must have a real Settings toggle
(the API's `ALLOWED_KEYS`) — a key with no toggle is the dead-toggle class
(this was the `platform_updates`/`marketing_email` bug).

## Existing toggles (server columns)

`likes`, `comments`, `followers`, `mentions`, `product_updates`,
`price_drops`, `creator_updates`, `brand_opportunities`, `platform_updates`,
`security_alerts`, `legal_updates_push`.

- Each maps to one or more notification types (see the registry doc).
- `SUBSCRIPTION`, `MODERATION`, `REPORT_UPDATE` have **no toggle** (always
  delivered; `preferenceKey: null`).
- `SECURITY` + `ACCOUNT_UPDATE` share `security_alerts`; `BROADCAST` +
  `SYSTEM` share `platform_updates` — one toggle controls all mapped types.
- Today the same toggles gate **push** delivery (the `send-push` gate). They
  do not filter the in-app feed; a separate in-app/push split is a roadmap
  item (see below).

## Quiet hours (2026-11-01)

Per-user quiet hours live in `notification_quiet_hours`:

- Columns: `user_id`, `days integer[]` (Sun=0 … Sat=6; default all days),
  `start_minute` / `end_minute` (minute-of-day, 0–1439), `timezone` (IANA
  name, default `'UTC'`), `exempt_types text[]` (default empty).
- Overnight windows (`start_minute > end_minute`) wrap across midnight.
- Enforcement: `send-push` calls `notification_quiet_hours_next_allowed()`
  (migration `202611010002_quiet_hours.sql`). Within a window, a
  non-exempt type is **deferred, never dropped**: the sender sets
  `next_attempt_at` on the queue/ledger row and returns `deferred`; the row is
  picked up when the window ends.
- `SECURITY` and `ACCOUNT_UPDATE` are always exempt; per-user `exempt_types`
  adds more.
- RPCs `get_my_quiet_hours` / `set_my_quiet_hours` are owner-scoped
  (`auth.uid()`); the Settings UI (`NotificationsSettingsClient/parts/QuietHours.tsx`)
  calls `GET|PUT /api/push/quiet-hours`.
- Deferral and retry mechanics (who re-reads `next_attempt_at`, schedule,
  durability) are defined in `docs/notifications/RETRY_AND_RECOVERY.md`.

## Device-level permission

Browser push subscriptions (`push_subscriptions`) and native device
registrations (`device_registrations.permission_state`: `granted`, `denied`,
`provisional`, `not_determined`, or `unknown` default) are separate from
per-category consent. They gate *delivery* at the OS/browser level; the toggles
gate *which types we attempt to send*. If a toggle is ON but the device
permission is denied, the sender still attempts the send (the OS silently
drops it) or skips devices with `denied` state — see `send-push`'s device
filter. A permission revocation does not change the stored toggles.

## Roadmap (not yet implemented)

- **Split in-app vs push** control per category (backend schema + UI).
- **Lock-screen preview / privacy toggle** — speculative; no problem statement
  yet. Do not build without a documented need.
- Marketing-email preference — no email producer exists (ZeptoMail is
  transactional-only); the `marketing_email` toggle was removed from UI/API
  allowlist for this reason. Re-add only with a producer.

Last reviewed: 2026-11-14.
