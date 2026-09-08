-- get_video_analytics: per-video creator analytics in a single RPC.
-- Aggregates the telemetry the app already records (interaction_events,
-- watch_progress, creator_earnings) into the metric stack the
-- creator studio UI renders: commerce funnel, retention/hook, engagement,
-- per-product click attribution.
--
-- Ownership is enforced inside the function: the caller only ever sees
-- videos whose "creatorId" matches auth.uid(). Anonymous callers get null.

create or replace function public.get_video_analytics(p_video_id text)
returns jsonb
language plpgsql
security definer
stable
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
  v_earnings integer := 0;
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

  -- Single pass over this video's events: per-type counts.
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

  -- Retention from watch_progress (pct is 0-100 per viewer, latest row wins
  -- via the (video_id, viewer_id) primary key).
  select
    coalesce(round(avg(w.pct))::integer, 0),
    coalesce(count(*) filter (where w.pct >= 90), 0),
    coalesce(count(*) filter (where w.pct >= 15), 0)
  into v_avg_pct, v_completed, v_hook
  from public.watch_progress w
  where w.video_id = p_video_id;

  -- 10-bucket retention curve (0-9%, ..., 90-100%).
  select coalesce(jsonb_agg(t.cnt order by t.bucket), '[]'::jsonb)
  into v_curve
  from generate_series(0, 9) as t(bucket)
  left join (
    select least(w.pct / 10, 9) as bucket, count(*) as cnt
    from public.watch_progress w
    where w.video_id = p_video_id
    group by least(w.pct / 10, 9)
  ) d on d.bucket = t.bucket;

  -- Earnings attributed to this video (direct video_id column).
  select coalesce(sum(c.amount_paise), 0)::integer
  into v_earnings
  from public.creator_earnings c
  where c.video_id = p_video_id
    and c.creator_id = v_creator_id
    and coalesce(c.status, '') <> 'REVERSED';

  -- Per-product click attribution for store_click events.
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
    'earningsPaise', v_earnings,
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
