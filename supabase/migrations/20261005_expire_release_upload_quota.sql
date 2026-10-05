-- 20261005_expire_release_upload_quota.sql
-- FIX: expiring a stale pending VideoUpload session must also refund the
-- monthly upload slot reserved at create-upload time. Previously
-- expire_video_upload_sessions() marked rows 'expired' but left the
-- UsageCounter incremented, so every abandoned upload burned a slot until
-- month rollover (FREE = 4/mo — one abandon = 25% of quota).
-- The cleanup Edge Function deletes the Bunny object but never touched quota.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905100300_gf06_expire_video_upload_sessions.sql
-- expire_video_upload_sessions() definition.

create or replace function public.expire_video_upload_sessions()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_count int;
  v_row record;
  v_period text := to_char((now() at time zone 'utc'), 'YYYY-MM');
begin
  for v_row in
    select "userId"
      from public."VideoUpload"
     where "status" = 'pending'
       and "createdAt" < now() - interval '24 hours'
  loop
    -- Refund one slot in the CURRENT period. Sessions older than the period
    -- boundary reserved against a prior month's counter; decrementing the
    -- current period there would be wrong, so only refund when the counter
    -- row for the current period exists and is positive. Never below zero.
    update public."UsageCounter"
       set used = greatest(0, used - 1), "updatedAt" = now()
     where "userId" = v_row."userId"
       and period = v_period
       and metric = 'video_upload'
       and used > 0;
  end loop;

  update public."VideoUpload"
     set "status" = 'expired'
   where "status" = 'pending'
     and "createdAt" < now() - interval '24 hours';
  get diagnostics v_count = row_count;
  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.expire_video_upload_sessions() from public;
grant execute on function public.expire_video_upload_sessions() to service_role;
