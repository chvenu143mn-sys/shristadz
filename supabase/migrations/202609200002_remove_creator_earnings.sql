-- Owner-mandated removal: creator earnings + (the remaining) payout/earnings
-- surface. Applied 2026-09-20.
--
-- Scope:
--   1. Drop get_video_analytics()'s creator-earnings computation + earningsPaise
--      output (everything else preserved verbatim from the live definition).
--   2. Drop get_creator_earnings_summary().
--   3. Drop creator_earnings and creator_100 tables.
--
-- Preconditions verified against the live project on 2026-09-20:
--   - creator_earnings: 0 rows
--   - creator_100: 0 rows
--   - functions referencing creator_earnings: get_video_analytics,
--     get_creator_earnings_summary (both handled here)
--   - functions referencing creator_100: get_creator_earnings_summary (dropped)
--   - no view depends on either table
--
-- KEPT deliberately (unrelated to earnings): ProductLink.isAffiliate disclosure
-- flag, the non-monetary referral system (referral_events, claim_referral,
-- record_referral_visit, get_me_data).

-- 1. get_video_analytics(): identical to the live definition, minus the
--    creator_earnings read (v_earnings) and the 'earningsPaise' key.
create or replace function public.get_video_analytics(p_video_id text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_creator_id text := auth.uid()::text;
  v_video jsonb;
  v_counts jsonb := '{}'::jsonb;
  v_unique integer := 0;
  v_avg_pct integer := 0;
  v_completed integer := 0;
  v_hook integer := 0;
  v_curve jsonb := '[]'::jsonb;
  v_products jsonb := '[]'::jsonb;
begin
  if v_creator_id is null or nullif(btrim(coalesce(p_video_id, '')), '') is null then
    return null;
  end if;

  select jsonb_build_object(
    'id', v."id",
    'title', v."title",
    'description', v."description",
    'thumbnailUrl', v."thumbnailUrl",
    'duration', coalesce(v."duration", 0),
    'status', v."status",
    'contentType', v."contentType",
    'categoryId', v."categoryId",
    'createdAt', v."createdAt"
  )
  into v_video
  from public."Video" v
  where v."id" = p_video_id
    and v."creatorId" = v_creator_id
    and v."deletedAt" is null;

  if v_video is null then
    return null;
  end if;

  select coalesce(jsonb_object_agg(t.event_type, t.c), '{}'::jsonb)
  into v_counts
  from (
    select e.event_type, count(*) as c
    from public.interaction_events e
    where e.video_id = p_video_id
    group by e.event_type
  ) t;

  select count(distinct e.viewer_id)
  into v_unique
  from public.interaction_events e
  where e.video_id = p_video_id and e.event_type = 'view';

  select
    coalesce(round(avg(w.pct))::integer, 0),
    coalesce(count(*) filter (where w.pct >= 90), 0),
    coalesce(count(*) filter (where w.pct >= 15), 0)
  into v_avg_pct, v_completed, v_hook
  from public.watch_progress w
  where w.video_id = p_video_id;

  select coalesce(jsonb_agg(coalesce(d.cnt, 0) order by t.bucket), '[]'::jsonb)
  into v_curve
  from generate_series(0, 9) as t(bucket)
  left join (
    select least(w.pct / 10, 9) as bucket, count(*) as cnt
    from public.watch_progress w
    where w.video_id = p_video_id
    group by least(w.pct / 10, 9)
  ) d on d.bucket = t.bucket;

  select coalesce(jsonb_agg(t.item order by t.clicks desc, t.title), '[]'::jsonb)
  into v_products
  from (
    select
      jsonb_build_object(
        'id', pl."id",
        'title', pl."title",
        'price', pl."price",
        'storeName', pl."storeName",
        'imageUrl', coalesce(pl."realImageUrl", pl."imageUrl"),
        'clicks', coalesce(c.clicks, 0)
      ) as item,
      coalesce(c.clicks, 0) as clicks,
      pl."title" as title
    from public."ProductLink" pl
    left join (
      select e.product_link_id, count(*) as clicks
      from public.interaction_events e
      where e.video_id = p_video_id and e.event_type = 'store_click'
      group by e.product_link_id
    ) c on c.product_link_id = pl."id"
    where pl."videoId" = p_video_id
  ) t;

  return jsonb_build_object(
    'video', v_video,
    'views', coalesce((v_counts ->> 'view')::integer, 0),
    'uniqueViewers', v_unique,
    'productOpens', coalesce((v_counts ->> 'product_open')::integer, 0),
    'storeClicks', coalesce((v_counts ->> 'store_click')::integer, 0),
    'likes', coalesce((v_counts ->> 'like')::integer, 0),
    'saves', coalesce((v_counts ->> 'save')::integer, 0),
    'shares', coalesce((v_counts ->> 'share')::integer, 0),
    'comments', coalesce((v_counts ->> 'comment')::integer, 0),
    'retention', jsonb_build_object(
      'avgPercent', v_avg_pct,
      'completedCount', v_completed,
      'hookCount', v_hook,
      'curve', v_curve
    ),
    'products', v_products
  );
end;
$function$;

revoke all on function public.get_video_analytics(text) from public;
grant execute on function public.get_video_analytics(text) to authenticated, service_role;

-- 2. Drop the creator earnings summary RPC.
drop function if exists public.get_creator_earnings_summary(text);

-- 3. Drop the creator earnings data structures (verified empty before drop).
drop table if exists public.creator_earnings;
drop table if exists public.creator_100;
