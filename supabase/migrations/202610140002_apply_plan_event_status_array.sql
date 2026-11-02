-- 2026-10-14: repair apply_plan_event() scalar/array regression (audit F13)
--
-- Bug: 2026-09-28-0001-fix-apply-plan-event-status-array.sql corrected
-- `v_next_status text` -> `text[]`. Two days later
-- 202609300001_annual_renewal_bug_fix.sql — authored from an OLDER copy of the
-- function — re-introduced the scalar declaration while adding the annual
-- renewal-interval fix.
--
-- Consequence: plpgsql assigned plan_status_next()'s text[] through a text
-- variable, I/O-stringifying it, and the guard then raised
--   42809 op ANY/ALL (array) requires array on right side
-- for EVERY status change. Live evidence: the last successful PlanEvent row was
-- 2026-09-30 01:56:06 — the moment this migration shipped. For the following 14
-- days no subscription could change state at all, so no purchase could activate.
-- The webhook surfaced it as "no user for subscription ..." because that check
-- runs first (F12), which masked the real cause.
--
-- This keeps the H3-12 annual/30-day interval logic from 202609300001 and
-- restores the array declaration. It is otherwise identical to that file.
--
-- Regression guard: src/lib/subscriptions/plan-status-transitions.test.ts
-- asserts the latest apply_plan_event() definition declares text[] and does not
-- declare the scalar, so a copy-from-stale-source regression cannot ship again.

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
  v_next_status text[];  -- MUST be text[]: plan_status_next() returns text[]
  v_plan        text;
  v_status      text;
  v_renews      timestamptz;
  v_billing_cycle text;
  v_interval_days int;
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

  -- Renewal interval comes from the validated billing cycle in meta.
  v_billing_cycle := coalesce(p_meta->>'billingCycle', 'monthly');
  v_interval_days := case lower(v_billing_cycle)
    when 'annual' then 365
    else 30
  end;

  -- ACTIVE periods roll forward from the later of now and the existing renewal,
  -- so duplicate/early webhooks cannot shorten a paid period.
  if v_status = 'ACTIVE' then
    v_renews := greatest(
      coalesce((select "planRenewsAt" from public."User" where id = p_user_id), now()),
      now()
    ) + (interval '1 day' * v_interval_days);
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