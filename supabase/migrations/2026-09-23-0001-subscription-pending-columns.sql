-- Add pending subscription tracking columns to User table.
--
-- These columns support server-side checkout initiation:
-- - pendingSubscriptionId: the Razorpay sub_XXX id while awaiting webhook confirmation
-- - pendingPlanId: which Getnayi plan the pending sub is for (PRO/ELITE)
-- - pendingSinceAt: when the checkout started (for reconciliation of stale pendings)
--
-- These are NOT the authoritative subscription fields. planRef is set ONLY by
-- apply_plan_event() on webhook confirmation. These pending columns are a guard
-- against duplicate checkouts while one is in flight.
--
-- Rollback:
--   ALTER TABLE public."User"
--     DROP COLUMN IF EXISTS "pendingSubscriptionId",
--     DROP COLUMN IF EXISTS "pendingPlanId",
--     DROP COLUMN IF EXISTS "pendingSinceAt";

ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS "pendingSubscriptionId" text,
  ADD COLUMN IF NOT EXISTS "pendingPlanId" text CHECK ("pendingPlanId" IS NULL OR "pendingPlanId" = ANY(ARRAY['FREE','PRO','ELITE'])),
  ADD COLUMN IF NOT EXISTS "pendingSinceAt" timestamptz;

COMMENT ON COLUMN public."User"."pendingSubscriptionId" IS 'Razorpay subscription id for a checkout pending webhook confirmation (cleared on activate or after 24h stale)';
COMMENT ON COLUMN public."User"."pendingPlanId" IS 'Plan id the pending subscription is for (resolved server-side from catalog, not client)';
COMMENT ON COLUMN public."User"."pendingSinceAt" IS 'When the pending checkout was initiated; stale pendings (>24h) are reconciled by cron';

-- Index for the stale-pending reconciliation cron.
CREATE INDEX IF NOT EXISTS "User_pendingSubscription_since_idx"
  ON public."User" ("pendingSinceAt")
  WHERE "pendingSubscriptionId" IS NOT NULL;
