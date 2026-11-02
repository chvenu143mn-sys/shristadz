-- 202610130001_admin_aggregate_rpcs.sql
-- Performance audit 2026-10-11 -- PERF-009, PERF-010, PERF-011, PERF-012.
--
-- Four admin dashboard routes aggregate in JavaScript over raw row downloads:
--
--   PERF-009 /api/intent         5,000 interaction_events + 5,000 watch_progress
--                                rows per request, re-fetched on every page of a
--                                50-row table. The audit notes `totals` was
--                                computed from the same truncation, so it was
--                                wrong at scale -- the GROUP BY below is the
--                                prescribed fix, not a pure optimisation.
--   PERF-010 /api/analytics      50,000 interaction_events rows (~2 MB JSON)
--                                downloaded to compute COUNT(DISTINCT viewer_id)
--                                per day -- one SQL GROUP BY.
--   PERF-011 /api/brand-dashboard 20,000 event rows streamed to count three
--                                integers per product; the result set can never
--                                exceed 200 products x 3 types = 600 rows.
--   PERF-012 /api/counts         every published Video row downloaded to
--                                SUM("viewCount") -- the single headline number
--                                on the admin dashboard.
--
-- All four are aggregates the database already knows how to do. Each function
-- below returns the SAME shape the route then renders, so the routes keep their
-- response contract byte-for-byte -- only the wire volume and the number of
-- round trips change.
--
-- SECURITY: EXECUTE is granted to service_role ONLY. These are admin-console
-- read paths, always called through createAdminClient() (SUPABASE_SERVICE_ROLE_KEY).
-- anon and authenticated are explicitly revoked so no new anon-reachable RPC is
-- introduced -- that is the exact defect class SEC-006/SEC-007 closed. The
-- functions are SECURITY INVOKER (the default), so a future grant cannot widen
-- access beyond the caller's own table rights.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

-- ---------------------------------------------------------------------------
-- PERF-012 -- total views over published videos.
-- Replaces: admin.from("Video").select("viewCount").eq("status","PUBLISHED")
--           then reduce() over every row. Matches the old JS exactly:
--           (v.viewCount ?? 0) summed == coalesce(sum("viewCount"), 0).
-- ---------------------------------------------------------------------------
create or replace function public.admin_total_view_count()
returns bigint
language sql
stable
as $$
  select coalesce(sum(v."viewCount"), 0)::bigint
  from public."Video" v
  where v.status = 'PUBLISHED';
$$;

-- ---------------------------------------------------------------------------
-- PERF-011 -- per-product counters for the three commerce event types.
-- Replaces: .in("product_link_id", ids).in("event_type", [...]).limit(20000)
--           then a JS loop incrementing three integers.
-- ---------------------------------------------------------------------------
create or replace function public.admin_brand_event_counts(p_product_ids text[])
returns table (product_link_id text, event_type text, event_count bigint)
language sql
stable
as $$
  select e.product_link_id, e.event_type, count(*)::bigint
  from public.interaction_events e
  where e.product_link_id = any (p_product_ids)
    and e.product_link_id is not null
    and e.event_type in ('product_impression', 'store_click', 'coupon_copy')
  group by e.product_link_id, e.event_type;
$$;

-- ---------------------------------------------------------------------------
-- PERF-010 -- daily active users (distinct viewer_id per UTC day).
-- Replaces: .select("viewer_id, created_at").gte("created_at", start).limit(50_000)
--           then 14 JS Sets accumulating String(viewer_id).
-- The JS keys days off `created_at.slice(0, 10)` of the ISO string, i.e. the UTC
-- date, so the grouping is (created_at AT TIME ZONE 'UTC')::date to match. Rows
-- with a null viewer_id are excluded because the old loop only added when
-- `ev.viewer_id` was truthy.
-- ---------------------------------------------------------------------------
create or replace function public.admin_dau_by_day(p_start timestamptz)
returns table (day date, dau bigint)
language sql
stable
as $$
  select (e.created_at at time zone 'UTC')::date as day,
         count(distinct e.viewer_id)::bigint
  from public.interaction_events e
  where e.created_at >= p_start
    and e.viewer_id is not null
  group by 1
  order by 1;
$$;

-- ---------------------------------------------------------------------------
-- PERF-009 -- funnel counters, aggregated per (video, event_type).
-- Replaces: .select("video_id, event_type").order("created_at").limit(5000)
--           then a 70-line JS switch. `video_id IS NOT NULL` matches the old
--           `if (!vid) continue;`. This also corrects `totals`, which the audit
--           flagged as wrong at scale because it was computed from the same
--           truncated 5,000 rows.
-- ---------------------------------------------------------------------------
create or replace function public.admin_funnel_events()
returns table (video_id text, event_type text, event_count bigint)
language sql
stable
as $$
  select e.video_id, e.event_type, count(*)::bigint
  from public.interaction_events e
  where e.video_id is not null
  group by e.video_id, e.event_type;
$$;

-- ---------------------------------------------------------------------------
-- PERF-009 -- average watch percentage per video.
-- Replaces: .select("video_id, pct").in("video_id", ids).limit(5000)
--           then JS sum/count + Math.round.
-- coalesce(pct, 0) matches `Number(w.pct ?? 0)` so a null pct counts as zero
-- rather than being skipped by avg(), keeping the rendered number identical.
-- ---------------------------------------------------------------------------
create or replace function public.admin_watch_avg(p_video_ids text[])
returns table (video_id text, avg_pct integer, watch_count bigint)
language sql
stable
as $$
  select w.video_id,
         round(avg(coalesce(w.pct, 0)))::integer,
         count(*)::bigint
  from public.watch_progress w
  where w.video_id = any (p_video_ids)
  group by w.video_id;
$$;

-- ---------------------------------------------------------------------------
-- Grants -- service_role only. Revoking from PUBLIC is what actually closes
-- the default: without it every function is executable by PUBLIC on creation.
-- ---------------------------------------------------------------------------
revoke all on function public.admin_total_view_count() from public;
revoke all on function public.admin_total_view_count() from anon;
revoke all on function public.admin_total_view_count() from authenticated;
grant execute on function public.admin_total_view_count() to service_role;

revoke all on function public.admin_brand_event_counts(text[]) from public;
revoke all on function public.admin_brand_event_counts(text[]) from anon;
revoke all on function public.admin_brand_event_counts(text[]) from authenticated;
grant execute on function public.admin_brand_event_counts(text[]) to service_role;

revoke all on function public.admin_dau_by_day(timestamptz) from public;
revoke all on function public.admin_dau_by_day(timestamptz) from anon;
revoke all on function public.admin_dau_by_day(timestamptz) from authenticated;
grant execute on function public.admin_dau_by_day(timestamptz) to service_role;

revoke all on function public.admin_funnel_events() from public;
revoke all on function public.admin_funnel_events() from anon;
revoke all on function public.admin_funnel_events() from authenticated;
grant execute on function public.admin_funnel_events() to service_role;

revoke all on function public.admin_watch_avg(text[]) from public;
revoke all on function public.admin_watch_avg(text[]) from anon;
revoke all on function public.admin_watch_avg(text[]) from authenticated;
grant execute on function public.admin_watch_avg(text[]) to service_role;

-- Rollback:
--   drop function if exists public.admin_total_view_count();
--   drop function if exists public.admin_brand_event_counts(text[]);
--   drop function if exists public.admin_dau_by_day(timestamptz);
--   drop function if exists public.admin_funnel_events();
--   drop function if exists public.admin_watch_avg(text[]);
--   and revert apps/admin/src/app/api/{counts,brand-dashboard,analytics,intent}/route.ts
--   to their row-download implementations.
