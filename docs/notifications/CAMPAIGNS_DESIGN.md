# Campaigns / Broadcasts (design)

Status: **partial** — broadcast compose exists; campaign workflow (scheduling, approval, segments) is design.

## What exists (2026-10-31 / 2026-11-01)

- Admin `POST /api/notifications` sends a broadcast (all users / specific ids / test-user) with:
  - validation (title ≤120, body ≤500, allowlisted destination),
  - idempotency key per batch (no double-send on retry),
  - chunked inserts (500/run), audit-logged, 100k recipient cap.
- Broadcast stats via `get_notification_broadcast_stats` (audience, push sent/opened/clicked, in-app read).
- Admin console page: `/notifications` (compose + history).

## Design for full campaigns (not yet implemented)

1. **Campaign table** (`campaign`): draft → approval → scheduled → sending → done/expired; fields: title/body/destination, audience segment, schedule_at, timezone, batch size, throttle, status, created_by/approved_by (nullable).
2. **Approval**: a second admin (separate role) must approve campaigns above a configurable recipient threshold; audit records both actions.
3. **Segments**: platform (web/android/ios), consent opt-in (marketing), verified-subscription status, engagement rules — computed server-side from permitted data only.
4. **Delivery**: reuse the existing broadcast RPC (same idempotency/chunking), but staged through the queue so scheduling is honored; per-recipient rate throttle.
5. **Dry-run / preview**: estimate recipient count before send; dry-run mode inserts nothing.
6. **UI**: extend `/notifications` with a campaigns tab (draft, approve, schedule, pause/resume/cancel, summary).

## Safety

- No raw user DB export to operators; recipient estimates only.
- Emergency kill switch + audit on all privileged actions (matches `ADMIN_OPERATIONS.md`).
