# Campaigns / Broadcasts

Status: **implemented** (2026-11-02): draft → approval → schedule → delivery. Broadcast compose (direct send) remains as before.

## What ships

### Direct broadcast (pre-existing)
- Admin `POST /api/notifications` sends immediately (all/specific/test), idempotency key per batch, chunked inserts, audit-logged, 100k cap.

### Campaign workflow (new)
- **DB** (`202611020002_campaigns.sql`):
  - `notification_campaigns` table: title/body/destination, audience (all/specific/test), user_ids, segment (future), status machine (draft → pending_approval → approved → scheduled → sending → completed/cancelled/expired), batch_size, throttle_ms, schedule_at, timezone, expires_at, created_by/approved_by/approved_at, timestamps.
  - RPCs (admin-only, `auth.uid()`-gated): `create_notification_campaign`, `submit_notification_campaign`, `approve_notification_campaign` (self-approval blocked), `schedule_notification_campaign`, `cancel_notification_campaign`, `list_notification_campaigns`.
  - `process_notification_campaigns(p_batch)` — pg_cron every 5 minutes; selects due approved/scheduled campaigns, inserts one Notification per recipient (reuses the broadcast shape so the AFTER INSERT dispatch trigger fires), honors batch size + throttle (one batch per invocation when throttled), marks completed when the audience is fully processed.
- **Admin UI** at `/campaigns`: create draft, submit, approve, schedule (ISO), cancel; stat cards; DataTable with per-status actions; audit logs via `logAdminAction`.

## Verified

Behavioral test in a rolled-back transaction: an approved campaign targeting 3 users →
3 Notifications created (type broadcast, campaignId payload) → status completed with `completed_at`.

## Guardrails

- Approval is a distinct action from creation; a creator cannot approve their own campaign.
- All privileged actions are audit-logged.
- Rate-limit registry covers `/api/campaigns` and `/api/campaigns/[id]`.
- Emergency cancel available while draft/pending/approved/scheduled/sending.

## Residual

- Audience segments beyond all/specific/test (segment column reserved).
- Campaign analytics page is implemented (admin /campaigns table shows Sent/Accepted/Opened/Clicked/In-app read per campaign via `get_campaign_stats`).
