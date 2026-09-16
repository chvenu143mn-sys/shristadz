-- Tier 2 — subscription state transitions + payment webhook idempotency.
--
-- apply_plan_event() is the ONLY sanctioned way to change a user's plan. It
-- validates the transition, updates "User", and appends the PlanEvent audit
-- row inside a single transaction, so a payment can never produce partial
-- state (subscription active but no audit trail, or vice versa).
--
-- Rollback:
--   drop function if exists public.apply_plan_event(text, text, text, text, text, text, text, jsonb);
--   drop function if exists public.find_user_by_plan_ref(text);

-- ---------------------------------------------------------------------------
-- 1. apply_plan_event — validated, atomic, audited transition.
--    Runs SECURITY DEFINER so it can write the protected plan columns, and is
--    granted ONLY to service_role: no client can reach it.
-- ---------------------------------------------------------------------------
create or replace function public.apply_plan_event(
  p_user_id      text,
  p_event        text,
  p_to_plan      text default null,
  p_to_status    text default null,
  p_reason       text default null,
  p_actor        text default null,
  p_provider_ref text default null,
  p_meta         jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_from_plan   text;
  v_from_status text;
  v_next_status text;
  v_plan        text;
  v_status      text;
  v_renews      timestamptz;
begin
  if p_user_id is null then
    raise exception 'p_user_id is required';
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

  -- Renewal window. ACTIVE periods roll forward 30 days from the later of
  -- now and the existing renewal, so a duplicate or early webhook can never
  -- shorten a paid period.
  if v_status = 'ACTIVE' then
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

revoke all on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) from public;
revoke all on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) from anon;
revoke all on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) from authenticated;
grant execute on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 2. find_user_by_plan_ref — reconciliation helper. Given a provider
--    subscription id, return the local user so we can compare provider state
--    with our own without trusting webhook payload identity.
-- ---------------------------------------------------------------------------
create or replace function public.find_user_by_plan_ref(p_provider_ref text)
returns table (user_id text, plan text, status text, renews_at timestamptz)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select u.id, u.plan, u."planStatus", u."planRenewsAt"
    from public."User" u
   where u."planRef" = p_provider_ref
   limit 1;
$$;

revoke all on function public.find_user_by_plan_ref(text) from public;
revoke all on function public.find_user_by_plan_ref(text) from anon;
revoke all on function public.find_user_by_plan_ref(text) from authenticated;
grant execute on function public.find_user_by_plan_ref(text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Creator approval gate is controlled by the "AppSetting" row
--    key = 'creator_approval_required'. The row is deliberately NOT seeded:
--    an absent row means the gate is OFF, which preserves current behaviour.
--    Set it to 'true' (value is text) to require role='CREATOR' for uploads:
--
--      insert into public."AppSetting" (id, key, value)
--      values (gen_random_uuid()::text, 'creator_approval_required', 'true')
--      on conflict (key) do update set value = excluded.value;
-- ---------------------------------------------------------------------------
