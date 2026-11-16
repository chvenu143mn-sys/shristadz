# Notification Types (registry)

The canonical type registry lives in code and is the authoritative source of truth:

- Main app: `src/lib/notifications/types.ts` (`SPECS`, `normalizeNotificationType`, `getNotificationTypeSpec`)
- Edge sender: `supabase/functions/send-push/types.ts` (`normalizeType`, `PREFERENCE_KEYS`, `TYPE_PRIORITY`)
- Mirrors (kept in sync by tests, not by hand): `apps/admin/src/types/database.types.ts` (db types), `apps/mobile/src/features/notifications/types.ts` (mobile mirror)

The main `types.ts` is canonical; the edge sender's `types.ts` is a **drift-tested mirror** (not a second source), and the admin/mobile copies are byte-identical type mirrors. `src/lib/notifications/edge-mirror.test.ts` fails on any divergence between the registry and the sender mirror; the repo's lib-fork gate covers the admin/mobile type mirrors. Do not edit one copy alone. For the full pipeline (producers → `Notification` → trigger → `push_delivery_queue` → `send-push` → per-device ledger), see `docs/notifications/ARCHITECTURE.md`; for the schema, `docs/notifications/DATA_MODEL.md`; for retry/recovery and quiet-hours mechanics, `docs/notifications/RETRY_AND_RECOVERY.md` and `docs/notifications/USER_PREFERENCES.md`.

## Current types

| Type | Preference key | Default TTL | Priority | Push-eligible |
|---|---|---|---|---|
| `LIKE` | likes | 24h | normal | yes |
| `COMMENT` | comments | 24h | normal | yes |
| `REPLY` | comments | 24h | normal | yes |
| `MENTION` | mentions | 24h | normal | yes |
| `FOLLOW` | followers | 48h | normal | yes |
| `CREATOR_UPDATE` | creator_updates | 72h | normal | yes |
| `PRODUCT_UPDATE` | product_updates | 72h | normal | yes |
| `PRICE_DROP` | price_drops | 48h | normal | yes |
| `POLICY_UPDATE` | legal_updates_push | 30d | normal | yes |
| `SECURITY` | security_alerts | 30d | **high** | yes |
| `ACCOUNT_UPDATE` | security_alerts | 30d | **high** | yes |
| `SUBSCRIPTION` | — (never off) | 7d | normal | yes |
| `MODERATION` | — | 14d | normal | yes |
| `REPORT_UPDATE` | — | 14d | normal | yes |
| `BRAND_OPPORTUNITY` | brand_opportunities | 7d | normal | yes |
| `BROADCAST` | platform_updates | 7d | normal | yes |
| `SYSTEM` | platform_updates | 7d | normal | yes |

- `BROADCAST` and `SYSTEM` are **intentionally distinct producer streams** (admin broadcasts vs. system/app notifications) that share the `platform_updates` toggle — do not merge them; a merge would silently widen or narrow which stream a toggle controls.
- `SUBSCRIPTION`, `MODERATION`, and `REPORT_UPDATE` are **always delivered and not user-toggleable**: their `preferenceKey` is `null`, meaning no Settings toggle applies and the sender's preference gate does not filter them.
- Unknown types fall back to push-eligible, `normal` priority, 24h TTL — a new producer is never silently dropped because the registry lags. Note this also means a misspelled type sails through with defaults instead of failing loudly; if you add a producer, verify its emitted type normalizes to the intended canonical name.
- `LEGAL` (legacy) aliases to `POLICY_UPDATE` in both `normalizeNotificationType` (main) and `normalizeType` (edge). Producers may still emit `LEGAL`/`legal`; they inherit `POLICY_UPDATE`'s full spec (preference key, TTL, priority, eligibility).
- `SECURITY` / `ACCOUNT_UPDATE` are **high priority** only (`android.priority=high`); iOS is always `apns-priority=5` (data-only payload, provider rules).

## Semantics

- **Preference key**: the column on `user_notification_preferences` that gates this type in the `send-push` edge function. Multiple types may share a key — one Settings toggle then controls all of them (e.g., `SECURITY` + `ACCOUNT_UPDATE` → `security_alerts`). See `docs/notifications/USER_PREFERENCES.md`.
- **Default TTL**: the default lifetime for a notification of this type (used for `Notification.expiresAt`). Enforcement/evaluation happens through the delivery-ledger sweeps — see `docs/notifications/DATA_MODEL.md` and `docs/notifications/RETRY_AND_RECOVERY.md`.
- **Priority**: `high` reserves Android high-priority delivery for time-sensitive types; everything else is `normal`.

## Content

- Title/body are server-side (from the producing RPC). The push payload carries `notificationId`, `type`, `route`, `title`, `body`, `schemaVersion` (currently `"1"`) — no sensitive raw content.
- Deep-link route is built by `buildNotificationRoute` (`src/lib/notifications/routes.ts`) and validated by `isSafeInternalRoute` (same-origin relative paths only).

## Quiet hours exemptions

`SECURITY` and `ACCOUNT_UPDATE` are never deferred by quiet hours (policy) — see `202611010002_quiet_hours.sql` and `notification_quiet_hours_next_allowed`. Quiet hours defer delivery (set `next_attempt_at`) rather than dropping; the per-user configuration and RPCs are documented in `docs/notifications/USER_PREFERENCES.md`.

## Maintenance: adding a type

1. Add the type to `SPECS` in `src/lib/notifications/types.ts` (and `ALIASES` if it has legacy names).
2. Mirror the preference/priority halves in `supabase/functions/send-push/types.ts` (`PREFERENCE_KEYS`, `TYPE_PRIORITY`).
3. If the type uses a new preference key, add the column to `user_notification_preferences` (migration) and wire the Settings UI; if it reuses an existing key, no migration is needed.
4. Update the admin/mobile type mirrors in the same change.
5. Run `src/lib/notifications/edge-mirror.test.ts` (and the type suites) — the mirror test fails on any registry↔sender disagreement.

## Status

Implemented and exercised by tests (`src/lib/notifications/types.test.ts`, `delivery-states.test.ts`; edge mirror `edge-mirror.test.ts`).
Last reviewed: 2026-11-14.
