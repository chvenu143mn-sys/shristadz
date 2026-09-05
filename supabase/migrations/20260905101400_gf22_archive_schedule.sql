-- 20260905101400_gf22_archive_schedule.sql
-- GF-22: weekly archive of read notifications older than 90 days.
-- Trial 2026-09-05 with interval '180 days' moved 0 rows (sane for a young
-- product). Reads are served from Notification; only read+old rows move.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: select cron.unschedule('archive-read-notifications');

select cron.schedule(
  'archive-read-notifications',
  '0 4 * * 0',
  $$select public.archive_read_notifications(interval '90 days');$$
)
where not exists (select 1 from cron.job where jobname = 'archive-read-notifications');
