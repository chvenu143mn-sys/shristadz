-- 20260905101511_h332_platform_events_retention.sql
-- H3-32: platform_events (created 20260905100900) had no retention — diagnostic
-- rows accumulate unbounded. Add cleanup_platform_events() deleting rows older
-- than 30 days plus a weekly pg_cron sweep, mirroring the cleanup_push_queue
-- pattern (off-peak Sunday 04:30, WHERE NOT EXISTS guard so re-apply is safe).
-- Explicit per-role revokes: clients must never call the sweeper (log writes go
-- through log_platform_event, which is service-role-only).
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: select cron.unschedule('cleanup_platform_events'); drop function public.cleanup_platform_events();

create or replace function public.cleanup_platform_events()
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $function$
  delete from public.platform_events
  where created_at < now() - interval '30 days';
$function$;

revoke all on function public.cleanup_platform_events() from public;
revoke all on function public.cleanup_platform_events() from anon, authenticated;
grant execute on function public.cleanup_platform_events() to service_role;

select cron.schedule(
  'cleanup_platform_events',
  '30 4 * * 0',
  $$select public.cleanup_platform_events();$$
)
where not exists (select 1 from cron.job where jobname = 'cleanup_platform_events');
