-- 20260905100300_gf06_expire_video_upload_sessions.sql
-- GF-06: expire stale pending VideoUpload sessions (>24h) + daily pg_cron.
-- Bunny object DELETE needs an Edge Function — out of scope, see follow-up note.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: select cron.unschedule('expire-video-upload-sessions'); drop function public.expire_video_upload_sessions();

-- Widen the status check (binding doc allows pending/used only) to include expired.
alter table public."VideoUpload" drop constraint if exists "VideoUpload_status_check";
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'VideoUpload_status_check') then
    alter table public."VideoUpload"
      add constraint "VideoUpload_status_check" check ("status" in ('pending','used','expired'));
  end if;
end $$;

create index if not exists "VideoUpload_pending_created_idx"
  on public."VideoUpload" ("status", "createdAt")
  where "status" = 'pending';

create or replace function public.expire_video_upload_sessions()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_count int;
begin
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

select cron.schedule(
  'expire-video-upload-sessions',
  '0 3 * * *',
  $$select public.expire_video_upload_sessions();$$
)
where not exists (select 1 from cron.job where jobname = 'expire-video-upload-sessions');

-- FOLLOW-UP: expired rows still own Bunny Stream objects. Add a cleanup Edge
-- Function (service-role, Bunny API DELETE by guid) that drains status='expired'
-- rows oldest-first, then deletes them. Until then Bunny orphans accumulate.
