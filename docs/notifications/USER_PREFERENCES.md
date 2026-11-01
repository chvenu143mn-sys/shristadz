# User Preferences (notification controls)

## Model

- Per-user preference rows in `user_notification_preferences` — server-side source of truth.
- Access via RPCs: `get_my_notification_preferences` / `set_my_notification_preferences` (main app routes under `src/app/api/push/preferences/route.ts`).
- Preference key mapping lives in `TYPE_PREF_MAP` (`supabase/functions/send-push/types.ts`): each type maps to one toggle (e.g. `LIKE` → `likes`).

## Existing toggles (server columns)

`brand_opportunities`, `comments`, `creator_updates`, `followers`, `legal_updates_push`, `likes`, `marketing_email`, `mentions`, `platform_updates`, `price_drops`, `product_updates`, `security_alerts`.

- In-app + push preview are controlled by the same toggles today (the "in-app vs push" split is a future refinement — see roadmap note below).
- `SUBSCRIPTION`, `MODERATION`, `REPORT_UPDATE` have no toggle: they always deliver (system-critical).

## Quiet hours (2026-11-01)

- Table `notification_quiet_hours`: per-user `enabled`, `timezone`, `start_minute`/`end_minute` (minute of day, user-local), `days` (Sun=0..Sat=6), `exempt_types`.
- RPCs: `get_my_quiet_hours` / `set_my_quiet_hours` (owner-scoped).
- Enforcement in `send-push`: inside window + non-exempt type → defer (set `next_attempt_at`), never drop. `SECURITY`/`ACCOUNT_UPDATE` always exempt.

## Device-level permission

- PWA: browser permission state (`push_subscriptions`).
- Native: `device_registrations.permission_state` (granted/denied/provisional/not_determined). OS permission ≠ consent to every category — the toggles above are separate.

## Roadmap (not yet implemented)

- Split in-app vs push per category.
- Quiet-hours UI in the main app settings (backend + RPCs done).
- Lock-screen preview/privacy toggle.
