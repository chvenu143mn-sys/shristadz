-- 202611270001_creator_trust_ledger.sql
--
-- Phase 3 creator trust: the append-only verdict ledger, the strike and hold
-- tables, the admin-managed auto-publish override, and the three ledger
-- functions every moderation surface calls.
--
-- Additive throughout: new tables, indexes and functions plus one nullable
-- column on "User". No existing definition is replaced and no signature
-- changes, so this migration is executable on its own and is applied first.
--
-- Hand-applied via SQL editor / MCP. NOT safe for ORM schema-sync tooling.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

-- One row per human moderation verdict. Never updated.
--
-- The unique key is the action key, not "videoId": PUBLISHED -> FLAGGED ->
-- PUBLISHED must write two APPROVED rows for one video, so a unique index on
-- "videoId" alone would silently drop the second and the approval streak would
-- never rise.
create table if not exists public."CreatorModerationVerdict" (
  id          uuid primary key default gen_random_uuid(),
  "videoId"   text not null,
  "creatorId" text not null,
  outcome     text not null check (outcome in ('APPROVED','REJECTED','REMOVED')),
  "actorId"   text not null,
  reason      text,
  "actionKey" text not null,
  "createdAt" timestamptz not null default now()
);

create index if not exists "CreatorModerationVerdict_creator_created_idx"
  on public."CreatorModerationVerdict" ("creatorId", "createdAt" desc);

create unique index if not exists "CreatorModerationVerdict_action_video_uidx"
  on public."CreatorModerationVerdict" ("actionKey", "videoId");

-- One row per moderation action that removes content, keyed by the action.
-- 200 videos removed in one bulk action write one row, not 200.
create table if not exists public."CreatorStrike" (
  id          uuid primary key default gen_random_uuid(),
  "creatorId" text not null,
  "actionKey" text not null,
  "videoId"   text,
  reason      text not null,
  "createdAt" timestamptz not null default now(),
  unique ("creatorId", "actionKey")
);

create index if not exists "CreatorStrike_creator_created_idx"
  on public."CreatorStrike" ("creatorId", "createdAt" desc);

-- "endsAt" is the only expiry. Lifting a hold sets "endsAt" to now(); the row
-- is never deleted, so the history stays.
create table if not exists public."CreatorUploadHold" (
  id          uuid primary key default gen_random_uuid(),
  "creatorId" text not null,
  "startsAt"  timestamptz not null default now(),
  "endsAt"    timestamptz not null,
  source      text not null check (source in ('STRIKE_THRESHOLD','ADMIN')),
  reason      text not null,
  "createdBy" text
);

create index if not exists "CreatorUploadHold_creator_ends_idx"
  on public."CreatorUploadHold" ("creatorId", "endsAt" desc);

alter table public."CreatorModerationVerdict" enable row level security;
alter table public."CreatorStrike" enable row level security;
alter table public."CreatorUploadHold" enable row level security;

-- No policies: only the security-definer functions below read these tables.
revoke all on public."CreatorModerationVerdict" from anon, authenticated;
revoke all on public."CreatorStrike" from anon, authenticated;
revoke all on public."CreatorUploadHold" from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Admin-managed auto-publish override
-- ---------------------------------------------------------------------------
--
-- Created here, not in migration 2, because creator_auto_publish_eligible
-- below reads it and this migration must be executable on its own.
alter table public."User" add column if not exists "autoPublishOverride" text
  check ("autoPublishOverride" in ('GRANT','REVOKE'));

-- The trigger is the real gate. The column revoke documents intent only: the
-- live table-level GRANT UPDATE ON public."User" keeps the column privilege
-- true, so has_column_privilege still reports TRUE.
revoke update ("autoPublishOverride") on public."User" from anon, authenticated;

create or replace function public.protect_user_autopublish_override()
returns trigger
language plpgsql
as $$
begin
  if auth.role() <> 'service_role'
     and NEW."autoPublishOverride" is distinct from OLD."autoPublishOverride" then
    raise exception 'autoPublishOverride is admin-managed';
  end if;

  return NEW;
end;
$$;

drop trigger if exists tr_user_autopublish_protect on "User";
create trigger tr_user_autopublish_protect
  before update on "User"
  for each row
  execute function public.protect_user_autopublish_override();

-- ---------------------------------------------------------------------------
-- 3. creator_auto_publish_eligible(text)
-- ---------------------------------------------------------------------------
--
-- The only definition of the approval streak and the override. It is
-- deliberately blind to role and holds; the publisher composes those.
create or replace function public.creator_auto_publish_eligible(p_creator_id text)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_eligible boolean;
begin
  select coalesce(
           case o."autoPublishOverride"
             when 'GRANT'  then true
             when 'REVOKE' then false
             else (select count(*) from public."CreatorModerationVerdict" v
                    where v."creatorId" = p_creator_id
                      and v.outcome = 'APPROVED'
                      and v."createdAt" > coalesce(
                            (select max(s."createdAt") from public."CreatorStrike" s
                              where s."creatorId" = p_creator_id), '-infinity'::timestamptz)
                  ) >= 10            -- AUTO_PUBLISH_APPROVALS
           end, false)
    into v_eligible
    from public."User" o
   where o.id = p_creator_id;

  return coalesce(v_eligible, false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. _record_strike(...) — private helper
-- ---------------------------------------------------------------------------
--
-- Locks the "User" row first: a partial unique index on "open hold" is
-- impossible, so the row lock is what serialises two concurrent third strikes.
create or replace function public._record_strike(
  p_creator_id text,
  p_video_id text,
  p_action_key text,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_inserted int := 0;
  v_live int := 0;
  v_hold_inserted int := 0;
begin
  perform 1 from public."User" where id = p_creator_id for update;

  -- "reason" is not null and a reasonless removal is legal today, so the
  -- fallback is required or the whole adjudication aborts.
  insert into public."CreatorStrike" ("creatorId","actionKey","videoId",reason)
  values (p_creator_id, p_action_key, p_video_id,
          coalesce(nullif(btrim(p_reason), ''), 'Moderation action'))
  on conflict ("creatorId","actionKey") do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted = 1 then
    select count(*) into v_live
      from public."CreatorStrike"
     where "creatorId" = p_creator_id
       and "createdAt" > now() - interval '90 days';

    if v_live >= 3 then
      if not exists (
        select 1 from public."CreatorUploadHold"
         where "creatorId" = p_creator_id
           and source = 'STRIKE_THRESHOLD'
           and "endsAt" > now()
      ) then
        insert into public."CreatorUploadHold"
          ("creatorId","endsAt",source,reason,"createdBy")
        values (
          p_creator_id,
          now() + interval '90 days',
          'STRIKE_THRESHOLD',
          format('Automatic upload hold after %s strikes within 90 days.', v_live),
          null
        );
        get diagnostics v_hold_inserted = row_count;
      end if;
    end if;
  end if;

  return jsonb_build_object('strike', v_inserted = 1, 'hold', v_hold_inserted = 1);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. record_moderation_verdict(...) — single-video adjudication
-- ---------------------------------------------------------------------------
create or replace function public.record_moderation_verdict(
  p_video_id text,
  p_expected_status text,
  p_status text,
  p_decision text,
  p_reason text,
  p_action_key text,
  p_actor_id text
) returns jsonb
language plpgsql
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_before text;
  v_creator text;
  v_outcome text;
  v_verdict_rows int := 0;
  v_verdict boolean := false;
  v_flag text;
  v_strike jsonb;
  v_strike_written boolean := false;
  v_live int := 0;
  v_hold_ends timestamptz;
begin
  select status, "creatorId" into v_before, v_creator
    from public."Video"
   where id = p_video_id
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  -- Optimistic concurrency: the route keeps the authoritative transition
  -- table, so this RPC only re-checks the row it read.
  if v_before is distinct from p_expected_status then
    return jsonb_build_object('ok', false, 'error', 'STATUS_CHANGED');
  end if;

  -- Derive the ledger outcome before any write so an unknown decision cannot
  -- violate the ledger's check constraint and abort the transaction.
  if p_decision is not null then
    v_outcome := case p_decision
      when 'MANUAL_APPROVED' then 'APPROVED'
      when 'MANUAL_REJECTED' then 'REJECTED'
      when 'MANUAL_REMOVED'  then 'REMOVED'
    end;

    if v_outcome is null then
      return jsonb_build_object('ok', false, 'error', 'UNKNOWN_DECISION');
    end if;
  end if;

  if p_decision is null then
    -- A null decision is a pure status move: it must not clear a decision or a
    -- reason that a previous verdict wrote.
    update public."Video" set status = p_status where id = p_video_id;
  else
    update public."Video"
       set status = p_status,
           "moderatedAt" = now(),
           "moderationDecision" = p_decision,
           "rejectionReason" = case
             when p_status = 'PUBLISHED' then null
             when nullif(btrim(p_reason), '') is not null
              and p_status in ('REJECTED','REMOVED')
             then btrim(p_reason)
             else "rejectionReason"
           end
     where id = p_video_id;
  end if;

  -- A legacy video with no "creatorId" cannot be attributed; it still moves
  -- status, but it writes no ledger row.
  if p_decision is not null and v_creator is not null then
    insert into public."CreatorModerationVerdict"
      ("videoId","creatorId",outcome,"actorId",reason,"actionKey")
    values (
      p_video_id,
      v_creator,
      v_outcome,
      p_actor_id,
      nullif(btrim(p_reason), ''),
      p_action_key
    )
    on conflict do nothing;

    get diagnostics v_verdict_rows = row_count;
    v_verdict := v_verdict_rows = 1;

    if v_outcome in ('REJECTED','REMOVED') then
      select value into v_flag
        from public."AppSetting"
       where key = 'strike_enforcement_enabled'
       limit 1;

      if coalesce(v_flag, 'false') = 'true' then
        v_strike := public._record_strike(v_creator, p_video_id, p_action_key, p_reason);
        v_strike_written := coalesce((v_strike->>'strike')::boolean, false);
      end if;
    end if;
  end if;

  if v_creator is not null then
    select count(*) into v_live
      from public."CreatorStrike"
     where "creatorId" = v_creator
       and "createdAt" > now() - interval '90 days';

    select max("endsAt") into v_hold_ends
      from public."CreatorUploadHold"
     where "creatorId" = v_creator
       and "endsAt" > now();
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', p_status,
    'verdictWritten', v_verdict,
    'strikeWritten', v_strike_written,
    'liveStrikes', v_live,
    'holdEndsAt', v_hold_ends
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. record_moderation_bulk_verdict(...) — one call per bulk action
-- ---------------------------------------------------------------------------
create or replace function public.record_moderation_bulk_verdict(
  p_video_ids text[],
  p_expected jsonb,
  p_status text,
  p_decision text,
  p_reason text,
  p_action_key text,
  p_actor_id text
) returns jsonb
language plpgsql
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_id text;
  v_before text;
  v_creator text;
  v_outcome text;
  v_updated text[] := '{}';
  v_skipped jsonb := '[]'::jsonb;
  v_strikes int := 0;
  v_holds int := 0;
  v_flag text;
  v_strike jsonb;
  v_creators text[] := '{}';
  v_creator_id text;
begin
  if p_decision is not null then
    v_outcome := case p_decision
      when 'MANUAL_APPROVED' then 'APPROVED'
      when 'MANUAL_REJECTED' then 'REJECTED'
      when 'MANUAL_REMOVED'  then 'REMOVED'
    end;

    if v_outcome is null then
      return jsonb_build_object('ok', false, 'error', 'UNKNOWN_DECISION');
    end if;
  end if;

  foreach v_id in array p_video_ids loop
    select status, "creatorId" into v_before, v_creator
      from public."Video"
     where id = v_id
     for update;

    if not found then
      v_skipped := v_skipped || jsonb_build_array(
        jsonb_build_object('id', v_id, 'reason', 'NOT_FOUND')
      );
      continue;
    end if;

    if v_before is distinct from (p_expected->>v_id) then
      v_skipped := v_skipped || jsonb_build_array(
        jsonb_build_object('id', v_id, 'reason', 'STATUS_CHANGED')
      );
      continue;
    end if;

    if p_decision is null then
      update public."Video" set status = p_status where id = v_id;
    else
      update public."Video"
         set status = p_status,
             "moderatedAt" = now(),
             "moderationDecision" = p_decision,
             "rejectionReason" = case
               when p_status = 'PUBLISHED' then null
               when nullif(btrim(p_reason), '') is not null
                and p_status in ('REJECTED','REMOVED')
               then btrim(p_reason)
               else "rejectionReason"
             end
       where id = v_id;

      if v_creator is not null then
        insert into public."CreatorModerationVerdict"
          ("videoId","creatorId",outcome,"actorId",reason,"actionKey")
        values (
          v_id,
          v_creator,
          v_outcome,
          p_actor_id,
          nullif(btrim(p_reason), ''),
          p_action_key
        )
        on conflict do nothing;
      end if;
    end if;

    v_updated := v_updated || v_id;
  end loop;

  if v_outcome in ('REJECTED','REMOVED') then
    select coalesce(array_agg(distinct "creatorId"), '{}')
      into v_creators
      from public."Video"
     where id = any(v_updated)
       and "creatorId" is not null;

    select value into v_flag
      from public."AppSetting"
     where key = 'strike_enforcement_enabled'
     limit 1;

    if coalesce(v_flag, 'false') = 'true' then
      foreach v_creator_id in array v_creators loop
        v_strike := public._record_strike(v_creator_id, null, p_action_key, p_reason);

        if coalesce((v_strike->>'strike')::boolean, false) then
          v_strikes := v_strikes + 1;
        end if;

        if coalesce((v_strike->>'hold')::boolean, false) then
          v_holds := v_holds + 1;
        end if;
      end loop;
    end if;
  end if;

  return jsonb_build_object(
    'updated', to_jsonb(v_updated),
    'skipped', v_skipped,
    'strikes', v_strikes,
    'holds', v_holds
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Grants
-- ---------------------------------------------------------------------------
-- _record_strike is owner-only (no grant at all); record_moderation_verdict
-- and record_moderation_bulk_verdict are service-role only.
revoke all on function public.creator_auto_publish_eligible(text) from public, anon, authenticated;
revoke all on function public.record_moderation_verdict(text,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.record_moderation_bulk_verdict(text[],jsonb,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public._record_strike(text,text,text,text) from public, anon, authenticated;

grant execute on function public.creator_auto_publish_eligible(text) to service_role;
grant execute on function public.record_moderation_verdict(text,text,text,text,text,text,text) to service_role;
grant execute on function public.record_moderation_bulk_verdict(text[],jsonb,text,text,text,text,text) to service_role;

-- Rollback:
--   drop function public.record_moderation_bulk_verdict(text[],jsonb,text,text,text,text,text);
--   drop function public.record_moderation_verdict(text,text,text,text,text,text,text);
--   drop function public._record_strike(text,text,text,text);
--   drop function public.creator_auto_publish_eligible(text);
--   drop trigger tr_user_autopublish_protect on "User";
--   drop function public.protect_user_autopublish_override();
--   alter table public."User" drop column "autoPublishOverride";
--   drop table public."CreatorUploadHold";
--   drop table public."CreatorStrike";
--   drop table public."CreatorModerationVerdict";
