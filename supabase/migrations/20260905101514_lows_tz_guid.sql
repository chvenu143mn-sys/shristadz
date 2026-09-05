-- 20260905101514_lows_tz_guid.sql
-- LOWs (cheap only):
-- H3-28: create_upload_session's daily cap compared "createdAt" against
--   (now() at time zone 'utc')::date — a date that re-interprets midnight in
--   the session TimeZone, so the 20/day cap boundary drifts per connection TZ.
--   Normalize to an explicit UTC day boundary:
--   "createdAt" >= date_trunc('day', now() at time zone 'utc').
--   (Assumes live TimeZone is UTC, the Supabase default — flagged for verify.)
-- H3-37: videos_pending_bunny_delete listed REMOVED rows with no resolvable
--   Bunny guid (NULL bunny_guid and no guid embedded in videoUrl), which the
--   bunny-cleanup Edge Function can never action. Exclude NULL-guid rows via
--   coalesce(bunny_guid, guid-from-videoUrl) IS NOT NULL. View change only
--   (no platform_events logging); columns + grants unchanged.
-- Bodies based on 20260905100500_gf21_upload_idempotency.sql and
-- 20260905100400_gf07_video_bunny_delete_tracking.sql.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260905100500 create_upload_session + 20260905100400 view.

create or replace function public.create_upload_session(p_guid text, p_idempotency_key text default null)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_daily int := 20;
  v_today_count int;
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
begin
  if v_uid is null then
    return false;
  end if;
  if p_guid !~ '^[a-zA-Z0-9-]{8,64}$' then
    return false;
  end if;

  -- Idempotent replay: same user + key already bound -> success, no new row.
  if v_key is not null then
    if exists (select 1 from public."VideoUpload" where idempotency_key = v_key and "userId" = v_uid) then
      return true;
    end if;
  end if;

  delete from public."VideoUpload"
  where "userId" = v_uid
    and "status" = 'pending'
    and "createdAt" < now() - interval '24 hours';

  select count(*) into v_today_count
  from public."VideoUpload"
  where "userId" = v_uid
    and "createdAt" >= date_trunc('day', now() at time zone 'utc');
  if v_today_count >= v_daily then
    return false;
  end if;

  begin
    insert into public."VideoUpload" ("guid", "userId", idempotency_key)
    values (p_guid, v_uid, v_key)
    on conflict ("guid") do nothing;
  exception when others then
    return false;
  end;
  if exists (select 1 from public."VideoUpload" where "guid" = p_guid and "userId" = v_uid) then
    return true;
  end if;
  return false;
end;
$function$;

revoke all on function public.create_upload_session(text, text) from public;
grant execute on function public.create_upload_session(text, text) to authenticated, service_role;

-- Retire the 1-arg overload so app calls using named notation resolve to the new
-- 2-arg version via its default (route calls with { p_guid } — verified).

-- DONE 2026-09-05 (no further app change needed): the create-upload route now
-- checks for an existing pending row by key BEFORE minting and resumes the SAME
-- guid with fresh TUS credentials (see route.test.ts); usePublish mints the key
-- at file-pick time. True replay without a second Bunny object.
drop function if exists public.create_upload_session(text);

-- FOLLOW-UP: full replay-same-guid needs an app change (send the key BEFORE Bunny
-- mint so the RPC can return the existing guid; requires a text return type).

create or replace view public.videos_pending_bunny_delete as
select "id", "creatorId", "videoUrl", bunny_guid, "deletedAt"
  from public."Video"
 where "status" = 'REMOVED'
   and bunny_deleted is distinct from true
   and coalesce(bunny_guid, substring("videoUrl" from 'b-cdn\.net/([0-9a-f-]{36})/')) is not null;

revoke all on table public.videos_pending_bunny_delete from public, anon, authenticated;
grant select on table public.videos_pending_bunny_delete to service_role;
