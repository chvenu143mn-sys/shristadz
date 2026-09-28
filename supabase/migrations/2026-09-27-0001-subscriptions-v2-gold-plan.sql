-- Subscriptions v2: allow plan id 'GOLD' (Creator Gold).
-- Constraint names verified from pg_constraint on 2026-09-27:
--   user_plan_check          (migration 202609160002 added it unquoted -> folded lowercase)
--   User_pendingPlanId_check (auto-named from case-preserved identifiers, 2026-09-23)
-- Existing rows are all 'FREE', so widening is non-destructive.

alter table public."User" drop constraint if exists user_plan_check;
alter table public."User" add constraint user_plan_check
  check (plan = any (array['FREE','PRO','GOLD','ELITE']));

alter table public."User" drop constraint if exists "User_pendingPlanId_check";
alter table public."User" add constraint "User_pendingPlanId_check"
  check ("pendingPlanId" is null
         or "pendingPlanId" = any (array['FREE','PRO','GOLD','ELITE']));

-- Rollback:
--   drop constraint user_plan_check / "User_pendingPlanId_check" and re-add
--   with the old 3-value arrays.
