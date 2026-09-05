-- 20260905101000_gf22_archive_read_notifications.sql
-- GF-22: archive_read_notifications(older_than) moves read notifications past the
-- threshold into notification_archive. Function ONLY — schedule stays commented out
-- until archive consumers are verified (see trigger note below).
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: drop function public.archive_read_notifications(interval); drop table public.notification_archive;

create table if not exists public.notification_archive (
  like public."Notification" including defaults including constraints
);

create index if not exists idx_notification_archive_user_created
  on public.notification_archive ("userId", "createdAt" desc);

alter table public.notification_archive enable row level security;
revoke all on table public.notification_archive from public, anon, authenticated;

create or replace function public.archive_read_notifications(p_older_than interval)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_count int;
begin
  if p_older_than is null or p_older_than < interval '1 day' then
    raise exception 'threshold too small (min 1 day)';
  end if;
  with moved as (
    delete from public."Notification"
     where "isRead" = true
       and "createdAt" < now() - p_older_than
    returning *
  )
  insert into public.notification_archive select * from moved;
  get diagnostics v_count = row_count;
  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.archive_read_notifications(interval) from public;
grant execute on function public.archive_read_notifications(interval) to service_role;

-- TRIGGER NOTE: enable the weekly cron ONLY after (a) archive reads are served
-- from notification_archive (or retention is accepted) and (b) a trial run with
-- interval '180 days' moves a sane row count. Batch deletes hold row locks, so
-- run off-peak and never below the 1-day guard.
-- select cron.schedule(
--   'archive-read-notifications',
--   '0 4 * * 0',
--   $$select public.archive_read_notifications(interval '90 days');$$
-- )
-- where not exists (select 1 from cron.job where jobname = 'archive-read-notifications');
