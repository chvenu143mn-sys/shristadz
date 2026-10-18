-- Clear stale pending checkouts inside the EXISTING reconcile sweep.
--
-- ROOT CAUSE (observed live 2026-10-13/17): checkout writes
-- "pendingSubscriptionId"/"pendingPlanId"/"pendingSinceAt", and the column
-- comment promises it is "cleared on activate or after 24h stale". The
-- activate half shipped, the 24h half never did: reconcile_subscriptions only
-- expires lapsed PAID subscriptions, so an abandoned checkout left the pending
-- columns set forever. /api/billing/checkout refuses to start a second checkout
-- while one is pending, so the customer was locked out of ever subscribing —
-- the exact stuck state behind the 8 unresolved webhooks of 2026-10-14.
--
-- Fix: a third sweep in the same function, so it rides the already-scheduled
-- 04:00 cron (no new cron path — the Hobby plan forbids >1 invocation/day and
-- verify:crons enforces it). It only CLEARS pending intent; it never grants or
-- revokes access, so the one-directional safety rule of this function holds.
--
-- Guard: never clear when the pending subscription is already the confirmed
-- binding ("planRef" = pending id) — that row is live, not abandoned.
--
-- 'stalePendingCleared' is additive. 'checked'/'expired'/'eliteExpired' keep
-- their original names and meaning: the cron route reads them with `?? 0`.
--
-- Rollback:
--   re-apply the version of reconcile_subscriptions in
--   202610170001_elite_grant.sql (lines 452-540).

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
  v_stale   integer := 0;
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

  -- Abandoned checkouts. A pending checkout is intent, not entitlement: after
  -- the window in which Razorpay would have delivered its webhook, it can only
  -- block the customer from starting a new one. Clearing it restores the
  -- ability to subscribe; it grants nothing, because access is written only by
  -- apply_plan_event() on a verified webhook.
  --
  -- "pendingSinceAt" is null with the id still set is itself a corrupt pending
  -- (no checkout writes that combination), so it is swept too rather than left
  -- to block forever.
  with swept as (
    update public."User" u
       set "pendingSubscriptionId" = null,
           "pendingPlanId"         = null,
           "pendingSinceAt"        = null
     where u."pendingSubscriptionId" is not null
       and coalesce(u."pendingSinceAt", to_timestamp(0)) < now() - interval '24 hours'
       and u."planRef" is distinct from u."pendingSubscriptionId"
     returning u.id
  )
  select count(*) into v_stale from swept;

  -- 'checked'/'expired' keep their original names and meaning: the cron route
  -- reads both with `?? 0`. 'eliteExpired'/'stalePendingCleared' are additive.
  return jsonb_build_object(
    'checked', v_checked,
    'expired', v_expired,
    'eliteExpired', v_elite,
    'stalePendingCleared', v_stale
  );
end;
$$;

revoke all on function public.reconcile_subscriptions(interval, integer) from public, anon, authenticated;
grant execute on function public.reconcile_subscriptions(interval, integer) to service_role;
