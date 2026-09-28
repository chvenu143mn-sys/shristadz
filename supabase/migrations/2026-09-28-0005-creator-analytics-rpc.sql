-- get_creator_analytics: per-creator dashboard analytics in one RPC.
-- Range-limited aggregate over interaction_events for the caller's own
-- videos (7/30/90 days): totals, previous-period views for growth,
-- daily IST series, top videos, and traffic-source split (meta.source,
-- classified by POST /api/events/batch from the referer).
--
-- Ownership is enforced inside the function: data is scoped to
-- auth.uid()'s videos. Anonymous callers get null.

create or replace function public.get_creator_analytics(p_days integer)
returns jsonb
language plpgsql
security definer
stable
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_days integer;
  v_now timestamptz := now();
  v_start timestamptz;
  v_prev_start timestamptz;
  v_totals jsonb := '{}'::jsonb;
  v_prev_views bigint := 0;
  v_daily jsonb := '[]'::jsonb;
  v_top jsonb := '[]'::jsonb;
  v_sources jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  v_days := least(greatest(coalesce(p_days, 30), 1), 90);
  v_start := v_now - make_interval(days => v_days);
  v_prev_start := v_now - make_interval(days => v_days * 2);

  select coalesce(jsonb_build_object(
    'views', count(*) filter (where e.event_type = 'view'),
    'uniqueViewers', count(distinct e.viewer_id) filter (where e.event_type = 'view'),
    'likes', count(*) filter (where e.event_type = 'like'),
    'saves', count(*) filter (where e.event_type = 'save'),
    'shares', count(*) filter (where e.event_type = 'share'),
    'comments', count(*) filter (where e.event_type = 'comment'),
    'productOpens', count(*) filter (where e.event_type = 'product_open'),
    'storeClicks', count(*) filter (where e.event_type = 'store_click')
  ), '{}'::jsonb)
  into v_totals
  from public.interaction_events e
  join public."Video" v on v."id" = e.video_id
  where v."creatorId" = v_uid
    and v."deletedAt" is null
    and e.created_at >= v_start;

  select count(*)
  into v_prev_views
  from public.interaction_events e
  join public."Video" v on v."id" = e.video_id
  where v."creatorId" = v_uid
    and v."deletedAt" is null
    and e.event_type = 'view'
    and e.created_at >= v_prev_start
    and e.created_at < v_start;

  select coalesce(jsonb_agg(
    jsonb_build_object('day', t.day, 'views', t.c)
    order by t.day
  ), '[]'::jsonb)
  into v_daily
  from (
    select to_char((e.created_at + interval '5 hours 30 minutes')::date, 'YYYY-MM-DD') as day,
           count(*) as c
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid
      and v."deletedAt" is null
      and e.event_type = 'view'
      and e.created_at >= v_start
    group by 1
  ) t;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'videoId', t.video_id,
      'title', t.title,
      'views', t.views,
      'likes', t.likes
    ) order by t.views desc, t.likes desc
  ), '[]'::jsonb)
  into v_top
  from (
    select v.id as video_id,
           coalesce(nullif(v.title, ''), 'Untitled video') as title,
           count(*) filter (where e.event_type = 'view') as views,
           count(*) filter (where e.event_type = 'like') as likes
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid
      and v."deletedAt" is null
      and e.event_type in ('view', 'like')
      and e.created_at >= v_start
    group by v.id, v.title
    having count(*) filter (where e.event_type = 'view') > 0
    order by views desc, likes desc
    limit 5
  ) t;

  select coalesce(jsonb_agg(
    jsonb_build_object('source', t.src, 'views', t.c)
    order by t.c desc
  ), '[]'::jsonb)
  into v_sources
  from (
    select coalesce(nullif(e.meta ->> 'source', ''), 'unknown') as src,
           count(*) as c
    from public.interaction_events e
    join public."Video" v on v."id" = e.video_id
    where v."creatorId" = v_uid
      and v."deletedAt" is null
      and e.event_type = 'view'
      and e.created_at >= v_start
    group by 1
  ) t;

  return jsonb_build_object(
    'days', v_days,
    'totals', v_totals,
    'prevViews', v_prev_views,
    'daily', v_daily,
    'top', v_top,
    'sources', v_sources
  );
end;
$function$;

revoke all on function public.get_creator_analytics(integer) from public;
grant execute on function public.get_creator_analytics(integer) to authenticated, service_role;
