-- Elite — admin-granted, time-boxed, never sold.
--
-- Replaces the mailto: invite link with a real four-stage funnel. The creator
-- requests, an admin approves AND chooses the duration (no charge), and the
-- grant expires automatically inside the existing reconcile sweep.
--
-- The hard case, from the product spec: a creator already paying for Silver or
-- Gold must NOT have that plan silently destroyed by an approval. They keep it
-- and its limits, and the switch is their explicit action behind a warning.
--
-- Rollback:
--   drop function if exists public.submit_elite_request(text);
--   drop function if exists public.decide_elite_request(text, text, integer, text, text);
--   drop function if exists public.accept_elite_offer(text);
--   drop function if exists public.decline_elite_offer(text);
--   drop table if exists public."EliteGrant";
--   -- then re-apply 202609160003_tier2_plan_transitions.sql to restore
--   -- apply_plan_event's original (30-day, no p_renews_at) body.

-- ---------------------------------------------------------------------------
-- 1. apply_plan_event — explicit renewal target.
--
-- Not a bespoke grant_elite(): the plan columns are written by exactly one
-- function today precisely because protect_user_plan() keeps it that way. A
-- second writer is how the audit trail forks. This is additive: p_renews_at
-- defaults to null, so every existing caller keeps 30-day behaviour exactly.
-- ---------------------------------------------------------------------------
-- The body below is 202609160003's function VERBATIM except for the two marked
-- additions. It guards every payment in the product, so nothing else is touched:
-- the PlanEvent column order, the planRef handling, the transition check, the
-- return shape (including renewsAt) and the grants are all left exactly as they
-- were.
create or replace function public.apply_plan_event(
  p_user_id      text,
  p_event        text,
  p_to_plan      text default null,
  p_to_status    text default null,
  p_reason       text default null,
  p_actor        text default null,
  p_provider_ref text default null,
  p_meta         jsonb default '{}'::jsonb,
  p_renews_at    timestamptz default null    -- NEW: null = the original 30-day logic
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_from_plan   text;
  v_from_status text;
  v_next_status text[];
  v_plan        text;
  v_status      text;
  v_renews      timestamptz;
begin
  if p_user_id is null then
    raise exception 'p_user_id is required';
  end if;

  -- NEW: an explicit window is reserved for manual grant/revoke. A Razorpay
  -- webhook must never be able to name its own expiry.
  if p_renews_at is not null
     and p_event not in ('MANUAL_GRANT', 'MANUAL_REVOKE') then
    raise exception 'p_renews_at is reserved for manual grant events';
  end if;

  select plan, "planStatus" into v_from_plan, v_from_status
    from public."User" where id = p_user_id for update;

  if v_from_plan is null then
    raise exception 'user % not found', p_user_id;
  end if;

  v_plan   := coalesce(p_to_plan, v_from_plan);
  v_status := coalesce(p_to_status, v_from_status);

  -- Reject impossible transitions. A payment may only move a subscription to a
  -- status reachable from its current one; anything else is a bug or an attack.
  if v_status is distinct from v_from_status then
    v_next_status := coalesce(public.plan_status_next(v_from_status), array[]::text[]);
    if not (v_status = any (v_next_status)) then
      raise exception 'invalid plan status transition: % -> %', v_from_status, v_status;
    end if;
  end if;

  -- Renewal window. NEW: an explicit grant target wins; otherwise the original
  -- behaviour is byte-for-byte unchanged.
  if p_renews_at is not null then
    v_renews := p_renews_at;
  elsif v_status = 'ACTIVE' then
    v_renews := greatest(
      coalesce((select "planRenewsAt" from public."User" where id = p_user_id), now()),
      now()
    ) + interval '30 days';
  else
    v_renews := (select "planRenewsAt" from public."User" where id = p_user_id);
  end if;

  update public."User" set
    plan            = v_plan,
    "planStatus"    = v_status,
    "planStartedAt" = case
                        when v_status = 'ACTIVE' and v_from_status <> 'ACTIVE' then now()
                        else "planStartedAt"
                      end,
    "planRenewsAt"  = v_renews,
    "planRef"       = coalesce(p_provider_ref, "planRef")
  where id = p_user_id;

  insert into public."PlanEvent"
    ("userId", event, "fromPlan", "toPlan", "fromStatus", "toStatus", reason, actor, "providerRef", meta)
  values
    (p_user_id, p_event, v_from_plan, v_plan, v_from_status, v_status, p_reason, p_actor, p_provider_ref, coalesce(p_meta, '{}'::jsonb));

  return jsonb_build_object(
    'userId', p_user_id,
    'plan', v_plan,
    'status', v_status,
    'renewsAt', v_renews
  );
end;
$$;

revoke all on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb, timestamptz) to service_role;

-- The DROP is mandatory, not cosmetic: a 9th parameter is a NEW signature, so
-- `create or replace` above only added an overload, and every existing caller
-- would have silently kept resolving the 8-arg original. It runs AFTER the
-- create and its revoke so there is never a moment with no apply_plan_event at
-- all (and never a moment where the new one is executable by PUBLIC). With the
-- old one gone, all callers land here, where a null p_renews_at reproduces the
-- original behaviour exactly.
drop function if exists public.apply_plan_event(text, text, text, text, text, text, text, jsonb);

-- ---------------------------------------------------------------------------
-- 2. EliteGrant — one row per request cycle.
--
-- durationDays is NULLABLE, not `not null default 0`: a request has no duration
-- until an admin picks one. A `between 1 and 3660` check against a 0 placeholder
-- would make the very first insert fail.
-- ---------------------------------------------------------------------------
create table if not exists public."EliteGrant" (
  id            uuid primary key default gen_random_uuid(),
  "userId"      text not null references public."User"("id") on delete cascade,
  "createdAt"   timestamptz not null default now(),
  "grantedById" text references public."User"("id"),
  "grantedAt"   timestamptz,
  "durationDays" integer check ("durationDays" is null or ("durationDays" between 1 and 3660)),
  "validUntil"  timestamptz,
  state         text not null default 'REQUESTED',
  "priorPlan"   text,
  "priorStatus" text,
  "decidedAt"   timestamptz,
  "decisionBy"  text,
  note          text,
  feedback      text,
  constraint EliteGrant_state_check check (
    state = any (array['REQUESTED','OFFERED','ACTIVE','DECLINED',
                       'REJECTED','EXPIRED','REVOKED'])
  ),
  constraint EliteGrant_prior_plan_check check (
    "priorPlan" is null or "priorPlan" = any (array['FREE','PRO','GOLD','ELITE'])
  )
);

-- One open request/grant per user, enforced by the DB rather than the app.
create unique index if not exists "EliteGrant_open_uidx"
  on public."EliteGrant"("userId")
  where state in ('REQUESTED','OFFERED','ACTIVE');

-- The expiry sweep's only lookup.
create index if not exists "EliteGrant_state_idx"
  on public."EliteGrant"(state, "validUntil")
  where state = 'ACTIVE';

alter table public."EliteGrant" enable row level security;

-- Supabase grants ALL on new public tables by default; the revoke is mandatory,
-- not stylistic (audit H2, 202609160002).
revoke all on public."EliteGrant" from anon;
revoke all on public."EliteGrant" from authenticated;
grant select, insert, update, delete on public."EliteGrant" to service_role;
grant select on public."EliteGrant" to authenticated;

drop policy if exists "EliteGrant: read own" on public."EliteGrant";
create policy "EliteGrant: read own"
  on public."EliteGrant" for select
  to authenticated
  using ("userId" = (select auth.uid()::text));

-- ---------------------------------------------------------------------------
-- 3. submit_elite_request — creator raises a request.
--
-- Eligibility follows the documented capability rule rather than a bare
-- `role in ('CREATOR','ADMIN')`, which would silently lock out approved BRAND
-- creators:
--   role in {CREATOR,ADMIN} OR (BRAND AND EXISTS approved CreatorApplication)
-- NOTE: this mirrors the TS helper hasCreatorCapability()
-- (src/lib/entitlements.ts:146). There is NO has_creator_capability() RPC — do
-- not introduce one here; the two must simply agree, as this comment records.
-- ---------------------------------------------------------------------------
create or replace function public.submit_elite_request(p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid   text := (select auth.uid()::text);
  v_open  public."EliteGrant"%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not (
    exists (select 1 from public."User" u where u.id = v_uid and u.role in ('CREATOR', 'ADMIN'))
    or exists (
      select 1 from public."User" u
       where u.id = v_uid and u.role = 'BRAND'
         and exists (select 1 from public."CreatorApplication" ca
                      where ca."userId" = v_uid and ca.status = 'APPROVED')
    )
  ) then
    raise exception 'only approved creators may request Elite';
  end if;

  -- An abandoned REQUESTED row must not block a retry forever. The reconcile
  -- sweep only touches ACTIVE grants, so a stale request is closed here.
  update public."EliteGrant"
     set state = 'EXPIRED', "decidedAt" = now(), feedback = coalesce(feedback, 'request lapsed')
   where "userId" = v_uid
     and state = 'REQUESTED'
     and "grantedAt" is null
     and "createdAt" < now() - interval '60 days';

  -- The partial unique index is the real guard; this turns its error into a
  -- sentence a human can act on.
  select * into v_open from public."EliteGrant"
   where "userId" = v_uid and state in ('REQUESTED','OFFERED','ACTIVE')
   limit 1;
  if found then
    raise exception 'you already have an open Elite %',
      case v_open.state when 'REQUESTED' then 'request'
                        when 'OFFERED'   then 'offer' else 'grant' end;
  end if;

  insert into public."EliteGrant"("userId", note)
  values (v_uid, nullif(btrim(coalesce(p_note, '')), ''));

  return jsonb_build_object('ok', true, 'state', 'REQUESTED');
end;
$$;

revoke all on function public.submit_elite_request(text) from public, anon, authenticated;
grant execute on function public.submit_elite_request(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. decide_elite_request — admin only.
--
-- The branch is the whole point: a FREE holder is granted Elite immediately; a
-- paid holder keeps their plan until they personally accept the offer.
-- ---------------------------------------------------------------------------
create or replace function public.decide_elite_request(
  p_id           text,
  p_decision     text,          -- APPROVE | REJECT
  p_duration_days integer default null,
  p_feedback     text default null,
  p_admin        text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_row     public."EliteGrant"%rowtype;
  v_user    record;
  v_now     timestamptz := now();
  v_until   timestamptz;
begin
  if p_admin is null then raise exception 'p_admin is required'; end if;
  if p_decision not in ('APPROVE', 'REJECT') then raise exception 'invalid decision'; end if;
  if p_decision = 'REJECT' and nullif(btrim(coalesce(p_feedback, '')), '') is null then
    raise exception 'feedback is required';
  end if;

  select * into v_row from public."EliteGrant" where id = p_id for update;
  if not found then raise exception 'elite request not found'; end if;
  if v_row.state <> 'REQUESTED' then
    raise exception 'request already decided';
  end if;

  if p_decision = 'REJECT' then
    update public."EliteGrant"
       set state = 'REJECTED', feedback = p_feedback,
           "decidedAt" = v_now, "decisionBy" = p_admin
     where id = p_id;
    return jsonb_build_object('ok', true, 'status', 'REJECTED', 'userId', v_row."userId");
  end if;

  if p_duration_days is null or p_duration_days not between 1 and 3660 then
    raise exception 'duration must be between 1 and 3660 days';
  end if;

  v_until := v_now + make_interval(days => p_duration_days);
  select id, email, plan, "planStatus"
    into v_user from public."User" where id = v_row."userId";
  if not found then raise exception 'user not found'; end if;

  update public."EliteGrant" set
    state         = case when v_user.plan = 'FREE' then 'ACTIVE' else 'OFFERED' end,
    "grantedById" = p_admin,
    "grantedAt"   = v_now,
    "durationDays" = p_duration_days,
    "validUntil"  = v_until,
    "priorPlan"   = v_user.plan,
    "priorStatus" = v_user."planStatus",
    "decidedAt"   = v_now,
    "decisionBy"  = p_admin,
    feedback      = p_feedback
  where id = p_id;

  -- ONLY the no-conflict path writes the plan here.
  if v_user.plan = 'FREE' then
    perform public.apply_plan_event(
      p_user_id   => v_row."userId",
      p_event     => 'MANUAL_GRANT',
      p_to_plan   => 'ELITE',
      p_to_status => 'ACTIVE',
      p_reason    => 'elite grant: approved for ' || p_duration_days || ' days',
      p_actor     => 'admin:' || p_admin,
      p_meta      => jsonb_build_object('grantId', p_id, 'durationDays', p_duration_days),
      p_renews_at => v_until
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', case when v_user.plan = 'FREE' then 'ACTIVE' else 'OFFERED' end,
    'userId', v_row."userId",
    'validUntil', v_until,
    'durationDays', p_duration_days
  );
end;
$$;

revoke all on function public.decide_elite_request(text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.decide_elite_request(text, text, integer, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 5. accept / decline — owner only. accept_elite_offer is the single place a
--    paid plan is ever surrendered, and only on explicit request.
-- ---------------------------------------------------------------------------
create or replace function public.accept_elite_offer(p_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid  text := (select auth.uid()::text);
  v_row  public."EliteGrant"%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select * into v_row from public."EliteGrant"
   where id = p_id and "userId" = v_uid and state = 'OFFERED' for update;
  if not found then raise exception 'no Elite offer to accept'; end if;
  if v_row."validUntil" is null or v_row."validUntil" <= now() then
    raise exception 'this offer has expired';
  end if;

  perform public.apply_plan_event(
    p_user_id   => v_uid,
    p_event     => 'MANUAL_GRANT',
    p_to_plan   => 'ELITE',
    p_to_status => 'ACTIVE',
    p_reason    => 'elite offer accepted; ' || coalesce(v_row."priorPlan", 'FREE') || ' surrendered',
    p_actor     => 'creator:' || v_uid,
    p_meta      => jsonb_build_object('grantId', p_id, 'priorPlan', v_row."priorPlan"),
    p_renews_at => v_row."validUntil"
  );

  update public."EliteGrant"
     set state = 'ACTIVE', "decidedAt" = now(), "decisionBy" = v_uid
   where id = p_id;

  return jsonb_build_object('ok', true, 'status', 'ACTIVE', 'validUntil', v_row."validUntil");
end;
$$;

revoke all on function public.accept_elite_offer(text) from public, anon, authenticated;
grant execute on function public.accept_elite_offer(text) to authenticated;

create or replace function public.decline_elite_offer(p_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := (select auth.uid()::text);
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  update public."EliteGrant"
     set state = 'DECLINED', "decidedAt" = now(), "decisionBy" = v_uid
   where id = p_id and "userId" = v_uid and state = 'OFFERED';
  if not found then raise exception 'no Elite offer to decline'; end if;

  return jsonb_build_object('ok', true, 'status', 'DECLINED');
end;
$$;

revoke all on function public.decline_elite_offer(text) from public, anon, authenticated;
grant execute on function public.decline_elite_offer(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. get_my_elite_grant — creator reads their own row.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_elite_grant()
returns setof public."EliteGrant"
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select * from public."EliteGrant"
   where "userId" = (select auth.uid()::text)
   order by coalesce("decidedAt", "createdAt") desc
   limit 1;
$$;

revoke all on function public.get_my_elite_grant() from public, anon, authenticated;
grant execute on function public.get_my_elite_grant() to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Expiry inside the EXISTING reconcile sweep.
--
-- Rides the already-scheduled 04:00 cron — no new path, because the Hobby plan
-- forbids >1 invocation/day and verify:crons enforces it. Runs before the paid
-- sweep so an Elite row is already EXPIRED when the paid sweep re-queries, and
-- is never double-processed.
--
-- p_event is 'EXPIRED', not 'MANUAL_REVOKE': the paid sweep immediately below
-- uses 'EXPIRED' for the identical concept (a period lapsed). Two names for one
-- event inside one function is drift, not clarity.
-- ---------------------------------------------------------------------------
create or replace function public.reconcile_subscriptions(
  p_grace interval default interval '2 days',
  p_limit integer default 200
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_row     record;
  v_expired integer := 0;
  v_checked integer := 0;
  v_elite   integer := 0;
begin
  -- Elite grants lapse on the day they were granted, with no grace period.
  for v_row in
    select g.id, g."userId"
      from public."EliteGrant" g
      join public."User" u on u.id = g."userId"
     where g.state = 'ACTIVE'
       and g."validUntil" is not null
       and g."validUntil" < now()
       and u.plan = 'ELITE'
     order by g."validUntil" asc
     limit greatest(1, least(p_limit, 1000))
     for update skip locked
  loop
    begin
      -- EXPIRED rather than NONE: plan_status_next('NONE') has no EXPIRED->ACTIVE
      -- issue, but 'ACTIVE' -> 'EXPIRED' is the reachable edge (202610150001),
      -- and EXPIRED -> ACTIVE is allowed so a later re-grant still works.
      perform public.apply_plan_event(
        p_user_id   => v_row."userId",
        p_event     => 'EXPIRED',
        p_to_plan   => 'FREE',
        p_to_status => 'EXPIRED',
        p_reason    => 'reconcile: elite grant lapsed',
        p_actor     => 'reconcile',
        p_meta      => jsonb_build_object('grantId', v_row.id)
      );
      update public."EliteGrant" set state = 'EXPIRED' where id = v_row.id;
      v_elite := v_elite + 1;
    exception when others then
      continue;   -- one bad row must not abort the sweep
    end;
  end loop;

  for v_row in
    select id, plan, "planStatus"
      from public."User"
     where "planStatus" in ('ACTIVE', 'PAST_DUE')
       and "planRenewsAt" is not null
       and "planRenewsAt" < (now() - p_grace)
     order by "planRenewsAt" asc
     limit greatest(1, least(p_limit, 1000))
     for update skip locked
  loop
    v_checked := v_checked + 1;

    -- Move to EXPIRED via the audited transition function so the PlanEvent
    -- trail explains why access ended. previousStatus is part of that trail:
    -- dropping it would leave the audit row unable to say what it replaced.
    begin
      perform public.apply_plan_event(
        p_user_id      => v_row.id,
        p_event        => 'EXPIRED',
        p_to_plan      => v_row.plan,
        p_to_status    => 'EXPIRED',
        p_reason       => 'reconcile: paid period lapsed',
        p_actor        => 'reconcile',
        p_provider_ref => null,
        p_meta         => jsonb_build_object('previousStatus', v_row."planStatus")
      );
      v_expired := v_expired + 1;
    exception when others then
      -- One bad row must not abort the whole sweep.
      continue;
    end;
  end loop;

  -- 'checked'/'expired' keep their original names and meaning: the cron route
  -- reads both with `?? 0`. 'eliteExpired' is additive.
  return jsonb_build_object('checked', v_checked, 'expired', v_expired, 'eliteExpired', v_elite);
end;
$$;

revoke all on function public.reconcile_subscriptions(interval, integer) from public, anon, authenticated;
grant execute on function public.reconcile_subscriptions(interval, integer) to service_role;
