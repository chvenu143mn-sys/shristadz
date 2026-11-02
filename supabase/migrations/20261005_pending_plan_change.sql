-- 20261005_pending_plan_change.sql
-- FIX: plan-change via Razorpay wrote no DB row — a missed/delayed webhook left
-- the database on the old plan with no local record ("initiated, effective at
-- renewsAt" with nothing to show). These nullable columns record the intent;
-- the webhook clears them when the new plan takes effect, and the status route
-- stale-clears them after 7 days. Reads/writes are best-effort (try/catch) so
-- code keeps working if this migration is not yet applied.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: alter table public."User" drop column if exists "pendingPlanChangeTo";
-- alter table public."User" drop column if exists "pendingPlanChangeAt";

alter table public."User"
  add column if not exists "pendingPlanChangeTo" text null;
alter table public."User"
  add column if not exists "pendingPlanChangeAt" timestamptz null;

create index if not exists "User_pending_plan_change_idx"
  on public."User" ("pendingPlanChangeAt")
  where "pendingPlanChangeTo" is not null;
