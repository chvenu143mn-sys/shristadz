-- 202611270002_upload_allowance.sql
--
-- Phase 3: one upload authority.
--
-- Adds the fingerprint and transcode columns, the two REMOVED-scoped partial
-- indexes, the allowance resolver, and replaces create_upload_session with the
-- five-argument version that owns the monthly reservation. The old two-argument
-- signature is dropped in the same transaction: create or replace with a new
-- argument list only adds an overload, and the old one is the client-callable
-- path that skips the hold check.
--
-- The daily check counts "VideoUpload" rows, not "Video" rows, because the
-- published row lags the upload by one request.
--
-- Hand-applied via SQL editor / MCP. NOT safe for ORM schema-sync tooling.

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------
alter table public."Video" add column if not exists "transcodeFinishedAt" timestamptz;
alter table public."Video" add column if not exists "assetFingerprint" text;
alter table public."Video" add column if not exists "captionFingerprint" text;
alter table public."Video" add column if not exists "coverFingerprint" text;

alter table public."VideoUpload" add column if not exists "transcodeFinishedAt" timestamptz;
alter table public."VideoUpload" add column if not exists "assetFingerprint" text;

-- Equality probes into a partial index instead of a scan of "Video".
create index if not exists "Video_removed_asset_fp_idx"
  on public."Video" ("creatorId", "assetFingerprint")
  where status = 'REMOVED' and "assetFingerprint" is not null;

create index if not exists "Video_removed_caption_fp_idx"
  on public."Video" ("creatorId", "captionFingerprint", "coverFingerprint")
  where status = 'REMOVED' and "captionFingerprint" is not null
    and "coverFingerprint" is not null;

-- ---------------------------------------------------------------------------
-- 2. _upload_block_reason(...) — private
-- ---------------------------------------------------------------------------
--
-- The only place the precedence is written: suspended, then hold, then monthly,
-- then daily, then allowed.
--
-- Hold terms:
--   live hold      — "endsAt" > now().
--   enforcing hold — a live hold with source 'ADMIN', or a live
--                    'STRIKE_THRESHOLD' hold while the creator still has at
--                    least three live strikes.
--   latest hold    — the enforcing hold with the greatest "endsAt"; ties broken
--                    by "startsAt" desc.
create or replace function public._upload_block_reason(
  p_user_id text,
  p_plan_limit int,
  p_daily_limit int
) returns jsonb
language plpgsql
stable
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_role text;
  v_monthly_used int := 0;
  v_daily_used int := 0;
  v_live int := 0;
  v_reason text := null;
  v_hold_ends timestamptz := null;
  v_hold public."CreatorUploadHold"%rowtype;
begin
  select role into v_role from public."User" where id = p_user_id;

  select used into v_monthly_used
    from public."UsageCounter"
   where "userId" = p_user_id
     and period = to_char(now() at time zone 'utc','YYYY-MM')
     and metric = 'video_upload';
  v_monthly_used := coalesce(v_monthly_used, 0);

  -- "VideoUpload"."userId" is uuid (an auth id), while the RPCs speak text like
  -- the rest of the app's User ids; the cast is on the parameter so the index on
  -- "userId" still applies.
  select count(*) into v_daily_used
    from public."VideoUpload"
   where "userId" = p_user_id::uuid
     and "createdAt" >= date_trunc('day', now() at time zone 'utc');

  select count(*) into v_live
    from public."CreatorStrike"
   where "creatorId" = p_user_id
     and "createdAt" > now() - interval '90 days';

  select h.* into v_hold
    from public."CreatorUploadHold" h
   where h."creatorId" = p_user_id
     and h."endsAt" > now()
     and (h.source = 'ADMIN' or v_live >= 3)
   order by h."endsAt" desc, h."startsAt" desc
   limit 1;

  if v_hold.id is not null then
    v_hold_ends := v_hold."endsAt";
  end if;

  if v_role = 'SUSPENDED' then
    v_reason := 'ACCOUNT_SUSPENDED';
  elsif v_hold.id is not null then
    v_reason := 'UPLOAD_HOLD';
  elsif v_monthly_used >= coalesce(p_plan_limit, 0) then
    v_reason := 'PLAN_QUOTA_EXHAUSTED';
  elsif v_daily_used >= coalesce(p_daily_limit, 0) then
    v_reason := 'DAILY_LIMIT_REACHED';
  end if;

  return jsonb_build_object(
    'reason', v_reason,
    'holdEndsAt', v_hold_ends,
    'monthly', jsonb_build_object(
      'used', v_monthly_used,
      'limit', p_plan_limit,
      'remaining', greatest(0, coalesce(p_plan_limit, 0) - v_monthly_used)
    ),
    'daily', jsonb_build_object(
      'used', v_daily_used,
      'limit', p_daily_limit,
      'remaining', greatest(0, coalesce(p_daily_limit, 0) - v_daily_used)
    ),
    'liveStrikes', v_live
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. resolve_upload_allowance(...) — one call serves the pre-check and the page
-- ---------------------------------------------------------------------------
create or replace function public.resolve_upload_allowance(
  p_user_id text,
  p_plan_limit int,
  p_daily_limit int
) returns jsonb
language plpgsql
stable
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_allowance jsonb;
  v_approvals int := 0;
  v_hold jsonb;
begin
  v_allowance := public._upload_block_reason(p_user_id, p_plan_limit, p_daily_limit);

  select count(*) into v_approvals
    from public."CreatorModerationVerdict" v
   where v."creatorId" = p_user_id
     and v.outcome = 'APPROVED'
     and v."createdAt" > coalesce(
           (select max(s."createdAt") from public."CreatorStrike" s
             where s."creatorId" = p_user_id),
           '-infinity'::timestamptz);

  -- The same latest enforcing hold _upload_block_reason reports.
  select jsonb_build_object(
           'startsAt', h."startsAt",
           'endsAt', h."endsAt",
           'source', h.source,
           'reason', h.reason
         )
    into v_hold
    from public."CreatorUploadHold" h
   where h."creatorId" = p_user_id
     and h."endsAt" > now()
     and (h.source = 'ADMIN'
          or (h.source = 'STRIKE_THRESHOLD' and v_allowance->>'liveStrikes' is not null
              and (v_allowance->>'liveStrikes')::int >= 3))
   order by h."endsAt" desc, h."startsAt" desc
   limit 1;

  return v_allowance || jsonb_build_object(
    'autoPublishEligible', public.creator_auto_publish_eligible(p_user_id),
    'approvalsSinceStrike', v_approvals,
    'hold', v_hold
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. create_upload_session(p_user_id, p_guid, p_idempotency_key, p_plan_limit,
--    p_daily_limit) -> jsonb
-- ---------------------------------------------------------------------------
--
-- The only caller of reserve_video_upload and the only writer of the monthly
-- counter.
create or replace function public.create_upload_session(
  p_user_id text,
  p_guid text,
  p_idempotency_key text,
  p_plan_limit int,
  p_daily_limit int
) returns jsonb
language plpgsql
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_key text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_existing text;
  v_allowance jsonb;
  v_reason text;
  v_inserted int := 0;
  r record;
begin
  -- A null caller or a nonsense daily limit is a programming error, never a
  -- user-triggered state: fail closed with no reason token, which the route
  -- maps to 500.
  if p_user_id is null or p_daily_limit is null or p_daily_limit < 1 then
    return jsonb_build_object('ok', false);
  end if;

  if p_guid !~ '^[a-zA-Z0-9-]{8,64}$' then
    return jsonb_build_object('ok', false);
  end if;

  -- Idempotent replay first: a resumed upload must still succeed even if a
  -- hold was placed meanwhile. It reserves nothing, mints nothing and releases
  -- nothing.
  if v_key is not null then
    select "guid" into v_existing
      from public."VideoUpload"
     where idempotency_key = v_key
       and "userId" = p_user_id::uuid
     limit 1;

    if v_existing is not null then
      return jsonb_build_object('ok', true, 'guid', v_existing, 'replayed', true);
    end if;
  end if;

  -- Abandoned sessions older than 24 hours are deleted and their slot is
  -- refunded. release_video_upload decrements exactly one slot, so the refund
  -- runs once per deleted row from the CURRENT month — never once per run and
  -- never for zero rows. Rows from a closed period are still deleted but are
  -- dropped from the loop, because refunding one would credit the wrong month.
  for r in
    with deleted as (
      delete from public."VideoUpload"
       where "userId" = p_user_id::uuid
         and "createdAt" < now() - interval '24 hours'
         and status = 'pending'
       returning "createdAt"
    )
    select "createdAt" from deleted
     where "createdAt" >= date_trunc('month', now() at time zone 'utc')
  loop
    perform public.release_video_upload(p_user_id);
  end loop;

  v_allowance := public._upload_block_reason(p_user_id, p_plan_limit, p_daily_limit);
  v_reason := v_allowance->>'reason';

  if v_reason is not null then
    return jsonb_build_object('ok', false, 'reason', v_reason);
  end if;

  -- The check and the reservation are separate reads, so this can still lose a
  -- concurrent race. Nothing was reserved on that path, so nothing is released.
  if not public.reserve_video_upload(p_user_id, p_plan_limit) then
    return jsonb_build_object('ok', false, 'reason', 'PLAN_QUOTA_EXHAUSTED');
  end if;

  begin
    insert into public."VideoUpload" ("guid", "userId", idempotency_key)
    values (p_guid, p_user_id::uuid, v_key)
    on conflict ("guid") do nothing;

    get diagnostics v_inserted = row_count;
  exception when others then
    -- This function owns the reservation, so it also owns the refund when it
    -- created no row. A route never compensates.
    perform public.release_video_upload(p_user_id);
    return jsonb_build_object('ok', false);
  end;

  if v_inserted = 0 then
    perform public.release_video_upload(p_user_id);

    -- The guid already belongs to this user: a legitimate re-bind of a session
    -- that was created (and charged) earlier.
    if exists (
      select 1 from public."VideoUpload"
       where "guid" = p_guid and "userId" = p_user_id::uuid
    ) then
      return jsonb_build_object('ok', true, 'guid', p_guid, 'replayed', false);
    end if;

    return jsonb_build_object('ok', false);
  end if;

  return jsonb_build_object('ok', true, 'guid', p_guid, 'replayed', false);
end;
$$;

-- The old client-callable signature must not survive: it skips the hold check
-- and is still reachable from an older deployment.
drop function if exists public.create_upload_session(text, text);

revoke all on function public.create_upload_session(text,text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.create_upload_session(text,text,text,integer,integer) to service_role;

revoke all on function public.resolve_upload_allowance(text,integer,integer) from public, anon, authenticated;
grant execute on function public.resolve_upload_allowance(text,integer,integer) to service_role;

revoke all on function public._upload_block_reason(text,integer,integer) from public, anon, authenticated;

/*
-- ---------------------------------------------------------------------------
-- Restore block: the previous two-argument create_upload_session, verbatim from
-- 20260905101514_lows_tz_guid.sql. Run this BEFORE redeploying a build that
-- still calls the old signature. It is intentionally commented out.
-- ---------------------------------------------------------------------------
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
*/

-- Rollback:
--   run the restore block above, then
--   drop function public.resolve_upload_allowance(text,integer,integer);
--   drop function public._upload_block_reason(text,integer,integer);
--   drop index public."Video_removed_caption_fp_idx";
--   drop index public."Video_removed_asset_fp_idx";
--   alter table public."VideoUpload" drop column "assetFingerprint";
--   alter table public."VideoUpload" drop column "transcodeFinishedAt";
--   alter table public."Video" drop column "coverFingerprint";
--   alter table public."Video" drop column "captionFingerprint";
--   alter table public."Video" drop column "assetFingerprint";
--   alter table public."Video" drop column "transcodeFinishedAt";
