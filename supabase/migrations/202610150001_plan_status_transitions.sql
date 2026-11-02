-- 2026-10-14: close subscription state-machine gaps (audit F3)
--
-- Bug: plan_status_next() was missing five transitions that the product
-- actually produces. apply_plan_event() RAISES on any transition not in the
-- list, and the webhook handler turns a raise into a 500 — so Razorpay retried
-- the event indefinitely and it never settled (unresolvedWebhooks grew in
-- subscription_consistency_report).
--
--   PAST_DUE   -> REFUNDED   documented in STATE_MACHINE.md:80, absent from SQL
--   CHARGEBACK -> ACTIVE     documented in STATE_MACHINE.md:88, absent from SQL
--   EXPIRED    -> REFUNDED   annual plan completes, then refunded in-window
--   NONE       -> PAST_DUE   first-ever charge fails, dunning then halts it
--
-- None of these grant entitlements on their own: every target status except
-- ACTIVE resolves to FREE in src/lib/entitlements.ts, and the only edges INTO
-- ACTIVE here require a verified webhook or an admin-reviewed chargeback.
--
-- Regression guard: src/lib/subscriptions/plan-status-transitions.test.ts
-- asserts this table still satisfies STATE_MACHINE.md plus the operational
-- edges above, so the doc and the SQL can no longer drift apart silently.

create or replace function public.plan_status_next(p_status text)
returns text[]
language sql
immutable
as $$
  select case p_status
    when 'NONE'       then array['ACTIVE','PAST_DUE','EXPIRED']
    when 'ACTIVE'     then array['ACTIVE','PAST_DUE','CANCELLED','EXPIRED','REFUNDED','CHARGEBACK']
    when 'PAST_DUE'   then array['ACTIVE','CANCELLED','EXPIRED','REFUNDED','CHARGEBACK']
    when 'CANCELLED'  then array['ACTIVE','EXPIRED','REFUNDED']
    when 'EXPIRED'    then array['ACTIVE','REFUNDED']
    when 'REFUNDED'   then array['EXPIRED','ACTIVE']
    when 'CHARGEBACK' then array['EXPIRED','ACTIVE']
    else array[]::text[]
  end;
$$;

-- Rollback: re-apply supabase/migrations/202609160002_tier1_subscription_foundation.sql