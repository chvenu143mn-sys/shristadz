-- 202610310006_rls_restrictive_and_sweep_scheduling.sql
--
-- Two independent fixes that both close "the control is written but does
-- nothing" defects.
--
-- ── Part A: reformulate ten permissive deny policies as RESTRICTIVE ──────
--
-- Every one of the ten tables below shipped its deny policy as `as permissive
-- ... using (false)`. Postgres ORs permissive policies together and ANDs
-- restrictive ones in, so a permissive `using (false)` contributes NOTHING:
-- `false OR true` is still true. The moment any later permissive policy is
-- added to one of these tables (the expected path — these tables need
-- owner-scoped reads eventually), that table's rows become visible to anon.
--
-- Today the tables are protected only by Postgres default-denying: RLS is on
-- and there is no permissive policy granting anything. The deny policy is
-- decoration. Declaring it restrictive makes it a real backstop that survives
-- a future policy being added.
--
-- VERIFIED SAFE BEFORE WRITING: all ten tables carry EXACTLY ONE policy each,
-- all `for all`, all `using (false) with check (false)`. A table with only a
-- deny policy behaves identically in either form — this change has no visible
-- effect on current behaviour and cannot widen access, because a restrictive
-- policy can only ever narrow the result of the permissive set.
--
-- Same defect was found and fixed in `device_registrations` and
-- `notification_deliveries` (migrations 0002/0003), which shipped restrictive
-- from the start. These ten predate that discovery.
--
-- `creator_earnings` also ships a permissive deny policy but is not present in
-- this database, so it is not touched here.
--
-- Forward-only and idempotent: safe to re-run.
--
-- Rollback: recreate each policy `as permissive` (the exact previous form is
-- recoverable from `pg_policies` before applying).

-- Role group 1: `to public` (8 tables).
do $$
declare
  t text;
begin
  foreach t in array array[
    'brand_pilot_products', 'brand_pilots', 'interaction_events',
    'landing_tests', 'referral_events', 'search_misses', 'waitlist',
    'watch_progress'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_deny_public', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to public using (false) with check (false)',
      t || '_deny_public', t
    );
  end loop;
end $$;

-- Role group 2: `to anon, authenticated` (the two live push tables).
do $$
declare
  t text;
begin
  foreach t in array array['push_delivery_queue', 'push_subscriptions'] loop
    execute format('drop policy if exists %I on public.%I', t || '_deny_api', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',
      t || '_deny_api', t
    );
  end loop;
end $$;

comment on policy push_delivery_queue_deny_api on public.push_delivery_queue is
  'Restrictive deny-all for API roles. Restrictive, not permissive: a permissive USING (false) is OR''d away by any future permissive policy and protects nothing.';
comment on policy push_subscriptions_deny_api on public.push_subscriptions is
  'Restrictive deny-all for API roles. Restrictive, not permissive: a permissive USING (false) is OR''d away by any future permissive policy and protects nothing.';

-- ── Part B: schedule the two message-age sweeps ──────────────────────────
--
-- Both functions existed but were NEVER SCHEDULED, so neither ran. Wiring
-- them here is what turns "the ceiling exists" into "the ceiling applies".
--
-- The two sweeps are age-only (see 0005 for why the queue side could not keep
-- its `attempts >= 5` clause), so a 72-hour ceiling is enforced by a daily
-- run with plenty of margin.
--
-- pg_cron is Supabase's, not Vercel's: the Hobby per-day restriction enforced
-- by `npm run verify:crons` governs `vercel.json` crons only, so daily here
-- does not violate that gate. Chosen off the existing job times (03:00, 04:00,
-- 04:14, 04:17, 04:30, 05:00 …) to avoid stacking.
--
-- Idempotent: unschedule any prior copy of the same named job before
-- scheduling, so re-applying does not accumulate duplicate jobs.
do $$
begin
  perform cron.unschedule(j.jobid)
  from cron.job j
  where j.jobname = 'expire-stale-notifications';

  perform cron.schedule(
    'expire-stale-notifications',
    '10 5 * * *',
    'SELECT public.expire_stale_notification_deliveries(72);'
  );
end $$;

do $$
begin
  perform cron.unschedule(j.jobid)
  from cron.job j
  where j.jobname = 'expire-stale-push-queue';

  perform cron.schedule(
    'expire-stale-push-queue',
    '20 5 * * *',
    'SELECT public.expire_stale_push_queue(72);'
  );
end $$;
