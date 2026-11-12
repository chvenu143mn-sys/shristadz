-- 202611120001_admin_analytics_overview_rpcs.sql
-- Performance (F-5): /api/analytics (admin) runs:
--   1. One SELECT ... head:true per category in Promise.all over the full
--      Category list (an N+1 fan-out of head-count queries per page load).
--   2. A full User row download for the 14-day signup histogram
--      (admin.from("User").select("createdAt").gte("createdAt", start)),
--      transferring every signup row of two weeks.
--
-- Both are aggregates the database already knows how to do, and the repo has a
-- settled pattern for exactly this: admin_aggregate_rpcs (202610130001) ships
-- per-dashboard SQL aggregates, all service_role-only (SEC-006/SEC-007 class).
--
-- SECURITY: EXECUTE granted to service_role ONLY; anon/authenticated revoked.
-- SECURITY INVOKER (default), so a future grant cannot widen access.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

-- ---------------------------------------------------------------------------
-- Per-category published video counts (replaces the N+1 head-count loop).
-- Returns the same shape the route renders: id, name, count.
-- ---------------------------------------------------------------------------
create or replace function public.admin_category_video_counts()
returns table (category_id text, category_name text, video_count bigint)
language sql
stable
as $$
  select c.id, c.name,
         count(v.id) filter (where v.status = 'PUBLISHED')::bigint
  from public."Category" c
  left join public."Video" v on v."categoryId" = c.id
  group by c.id, c.name
  order by c.name;
$$;

-- ---------------------------------------------------------------------------
-- Signups per UTC day (replaces the full User row download).
-- Matches the old JS keying: createdAt.slice(0, 10) == (created_at AT TIME
-- ZONE 'UTC')::date. Counts include every signup row in the window.
-- ---------------------------------------------------------------------------
create or replace function public.admin_signups_by_day(p_start timestamptz)
returns table (day date, signups bigint)
language sql
stable
as $$
  select (u."createdAt" at time zone 'UTC')::date as day,
         count(*)::bigint
  from public."User" u
  where u."createdAt" >= p_start
  group by 1
  order by 1;
$$;

revoke all on function public.admin_category_video_counts() from public;
revoke all on function public.admin_category_video_counts() from anon;
revoke all on function public.admin_category_video_counts() from authenticated;
grant execute on function public.admin_category_video_counts() to service_role;

revoke all on function public.admin_signups_by_day(timestamptz) from public;
revoke all on function public.admin_signups_by_day(timestamptz) from anon;
revoke all on function public.admin_signups_by_day(timestamptz) from authenticated;
grant execute on function public.admin_signups_by_day(timestamptz) to service_role;

-- Rollback:
--   drop function if exists public.admin_category_video_counts();
--   drop function if exists public.admin_signups_by_day(timestamptz);
--   and revert apps/admin/src/app/api/analytics/route.ts to the head-count loop
--   and User row download.
