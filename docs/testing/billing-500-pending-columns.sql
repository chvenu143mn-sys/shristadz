-- Why the plans page returned 500
--
-- `/settings/billing` reads the three pending-checkout columns
-- (pendingSubscriptionId / pendingPlanId / pendingSinceAt) that come from
-- supabase/migrations/2026-09-23-0001-subscription-pending-columns.sql.
-- When that migration has not been applied to the live database, PostgREST
-- answers PGRST204 (column not found), getUserSubscriptionStatus() throws,
-- and the page renders "Something went wrong".
--
-- The same columns are read by /api/billing/status and written by
-- /api/billing/checkout, so checkout is broken until they exist too.
--
-- Run the whole file in the Supabase SQL editor. Everything below is
-- idempotent — safe to run whether or not the columns are already there.

-- ---------------------------------------------------------------------------
-- 1) Diagnose: this must return three rows before the fix, three after.
-- ---------------------------------------------------------------------------
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'User'
   and column_name in ('pendingSubscriptionId', 'pendingPlanId', 'pendingSinceAt')
 order by column_name;

-- ---------------------------------------------------------------------------
-- 2) Fix: identical to 2026-09-23-0001-subscription-pending-columns.sql.
-- ---------------------------------------------------------------------------
ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS "pendingSubscriptionId" text,
  ADD COLUMN IF NOT EXISTS "pendingPlanId" text CHECK ("pendingPlanId" IS NULL OR "pendingPlanId" = ANY(ARRAY['FREE','PRO','ELITE'])),
  ADD COLUMN IF NOT EXISTS "pendingSinceAt" timestamptz;

COMMENT ON COLUMN public."User"."pendingSubscriptionId" IS 'Razorpay subscription id for a checkout pending webhook confirmation (cleared on activate or after 24h stale)';
COMMENT ON COLUMN public."User"."pendingPlanId" IS 'Plan id the pending subscription is for (resolved server-side from catalog, not client)';
COMMENT ON COLUMN public."User"."pendingSinceAt" IS 'When the pending checkout was initiated; stale pendings (>24h) are reconciled by cron';

CREATE INDEX IF NOT EXISTS "User_pendingSubscription_since_idx"
  ON public."User" ("pendingSinceAt")
  WHERE "pendingSubscriptionId" IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3) Verify: three rows, plus no other billing dependencies still missing.
-- ---------------------------------------------------------------------------
select column_name
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'User'
   and column_name in ('pendingSubscriptionId', 'pendingPlanId', 'pendingSinceAt')
 order by column_name;

select to_regclass('public."UsageCounter"') as usage_counter,
       to_regclass('public."AppSetting"')    as app_setting;
