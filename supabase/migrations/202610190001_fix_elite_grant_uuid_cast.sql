-- ============================================================================
-- 202610190001_fix_elite_grant_uuid_cast.sql
--
-- Fixes a latent type error in 202610170001_elite_grant.sql.
--
-- EliteGrant.id is `uuid` (line 145 of that migration) but four functions
-- declared their id parameter as `text` and compared the two directly:
--
--     select * into v_row from public."EliteGrant" where id = p_id for update;
--
-- Postgres has no `uuid = text` operator, so every call failed with
--
--     ERROR 42883: operator does not exist: uuid = text
--
-- This was never a missing migration — the migration was applied and the
-- functions exist. They were simply unreachable: the Elite approve/reject/
-- accept/decline path returned 500 on every invocation. It went unnoticed
-- because `submit_elite_request` and `get_my_elite_grant` never touch the id
-- column, so requesting a grant worked and only *deciding* one failed.
--
-- The fix is a body-level cast, deliberately NOT a signature change:
--   * every caller (src/app/api/creator/elite/route.ts, the admin
--     /api/applications/elite/[id] route, and both generated types files)
--     passes the id as a string, and `text` is what the PostgREST RPC layer
--     binds; changing the parameter type would require dropping and recreating
--     the functions with new overloads and would leave any stale 5-arg caller
--     silently resolving the old, broken body.
--   * p_id is cast once into a `uuid` local, so the comparison is uuid = uuid
--     and an invalid id raises a clear, catchable message instead of 42883.
--
-- Idempotent: safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. decide_elite_request — admin approve/reject.
-- ---------------------------------------------------------------------------
create or replace function public.decide_elite_request(
  p_id           text,
  p_decision     text,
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
  v_id      uuid;
begin
  if p_admin is null then raise exception 'p_admin is required'; end if;
  if p_decision not in ('APPROVE', 'REJECT') then raise exception 'invalid decision'; end if;
  if p_decision = 'REJECT' and nullif(btrim(coalesce(p_feedback, '')), '') is null then
    raise exception 'feedback is required';
  end if;

  -- EliteGrant.id is uuid. Without this cast the comparison below is
  -- `uuid = text`, which Postgres cannot resolve (SQLSTATE 42883).
  begin
    v_id := p_id::uuid;
  exception when invalid_text_representation then
    raise exception 'elite request not found';
  end;

  select * into v_row from public."EliteGrant" where id = v_id for update;
  if not found then raise exception 'elite request not found'; end if;
  if v_row.state <> 'REQUESTED' then
    raise exception 'request already decided';
  end if;

  if p_decision = 'REJECT' then
    update public."EliteGrant"
       set state = 'REJECTED', feedback = p_feedback,
           "decidedAt" = v_now, "decisionBy" = p_admin
     where id = v_id;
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
  where id = v_id;

  if v_user.plan = 'FREE' then
    perform public.apply_plan_event(
      p_user_id   => v_row."userId",
      p_event     => 'MANUAL_GRANT',
      p_to_plan   => 'ELITE',
      p_to_status => 'ACTIVE',
      p_reason    => 'elite grant: approved for ' || p_duration_days || ' days',
      p_actor     => 'admin:' || p_admin,
      p_meta      => jsonb_build_object('grantId', v_id, 'durationDays', p_duration_days),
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
-- 2. accept_elite_offer — the only action that may end a paid plan.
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
  v_id   uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  begin
    v_id := p_id::uuid;
  exception when invalid_text_representation then
    raise exception 'no Elite offer to accept';
  end;

  select * into v_row from public."EliteGrant"
   where id = v_id and "userId" = v_uid and state = 'OFFERED' for update;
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
    p_meta      => jsonb_build_object('grantId', v_id, 'priorPlan', v_row."priorPlan"),
    p_renews_at => v_row."validUntil"
  );

  update public."EliteGrant"
     set state = 'ACTIVE', "decidedAt" = now(), "decisionBy" = v_uid
   where id = v_id;

  return jsonb_build_object('ok', true, 'status', 'ACTIVE', 'validUntil', v_row."validUntil");
end;
$$;

revoke all on function public.accept_elite_offer(text) from public, anon, authenticated;
grant execute on function public.accept_elite_offer(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. decline_elite_offer — a rejection is never a dead end.
-- ---------------------------------------------------------------------------
create or replace function public.decline_elite_offer(p_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := (select auth.uid()::text);
  v_id  uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  begin
    v_id := p_id::uuid;
  exception when invalid_text_representation then
    raise exception 'no Elite offer to decline';
  end;

  update public."EliteGrant"
     set state = 'DECLINED', "decidedAt" = now(), "decisionBy" = v_uid
   where id = v_id and "userId" = v_uid and state = 'OFFERED';
  if not found then raise exception 'no Elite offer to decline'; end if;

  return jsonb_build_object('ok', true, 'status', 'DECLINED');
end;
$$;

revoke all on function public.decline_elite_offer(text) from public, anon, authenticated;
grant execute on function public.decline_elite_offer(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Self-verification. Raises if the broken comparison survives anywhere.
-- ---------------------------------------------------------------------------
do $$
declare
  v_bad int;
begin
  select count(*) into v_bad
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('decide_elite_request', 'accept_elite_offer', 'decline_elite_offer')
     and p.prosrc like '%where id = p_id%';

  if v_bad > 0 then
    raise exception 'elite functions still compare uuid to text (% occurrences)', v_bad;
  end if;
end;
$$;
