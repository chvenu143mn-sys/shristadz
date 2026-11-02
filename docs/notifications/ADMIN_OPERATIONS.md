# Admin Operations (notification console)

Everything below reads real tables via the service-role client; nothing is fabricated or mocked.

## Pages (added 2026-11-01)

| Page | Route | Source |
|---|---|---|
| Notification overview | `/notifications/overview` | `GET /api/notifications/overview` — counts, queue/ledger by state, provider health |
| Native devices | `/notifications/devices` | `GET /api/notifications/devices` — FCM registrations (token hashes only) |
| Delivery queue | `/notifications/queue` | `GET /api/notifications/queue` — per-device ledger + legacy backlog |

Existing pages: `/notifications` (broadcast compose + history), `/push-health` (web subscriptions).

## Security

- All admin API routes use `requireAdminWithRateLimit` (admin session, gate, rate-limit registry).
- Raw FCM tokens are never returned; only truncated `token_hash`.
- Actions are audit-logged (`logAdminAction`) where they write.

## Read-only today

Queue monitor is **read-only** — retry/replay/cancel actions are intentionally not exposed yet (they require an approved, audited RPC path — planned).

## Roadmap (not yet implemented)

- Retry/replay with audit, test-notification tool, templates, campaigns with approval workflow, provider-health detail page, analytics (open/click funnel).
