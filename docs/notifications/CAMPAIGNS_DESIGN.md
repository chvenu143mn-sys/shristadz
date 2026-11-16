# Campaigns / Broadcasts

Status: **implemented** (2026-11-02, re-verified 2026-11-14): draft → approval
→ schedule → delivery. Broadcast compose (direct send) remains as before.
This is a current-state design record; where it conflicts with the repo, code
wins (AGENTS.md drift law). **Live census 2026-11-14:** `notification_campaigns`
holds 0 rows — the workflow is wired end-to-end but has never been exercised in
production (the RPCs, trigger, and admin UI are all live).

## What ships

### Direct broadcast (pre-existing)

- Admin `POST /api/notifications` sends immediately (all/specific/test),
  idempotency key per batch, chunked inserts, audit-logged, 100k cap. The
  `all` audience excludes `SUSPENDED`/`DELETED`/`DELETION_PENDING` accounts
  (`apps/admin/src/app/api/notifications/route.ts`).

### Campaign workflow (new)

- **DB** (`202611020002_campaigns.sql`, fixes in `202611140003`):
  - `notification_campaigns` table: title/body/destination, audience
    (all/specific/test), user_ids, segment (future), status machine
    (draft → pending_approval → approved → scheduled → sending →
    completed/cancelled/expired), batch_size, throttle_ms, schedule_at,
    timezone, expires_at, created_by/approved_by/approved_at, timestamps.
  - RPCs (admin-only; **all six** call `campaign_require_admin`):
    `create_notification_campaign` (draft), `submit_notification_campaign`
    (→ pending_approval), `approve_notification_campaign` (→ approved;
    self-approval blocked), `schedule_notification_campaign` (→ scheduled),
    `cancel_notification_campaign` (→ cancelled; allowed from
    draft/pending_approval/approved/scheduled/sending), `list_notification_campaigns`.
  - `process_notification_campaigns(p_batch)` — pg_cron every 5 minutes:
    selects **due, unexpired** approved/scheduled/sending campaigns, marks
    them `sending` (so the state is reachable), inserts one `Notification`
    per recipient (type `broadcast`, `campaignId` payload) so the AFTER INSERT
    dispatch trigger fires, honors batch size + throttle (one batch per
    invocation when throttled), and marks `completed` when the audience is
    fully processed. The `all` audience **excludes suspended/deleted
    accounts** (parity with direct broadcast). Campaigns past `expires_at`
    are transitioned to `expired` rather than skipped forever.
- **Admin UI** at `/campaigns`: create draft, submit, approve, schedule
  (ISO), cancel; stat cards; DataTable with per-status actions; audit logs via
  `logAdminAction`.

## Broad-cast shape

Both paths insert a `Notification` row with `type = 'broadcast'`, `title`,
`body`, `isRead = false`, `createdAt = now()`, and `data` containing
`destination` (relative path or null) and — for campaigns — `campaignId`.
Delivery happens via the shared AFTER INSERT trigger
(`dispatch_push_on_notification`, attached in `202611140006`) → queue →
`send-push`. Campaign inserts therefore follow exactly the same dispatch path
as direct broadcasts.

## Verified

Behavioral test in a rolled-back transaction: an approved campaign targeting 3
users → 3 Notifications created (type broadcast, campaignId payload) → status
completed with `completed_at`. (Throttle/resume, expiry transition, cancel-during-
sending, and audience-parity are covered by `202611140003`; automated
regression coverage is a follow-up.)

## Guardrails

- Approval is a distinct action from creation; a creator cannot approve their
  own campaign (approver must differ from `created_by`).
- All privileged actions are audit-logged (`logAdminAction`).
- Rate-limit registry covers `/api/campaigns` and `/api/campaigns/[id]`.
- Cancel is available while draft/pending_approval/approved/scheduled/sending;
  rows already inserted before a cancel still dispatch (the cancel stops
  future batches, not already-inserted rows).
- `list_notification_campaigns()` is admin-gated (RPC guard), not just the API
  route — direct Supabase RPC calls by `authenticated` are blocked.
- Deployment: `pg_cron` runs the processor every 5 minutes (no Vercel cron);
  the extension/registration must exist in the hand-apply environment.

## Residual

- Audience segments beyond all/specific/test (segment column reserved).
- Analytics per campaign (Sent/Accepted/Opened/Clicked/In-app read) is live via
  `get_campaign_stats` (service-role); data source is `notification_deliveries`
  + `notification_events` joined through `data->>'campaignId'`.
- Idempotency for concurrent processor invocations is best-effort (campaign-origin
  dedupe via `NOT EXISTS` on `campaignId`); a hard idempotency key per
  (user, campaign) is a follow-up.

Last reviewed: 2026-11-14.
