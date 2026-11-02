# Notification Types (registry)

The canonical type registry lives in code and is the single source of truth:

- Main app: `src/lib/notifications/types.ts` (`SPECS`, `normalizeNotificationType`, `getNotificationTypeSpec`)
- Edge sender: `supabase/functions/send-push/types.ts` (`normalizeType`, `TYPE_PREF_MAP`)
- Admin/mobile mirrors: `apps/admin/src/types/database.types.ts` (db types), `apps/mobile/src/features/notifications/types.ts` (mobile mirror)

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

- Unknown types fall back to push-eligible, `normal` priority, 24h TTL — a new producer is never silently dropped because the registry lags.
- `LEGAL` aliases to `POLICY_UPDATE`.
- `SECURITY` / `ACCOUNT_UPDATE` are **high priority** only (`android.priority=high`); iOS is always `apns-priority=5` (data-only payload, provider rules).

## Content

- Title/body are server-side (from the producing RPC). The push payload carries only `notificationId`, `type`, `route`, `title`, `body`, `schemaVersion` — no sensitive raw content.
- Deep-link route is built by `buildNotificationRoute` (`src/lib/notifications/routes.ts`) and validated by `isSafeInternalRoute`.

## Quiet hours exemptions

`SECURITY` and `ACCOUNT_UPDATE` are never deferred by quiet hours (policy) — see `202611010002_quiet_hours.sql` and `notification_quiet_hours_next_allowed`.

## Status

Implemented and exercised by tests (`src/lib/notifications/types.test.ts`, `delivery-states.test.ts`; edge mirror `edge-mirror.test.ts`).
