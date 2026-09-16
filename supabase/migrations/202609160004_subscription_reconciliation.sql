-- Tier 2 — subscription reconciliation.
--
-- Phase 16/17/42: a missed or failed webhook must never leave premium access
-- enabled indefinitely. This function is the safety net: it expires any
-- subscription whose paid period has lapsed and records the transition.
--
-- It is deliberately conservative — it only EXPIRES overdue subscriptions. It
-- never grants access, because granting on the basis of local state alone
-- would be exactly the "activate without verified payment" failure the audit
-- warns about. Re-granting requires a verified webhook or an admin action.
--
-- Rollback:
--   drop function if exists public.reconcile_subscriptions(interval, integer);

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
  v_row record;
  v_expired integer := 0;
  v_checked integer := 0;
begin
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
    -- trail explains why access ended.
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

  return jsonb_build_object('checked', v_checked, 'expired', v_expired);
end;
$$;

revoke all on function public.reconcile_subscriptions(interval, integer) from public;
revoke all on function public.reconcile_subscriptions(interval, integer) from anon;
revoke all on function public.reconcile_subscriptions(interval, integer) from authenticated;
grant execute on function public.reconcile_subscriptions(interval, integer) to service_role;

-- Consistency report for operators: local state that disagrees with itself.
-- Read-only; used by the admin/reconcile route to surface drift.
create or replace function public.subscription_consistency_report()
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select jsonb_build_object(
    'activeWithNoRenewal', (
      select count(*) from public."User"
       where "planStatus" = 'ACTIVE' and "planRenewsAt" is null
    ),
    'paidPlanButNotActive', (
      select count(*) from public."User"
       where plan <> 'FREE' and "planStatus" <> 'ACTIVE'
    ),
    'overdueStillActive', (
      select count(*) from public."User"
       where "planStatus" in ('ACTIVE','PAST_DUE')
         and "planRenewsAt" is not null
         and "planRenewsAt" < now()
    ),
    'activeWithNoProviderRef', (
      select count(*) from public."User"
       where "planStatus" = 'ACTIVE' and "planRef" is null
    ),
    'planEventsLast24h', (
      select count(*) from public."PlanEvent"
       where "createdAt" > now() - interval '24 hours'
    ),
    'unresolvedWebhooks', (
      select count(*) from public.webhook_events where resolved = false
    )
  );
$$;

revoke all on function public.subscription_consistency_report() from public;
revoke all on function public.subscription_consistency_report() from anon;
revoke all on function public.subscription_consistency_report() from authenticated;
grant execute on function public.subscription_consistency_report() to service_role;
