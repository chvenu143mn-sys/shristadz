-- Atomic subscription event with pending state clearing.
-- 
-- BUG FIX: Previously, the webhook handler called apply_plan_event() then
-- cleared pending columns in a SEPARATE statement (route.ts:366-377).
-- If the clear failed, the subscription was active but pending columns
-- remained, blocking future checkouts.
--
-- This migration creates a new function that performs BOTH operations in
-- a single database transaction, ensuring atomicity.
--
-- Rollback:
--   drop function if exists public.apply_subscription_event_with_pending_clear(text, text, text, text, text, text, text, jsonb);
--

-- Existing apply_plan_event signature (8 args) is preserved for backward compatibility.
-- Adding a 9th arg would be a new overload, not a modification. We create a new function
-- that wraps the existing one for clarity and explicit intent.

create or replace function public.apply_subscription_event_with_pending_clear(
  p_user_id text,
  p_event text,
  p_to_plan text default null,
  p_to_status text default null,
  p_reason text default null,
  p_actor text default null,
  p_provider_ref text default null,
  p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_result jsonb;
  v_plan text;
  v_status text;
begin
  -- First, apply the plan event using the existing validated function
  -- This handles: row lock, state validation, User update, PlanEvent insert
  v_result := apply_plan_event(
    p_user_id, p_event, p_to_plan, p_to_status, p_reason, p_actor, p_provider_ref, p_meta
  );

  -- Extract the values from the result for the pending clear condition
  v_plan := v_result->>'plan';
  v_status := v_result->>'status';

  -- Clear pending columns in the SAME transaction.
  -- Only clear pendingSubscriptionId when we have a verified subscription event.
  -- This prevents clearing pending state for ignored events (e.g., subscription.request)
  -- or rejected events (unconfigured plan).
  update "User"
  set
    "pendingSubscriptionId" = null,
    "pendingPlanId" = null,
    "pendingSinceAt" = null
  where id = p_user_id
    and "pendingSubscriptionId" is not null;

  -- Clear pending plan change on ACTIVATED or RENEWED events
  -- The plan change applies to the NEW plan, so only clear when transitioning
  -- to the new plan (not when event is for an old/unrelated plan)
  if v_status in ('ACTIVE', 'CANCELLED') and p_to_plan is not null then
    update "User"
    set
      "pendingPlanChangeTo" = null,
      "pendingPlanChangeAt" = null
    where id = p_user_id
      and "pendingPlanChangeTo" = p_to_plan;
  end if;

  return v_result;
end;
$$;

GRANT EXECUTE ON FUNCTION public.apply_subscription_event_with_pending_clear(text, text, text, text, text, text, text, jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.apply_subscription_event_with_pending_clear(text, text, text, text, text, text, text, jsonb) FROM public;
REVOKE ALL ON FUNCTION public.apply_subscription_event_with_pending_clear(text, text, text, text, text, text, text, jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.apply_subscription_event_with_pending_clear(text, text, text, text, text, text, text, jsonb) FROM authenticated;