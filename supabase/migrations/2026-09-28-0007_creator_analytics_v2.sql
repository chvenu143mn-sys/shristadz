-- Creator analytics expansion (2/2): analytics RPCs.
--
-- 1. get_creator_analytics v2 — signature (p_days, p_from, p_to); the old
--    (integer) overload is dropped first so PostgREST named-arg calls stay
--    unambiguous. Returns RAW counts for BOTH windows (current [v_start,v_end),
--    previous = same length before v_start); every rate/funnel/delta is derived
--    in src/lib/analytics/derive.ts (unit-tested). Scoping: video events via
--    the creator's videos; follow/profile_visit rows have video_id NULL and
--    scope via target_id. Watch time = sum of sanitized heartbeat 'sec' rows.
-- 2. get_video_analytics v2 — existing all-time body kept verbatim, plus
--    watchSec, impressions, followsGained, sources, shareChannels, funnel,
--    vsAverage (creator mean over videos with >=1 view).
--
-- Hand-authored; applied via Supabase SQL editor / MCP. Never ORM-pushed.

-- ============================================================
-- 1. get_creator_analytics v2
-- ============================================================
drop function if exists public.get_creator_analytics(integer);

create or replace function public.get_creator_analytics(
  p_days integer default 30,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_now timestamptz := now();
  v_end timestamptz;
  v_start timestamptz;
  v_prev_start timestamptz;
  v_span interval;
  v_days integer;
  v_totals jsonb := '{}'::jsonb;
  v_completion jsonb := '{}'::jsonb;
  v_prev_completion jsonb := '{}'::jsonb;
  v_viewers jsonb := '{}'::jsonb;
  v_target jsonb := '{}'::jsonb;
  v_daily jsonb := '[]'::jsonb;
  v_top jsonb := '[]'::jsonb;
  v_sources jsonb := '[]'::jsonb;
  v_channels jsonb := '[]'::jsonb;
  v_categories jsonb := '[]'::jsonb;
  v_products jsonb := '[]'::jsonb;
  v_meta jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  v_end := coalesce(p_to, v_now);
  if p_from is not null then
    v_start := least(p_from, v_end);
  else
    v_days := least(greatest(coalesce(p_days, 30), 1), 90);
    v_start := v_end - make_interval(days => v_days);
  end if;
  v_span := v_end - v_start;
  v_prev_start := v_start - v_span;
  v_days := greatest(1, ceil(extract(epoch from v_span) / 86400.0)::integer);

  -- 1) Two-window aggregate over scoped events (video + target scoped).
  --    Bounded [v_prev_start, v_end) so calendar ranges never bleed into
  --    periods outside the requested window.
  select coalesce(jsonb_build_object(
    'views',             count(*) filter (where e.event_type = 'view' and e.created_at >= v_start),
    'uniqueViewers',     count(distinct e.viewer_id) filter (where e.event_type = 'view' and e.viewer_id is not null and e.created_at >= v_start),
    'likes',             count(*) filter (where e.event_type = 'like' and e.created_at >= v_start),
    'saves',             count(*) filter (where e.event_type = 'save' and e.created_at >= v_start),
    'shares',            count(*) filter (where e.event_type = 'share' and e.created_at >= v_start),
    'comments',          count(*) filter (where e.event_type = 'comment' and e.created_at >= v_start),
    'productOpens',      count(*) filter (where e.event_type = 'product_open' and e.created_at >= v_start),
    'productImpressions',count(*) filter (where e.event_type = 'product_impression' and e.created_at >= v_start),
    'storeClicks',       count(*) filter (where e.event_type = 'store_click' and e.created_at >= v_start),
    'watchSec',          coalesce(sum(case when e.event_type = 'progress' and e.created_at >= v_start
                                           then (e.meta->>'sec')::integer else 0 end), 0),
    'prevViews',         count(*) filter (where e.event_type = 'view' and e.created_at < v_start),
    'prevUniqueViewers', count(distinct e.viewer_id) filter (where e.event_type = 'view' and e.viewer_id is not null and e.created_at < v_start),
    'prevLikes',         count(*) filter (where e.event_type = 'like' and e.created_at < v_start),
    'prevSaves',         count(*) filter (where e.event_type = 'save' and e.created_at < v_start),
    'prevShares',        count(*) filter (where e.event_type = 'share' and e.created_at < v_start),
    'prevComments',      count(*) filter (where e.event_type = 'comment' and e.created_at < v_start),
    'prevProductOpens',  count(*) filter (where e.event_type = 'product_open' and e.created_at < v_start),
    'prevProductImpressions', count(*) filter (where e.event_type = 'product_impression' and e.created_at < v_start),
    'prevStoreClicks',   count(*) filter (where e.event_type = 'store_click' and e.created_at < v_start),
    'prevWatchSec',      coalesce(sum(case when e.event_type = 'progress' and e.created_at < v_start
                                           then (e.meta->>'sec')::integer else 0 end), 0),
    'lastEvent',         to_char(max(e.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  ), '{}'::jsonb)
  into v_totals
  from public.interaction_events e
  left join public."Video" v on v."id" = e.video_id
  left join public."Category" c on c."id" = v."categoryId"
  where e.created_at >= v_prev_start
    and e.created_at < v_end
    and (
      (e.video_id is not null and v."creatorId" = v_uid and v."deletedAt" is null)
      or (e.video_id is null and e.target_id = v_uid
          and e.event_type in ('follow','profile_visit'))
    );

  -- 2) Windowed completion (from heartbeat pct): viewers reaching >=90%
  --    (completed) / >=15% (hooked). Current AND previous window.
  select coalesce(jsonb_build_object(
    'viewers', count(*),
    'completed', count(*) filter (where t.mx >= 90),
    'hooked', count(*) filter (where t.mx >= 15)
  ), '{}') into v_completion
  from (
    select e.viewer_id,
           max(greatest(0, least(100, coalesce(e.meta->>'pct','0')::integer))) as mx
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'progress' and e.viewer_id is not null
      and e.created_at >= v_start and e.created_at < v_end
    group by e.viewer_id
  ) t;

  select coalesce(jsonb_build_object(
    'viewers', count(*),
    'completed', count(*) filter (where t.mx >= 90)
  ), '{}') into v_prev_completion
  from (
    select e.viewer_id,
           max(greatest(0, least(100, coalesce(e.meta->>'pct','0')::integer))) as mx
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'progress' and e.viewer_id is not null
      and e.created_at >= v_prev_start and e.created_at < v_start
    group by e.viewer_id
  ) t;

  -- 3) New vs returning viewers: "new" = their first-ever view on this
  --    creator's content happened inside the window (unbounded prior scan —
  --    a viewer from a year ago is honestly "returning").
  select coalesce(jsonb_build_object(
    'newViewers', count(*) filter (where p.viewer_id is null),
    'returningViewers', count(*) filter (where p.viewer_id is not null)
  ), '{}') into v_viewers
  from (
    select distinct e.viewer_id
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'view' and e.viewer_id is not null
      and e.created_at >= v_start and e.created_at < v_end
  ) i
  left join (
    select distinct e.viewer_id
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'view' and e.viewer_id is not null
      and e.created_at < v_start
  ) p on p.viewer_id = i.viewer_id;

  -- 4) Target-scoped: follows gained + profile visits (both windows). These
  --    rows have video_id NULL so they never matched the video join above.
  select coalesce(jsonb_build_object(
    'follows', count(*) filter (where e.event_type = 'follow' and e.created_at >= v_start
                                and coalesce(e.meta->>'following','true') <> 'false'),
    'profileVisits', count(*) filter (where e.event_type = 'profile_visit' and e.created_at >= v_start),
    'prevFollows', count(*) filter (where e.event_type = 'follow' and e.created_at < v_start
                                and coalesce(e.meta->>'following','true') <> 'false'),
    'prevProfileVisits', count(*) filter (where e.event_type = 'profile_visit' and e.created_at < v_start)
  ), '{}') into v_target
  from public.interaction_events e
  where e.target_id = v_uid
    and e.event_type in ('follow','profile_visit')
    and e.created_at >= v_prev_start
    and e.created_at < v_end;

  -- 5) Daily IST series (multi-metric; the chart's only data source).
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'day', t.day, 'views', t.views, 'watchSec', t.watch_sec,
      'engagements', t.engagements, 'saves', t.saves, 'shares', t.shares,
      'productOpens', t.product_opens, 'storeClicks', t.store_clicks,
      'follows', t.follows, 'profileVisits', t.profile_visits
    ) order by t.day), '[]'::jsonb)
  into v_daily
  from (
    select to_char((e.created_at + interval '5 hours 30 minutes')::date, 'YYYY-MM-DD') as day,
           count(*) filter (where e.event_type = 'view') as views,
           coalesce(sum(case when e.event_type = 'progress' then (e.meta->>'sec')::integer else 0 end), 0) as watch_sec,
           count(*) filter (where e.event_type in ('like','save','share','comment')) as engagements,
           count(*) filter (where e.event_type = 'save') as saves,
           count(*) filter (where e.event_type = 'share') as shares,
           count(*) filter (where e.event_type = 'product_open') as product_opens,
           count(*) filter (where e.event_type = 'store_click') as store_clicks,
           count(*) filter (where e.event_type = 'follow' and coalesce(e.meta->>'following','true') <> 'false') as follows,
           count(*) filter (where e.event_type = 'profile_visit') as profile_visits
    from public.interaction_events e
    left join public."Video" v on v."id" = e.video_id
    where e.created_at >= v_start
      and e.created_at < v_end
      and (
        (e.video_id is not null and v."creatorId" = v_uid and v."deletedAt" is null)
        or (e.video_id is null and e.target_id = v_uid
            and e.event_type in ('follow','profile_visit'))
      )
    group by 1
  ) t;

  -- 6) Top videos (windowed; per-video completion from heartbeat viewers).
  select coalesce(jsonb_agg(t.item order by t.views desc, t.likes desc, t.video_id), '[]'::jsonb)
  into v_top
  from (
    select jsonb_build_object(
      'videoId', a.video_id,
      'title', a.title,
      'createdAt', to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'views', a.views,
      'likes', a.likes,
      'saves', a.saves,
      'shares', a.shares,
      'comments', a.comments,
      'uniqueViewers', a.uniq,
      'watchSec', a.watch_sec,
      'impressions', a.impr,
      'productOpens', a.popens,
      'storeClicks', a.sclicks,
      'completionPct', case when coalesce(w.viewers, 0) = 0 then 0
                            else round(100.0 * w.completed / w.viewers)::integer end
    ) as item,
    a.views, a.likes, a.video_id
    from (
      select e.video_id,
             coalesce(nullif(v.title, ''), 'Untitled video') as title,
             min(v."createdAt") as created_at,
             count(*) filter (where e.event_type = 'view') as views,
             count(*) filter (where e.event_type = 'like') as likes,
             count(*) filter (where e.event_type = 'save') as saves,
             count(*) filter (where e.event_type = 'share') as shares,
             count(*) filter (where e.event_type = 'comment') as comments,
             count(distinct e.viewer_id) filter (where e.event_type = 'view' and e.viewer_id is not null) as uniq,
             coalesce(sum(case when e.event_type = 'progress' then (e.meta->>'sec')::integer else 0 end), 0) as watch_sec,
             count(*) filter (where e.event_type = 'product_impression') as impr,
             count(*) filter (where e.event_type = 'product_open') as popens,
             count(*) filter (where e.event_type = 'store_click') as sclicks
      from public.interaction_events e
      join public."Video" v on v."id" = e.video_id
      where v."creatorId" = v_uid
        and v."deletedAt" is null
        and e.video_id is not null
        and e.created_at >= v_start
        and e.created_at < v_end
      group by e.video_id, v.title
      having count(*) filter (where e.event_type = 'view') > 0
      order by views desc, likes desc
      limit 10
    ) a
    left join (
      select xm.video_id, xm.viewers, xm.completed
      from (
        select x.video_id,
               count(*) as viewers,
               count(*) filter (where x.mx >= 90) as completed
        from (
          select x2.video_id, x2.viewer_id,
                 max(greatest(0, least(100, coalesce(x2.meta->>'pct','0')::integer))) as mx
          from public.interaction_events x2
          join public."Video" v2 on v2."id" = x2.video_id
          where v2."creatorId" = v_uid and v2."deletedAt" is null
            and x2.event_type = 'progress' and x2.viewer_id is not null
            and x2.created_at >= v_start and x2.created_at < v_end
          group by x2.video_id, x2.viewer_id
        ) x
        group by x.video_id
      ) xm
    ) w on w.video_id = a.video_id
  ) t;

  -- 7) Traffic sources (views by meta.source, windowed).
  select coalesce(jsonb_agg(jsonb_build_object('source', s.src, 'views', s.c) order by s.c desc, s.src), '[]'::jsonb)
  into v_sources
  from (
    select coalesce(nullif(e.meta->>'source', ''), 'unknown') as src,
           count(*) as c
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'view'
      and e.created_at >= v_start and e.created_at < v_end
    group by 1
  ) s;

  -- 8) Share channels (share events' meta.channel — 'device' | 'copy' etc).
  select coalesce(jsonb_agg(jsonb_build_object('channel', ch.name, 'shares', ch.c) order by ch.c desc, ch.name), '[]'::jsonb)
  into v_channels
  from (
    select coalesce(nullif(e.meta->>'channel', ''), 'unknown') as name,
           count(*) as c
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.event_type = 'share'
      and e.created_at >= v_start and e.created_at < v_end
    group by 1
  ) ch;

  -- 9) Categories (windowed events grouped by the video's category).
  select coalesce(jsonb_agg(jsonb_build_object('name', g.name, 'views', g.views, 'storeClicks', g.sclicks, 'watchSec', g.watch_sec) order by g.views desc, g.name), '[]'::jsonb)
  into v_categories
  from (
    select coalesce(nullif(c.name, ''), 'Uncategorized') as name,
           count(*) filter (where e.event_type = 'view') as views,
           count(*) filter (where e.event_type = 'store_click') as sclicks,
           coalesce(sum(case when e.event_type = 'progress' then (e.meta->>'sec')::integer else 0 end), 0) as watch_sec
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    left join public."Category" c on c."id" = v."categoryId"
    where v."creatorId" = v_uid and v."deletedAt" is null
      and e.video_id is not null
      and e.created_at >= v_start and e.created_at < v_end
    group by 1
    having count(*) filter (where e.event_type in ('view','product_impression','product_open','store_click','progress')) > 0
  ) g;

  -- 10) Products: every ProductLink on the creator's videos (zeros included).
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', pl_agg.id, 'title', pl_agg.title,
      'impressions', pl_agg.impr, 'opens', pl_agg.op, 'storeClicks', pl_agg.clicks
    ) order by pl_agg.clicks desc, pl_agg.op desc, pl_agg.title), '[]'::jsonb)
  into v_products
  from (
    select pl."id" as id,
           coalesce(nullif(pl."title", ''), 'Product') as title,
           count(*) filter (where e.event_type = 'product_impression') as impr,
           count(*) filter (where e.event_type = 'product_open') as op,
           count(*) filter (where e.event_type = 'store_click') as clicks
    from public."ProductLink" pl
    join public."Video" v on v."id" = pl."videoId"
      and v."creatorId" = v_uid and v."deletedAt" is null
    left join public.interaction_events e
      on e.product_link_id = pl."id"
     and e.created_at >= v_start and e.created_at < v_end
     and e.event_type in ('product_impression','product_open','store_click')
    group by pl."id", pl."title"
  ) pl_agg;

  -- 11) meta: videos published (both windows) + freshness. Freshness reuses
  --     the aggregate row already scanned in (1) — no extra full-table pass.
  select coalesce(jsonb_build_object(
    'videosPublished', count(*) filter (where v."createdAt" >= v_start),
    'prevVideosPublished', count(*) filter (where v."createdAt" < v_start)
  ), '{}') into v_meta
  from public."Video" v
  where v."creatorId" = v_uid and v."deletedAt" is null
    and v."status" = 'PUBLISHED'
    and v."createdAt" >= v_prev_start
    and v."createdAt" < v_end;

  v_meta := v_meta || jsonb_build_object('freshness', v_totals->'lastEvent');
  v_totals := v_totals - 'lastEvent';

  return jsonb_build_object(
    'days', v_days,
    'range', jsonb_build_object(
      'from', to_char(v_start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'to', to_char(v_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    ),
    'totals', v_totals,
    'completion', jsonb_build_object('current', v_completion, 'prev', v_prev_completion),
    'viewers', v_viewers,
    'target', v_target,
    'daily', v_daily,
    'top', v_top,
    'sources', v_sources,
    'shareChannels', v_channels,
    'categories', v_categories,
    'products', v_products,
    'meta', v_meta
  );
end;
$function$;

revoke all on function public.get_creator_analytics(integer, timestamptz, timestamptz) from public;
grant execute on function public.get_creator_analytics(integer, timestamptz, timestamptz) to authenticated, service_role;

-- ============================================================
-- 2. get_video_analytics v2 (existing body verbatim + additions)
-- ============================================================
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
  v_watch_sec integer := 0;
  v_follows integer := 0;
  v_sources jsonb := '[]'::jsonb;
  v_channels jsonb := '[]'::jsonb;
  v_vs jsonb := '{}'::jsonb;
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
        'clicks', coalesce(c.clicks, 0),
        'impressions', coalesce(i.impr, 0)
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
    left join (
      select e.product_link_id, count(*) as impr
      from public.interaction_events e
      where e.video_id = p_video_id and e.event_type = 'product_impression'
      group by e.product_link_id
    ) i on i.product_link_id = pl."id"
    where pl."videoId" = p_video_id
  ) t;

  -- v2 additions -------------------------------------------------------

  select coalesce(sum(case when (e.meta->>'sec') ~ '^[0-9]+$'
                           then (e.meta->>'sec')::integer else 0 end), 0)
  into v_watch_sec
  from public.interaction_events e
  where e.video_id = p_video_id and e.event_type = 'progress';

  -- follows attributed to this video ride in meta.videoId (client sends it
  -- from the feed); creator-level follows use target_id and live elsewhere.
  select count(*)
  into v_follows
  from public.interaction_events e
  where e.event_type = 'follow'
    and e.meta->>'videoId' = p_video_id
    and coalesce(e.meta->>'following', 'true') <> 'false';

  select coalesce(jsonb_agg(jsonb_build_object('source', s.src, 'views', s.c) order by s.c desc, s.src), '[]'::jsonb)
  into v_sources
  from (
    select coalesce(nullif(e.meta->>'source', ''), 'unknown') as src,
           count(*) as c
    from public.interaction_events e
    where e.video_id = p_video_id and e.event_type = 'view'
    group by 1
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object('channel', ch.name, 'shares', ch.c) order by ch.c desc, ch.name), '[]'::jsonb)
  into v_channels
  from (
    select coalesce(nullif(e.meta->>'channel', ''), 'unknown') as name,
           count(*) as c
    from public.interaction_events e
    where e.video_id = p_video_id and e.event_type = 'share'
    group by 1
  ) ch;

  -- Creator mean over their videos with >=1 view (zero-view videos excluded
  -- so they cannot drag the benchmark). CTR matches the definitions panel:
  -- store clicks / product impressions.
  select coalesce(jsonb_build_object(
    'avgViews', coalesce(round(avg(t.views)), 0),
    'avgSaveRate', coalesce(round(avg(t.save_rate)), 0),
    'avgStoreCtr', coalesce(round(avg(t.ctr)), 0)
  ), '{}') into v_vs
  from (
    select v2."id",
           count(*) filter (where e.event_type = 'view') as views,
           case when count(*) filter (where e.event_type = 'view') > 0
                then 100.0 * count(*) filter (where e.event_type = 'save')
                          / count(*) filter (where e.event_type = 'view')
                else 0 end as save_rate,
           case when count(*) filter (where e.event_type = 'product_impression') > 0
                then 100.0 * count(*) filter (where e.event_type = 'store_click')
                          / count(*) filter (where e.event_type = 'product_impression')
                else 0 end as ctr
    from public."Video" v2
    left join public.interaction_events e on e.video_id = v2."id"
    where v2."creatorId" = v_creator_id and v2."deletedAt" is null
    group by v2."id"
    having count(*) filter (where e.event_type = 'view') > 0
  ) t;

  return jsonb_build_object(
    'video', v_video,
    'views', coalesce((v_counts ->> 'view')::integer, 0),
    'uniqueViewers', v_unique,
    'productOpens', coalesce((v_counts ->> 'product_open')::integer, 0),
    'impressions', coalesce((v_counts ->> 'product_impression')::integer, 0),
    'storeClicks', coalesce((v_counts ->> 'store_click')::integer, 0),
    'likes', coalesce((v_counts ->> 'like')::integer, 0),
    'saves', coalesce((v_counts ->> 'save')::integer, 0),
    'shares', coalesce((v_counts ->> 'share')::integer, 0),
    'comments', coalesce((v_counts ->> 'comment')::integer, 0),
    'watchSec', v_watch_sec,
    'followsGained', v_follows,
    'retention', jsonb_build_object(
      'avgPercent', v_avg_pct,
      'completedCount', v_completed,
      'hookCount', v_hook,
      'curve', v_curve
    ),
    'products', v_products,
    'sources', v_sources,
    'shareChannels', v_channels,
    'funnel', jsonb_build_object(
      'views', coalesce((v_counts ->> 'view')::integer, 0),
      'engagements',
        coalesce((v_counts ->> 'like')::integer, 0)
        + coalesce((v_counts ->> 'save')::integer, 0)
        + coalesce((v_counts ->> 'share')::integer, 0)
        + coalesce((v_counts ->> 'comment')::integer, 0),
      'productOpens', coalesce((v_counts ->> 'product_open')::integer, 0),
      'storeClicks', coalesce((v_counts ->> 'store_click')::integer, 0)
    ),
    'vsAverage', v_vs
  );
end;
$function$;

revoke all on function public.get_video_analytics(text) from public;
grant execute on function public.get_video_analytics(text) to authenticated, service_role;
