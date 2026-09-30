-- 2026-09-30: Fix annual subscription renewal bug (H3-12)
--
-- Bug: apply_plan_event() hard-coded 30-day renewal intervals for all paid plans,
-- including annual plans. This caused annual subscribers to be charged/renewed
-- every 30 days instead of 365 days.
--
-- Fix: Use the billing cycle from the meta field (passed from the webhook) to
-- calculate the correct renewal interval:
--   - "monthly" → 30 days
--   - "annual" → 365 days
--
-- Rollback: re-apply migration 202609160003_tier2_plan_transitions.sql
--
-- SECURITY NOTE: The billing cycle is passed in meta.billingCycle from the
-- webhook handler after validating it against our server-side catalog. We
-- do NOT trust any client-provided metadata - only values we configured.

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

  -- H3-12 fix: Determine renewal interval from billing cycle in meta.
  -- Default to monthly (30 days) for backward compatibility when cycle is not specified.
  v_billing_cycle := coalesce(p_meta->>'billingCycle', 'monthly');
  v_interval_days := case lower(v_billing_cycle)
    when 'annual' then 365
    else 30  -- default to monthly for unknown/null cycles
  end;

  -- Renewal window: ACTIVE periods roll forward from the later of
  -- now and the existing renewal, using the appropriate interval.
  -- This prevents duplicate/early webhooks from shortening a paid period.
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

-- Grant execute to service_role for security
revoke all on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) from public;
revoke all on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) from anon;
revoke all on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) from authenticated;
grant execute on function public.apply_plan_event(text, text, text, text, text, text, text, jsonb) to service_role;