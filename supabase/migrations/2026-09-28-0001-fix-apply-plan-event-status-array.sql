-- Fix apply_plan_event(): v_next_status was declared `text` instead of
-- `text[]`. plpgsql assignment I/O-stringified the plan_status_next() array
-- (e.g. '{"ACTIVE","EXPIRED"}'), so the guard
--     if not (v_status = any (v_next_status))
-- raised "op ANY/ALL (array) requires array on right side" (SQLSTATE 42809)
-- for EVERY status-changing transition. Net effect in production: no
-- subscription activation/cancellation ever applied through apply_plan_event —
-- webhook_events shows repeated `unknown error` rows and the checkout verify
-- route returned activated:false while the user stayed FREE/NONE.
--
-- Evidence before this migration (2026-09-28):
--   apply_plan_event(NONE -> ACTIVE) => 42809 op ANY/ALL (array) requires array
--   webhook_events: ThI7HvsJ8FpToT / ThHvN4ALkU8cn6 / ThHnGsRdrjOK38 => unknown error
--   security_events 490: verify_apply_failed / unknown error
--
-- Same signature/grants as 202609160003; only the declaration changes.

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
  v_next_status text[];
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
