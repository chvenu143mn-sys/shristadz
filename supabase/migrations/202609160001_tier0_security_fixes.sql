-- Tier 0 security fixes — closes live data leaks and public write primitives.
--
-- Findings addressed (from the subscription security audit):
--   C1 get_creator_earnings_summary — SECURITY DEFINER, granted to anon+authenticated,
--      caller-supplied creator id with no ownership check. Any caller (even
--      unauthenticated) could read any creator's revenue, payouts and top videos.
--   C2 get_brand_dashboard — same pattern, and has ZERO callers in the app.
--      Dead function that leaks brand views/opens/clicks/watch-through.
--   C4 increment_views_batch — SECURITY DEFINER, granted to anon, blindly
--      `UPDATE "Video" SET "viewCount" = viewCount + 1 WHERE id = ANY(p_ids)`.
--      An unauthenticated caller could inflate any video's view count without
--      limit by POSTing to /rest/v1/rpc/increment_views_batch.
--
-- Rollback:
--   get_creator_earnings_summary: restore the LANGUAGE sql body from
--     supabase/migrations/202608230002_catalog_earnings_growth.sql:302-350
--     and re-grant EXECUTE to anon, authenticated.
--   get_brand_dashboard: restore the body from the same file, lines 357-401.
--   increment_views_batch: restore the body below and re-grant EXECUTE to anon,
--     authenticated (and revert src/app/api/events/batch/route.ts to the
--     user-session client).
--
-- NOTE: these fixes must be applied together with the matching code change in
-- src/app/api/events/batch/route.ts (admin client for increment_views_batch),
-- otherwise view counting stops.

-- ---------------------------------------------------------------------------
-- 1. get_creator_earnings_summary — enforce ownership server-side.
--    Allowed: the creator themselves, or service_role (admin/server code).
--    Everyone else gets NULL (callers treat NULL as not-found, matching the
--    get_video_analytics pattern).
-- ---------------------------------------------------------------------------
create or replace function public.get_creator_earnings_summary(p_creator_id text)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  -- service_role (server code) may read any creator's summary.
  -- A signed-in user may read only their own; everyone else gets NULL.
  select case
    when auth.role() = 'service_role' or auth.uid()::text = p_creator_id
    then jsonb_build_object(
      'totalClicks', (
        select count(*) from public.interaction_events ie
        join public."Video" v on v.id = ie.video_id
        where v."creatorId" = p_creator_id and ie.event_type = 'store_click'
      ),
      'totalProductOpens', (
        select count(*) from public.interaction_events ie
        join public."Video" v on v.id = ie.video_id
        where v."creatorId" = p_creator_id and ie.event_type = 'product_open'
      ),
      'totalViews', (
        select count(*) from public.interaction_events ie
        join public."Video" v on v.id = ie.video_id
        where v."creatorId" = p_creator_id and ie.event_type = 'view'
      ),
      'earningsPaise', (
        select coalesce(sum(amount_paise), 0) from public.creator_earnings
        where creator_id = p_creator_id and event_type in ('store_click','product_open','bonus') and status <> 'REVERSED'
      ),
      'paidPaise', (
        select coalesce(sum(amount_paise), 0) from public.creator_earnings
        where creator_id = p_creator_id and event_type = 'payout' and status = 'PAID'
      ),
      'isCreator100', exists (select 1 from public.creator_100 where user_id = p_creator_id),
      'topVideos', coalesce((
        select jsonb_agg(j) from (
          select jsonb_build_object(
            'id', v.id,
            'title', v.title,
            'thumbnailUrl', v."thumbnailUrl",
            'clicks', (select count(*) from public.interaction_events ie where ie.video_id = v.id and ie.event_type = 'store_click'),
            'views', (select count(*) from public.interaction_events ie where ie.video_id = v.id and ie.event_type = 'view')
          ) as j
          from public."Video" v
          where v."creatorId" = p_creator_id and v.status = 'PUBLISHED'
          order by (select count(*) from public.interaction_events ie where ie.video_id = v.id and ie.event_type = 'store_click') desc
          limit 10
        ) rows
      ), '[]'::jsonb)
    )
    else null
  end;
$function$;

-- Unauthenticated callers must not reach creator revenue data at all.
revoke all on function public.get_creator_earnings_summary(text) from public;
revoke all on function public.get_creator_earnings_summary(text) from anon;
grant execute on function public.get_creator_earnings_summary(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. get_brand_dashboard — dead (no callers anywhere in src/ or apps/admin)
--    and leaks brand performance to anon. Remove it outright.
--    If it is ever needed, rebuild it WITH an auth.uid() ownership check
--    against "BrandProfile"."userId" rather than restoring this version.
-- ---------------------------------------------------------------------------
revoke all on function public.get_brand_dashboard(text) from public;
revoke all on function public.get_brand_dashboard(text) from anon;
revoke all on function public.get_brand_dashboard(text) from authenticated;
drop function if exists public.get_brand_dashboard(text);

-- ---------------------------------------------------------------------------
-- 3. increment_views_batch — make it server-only.
--    The only legitimate caller is src/app/api/events/batch/route.ts, which
--    already applies a per-IP rate limit, an origin check, and a per-IP+video
--    view throttle. Exposing this function to anon/authenticated let anyone
--    bypass all of that and inflate view counts directly.
--    The route now calls it with the service-role client.
-- ---------------------------------------------------------------------------
revoke all on function public.increment_views_batch(text[]) from public;
revoke all on function public.increment_views_batch(text[]) from anon;
revoke all on function public.increment_views_batch(text[]) from authenticated;
grant execute on function public.increment_views_batch(text[]) to service_role;
