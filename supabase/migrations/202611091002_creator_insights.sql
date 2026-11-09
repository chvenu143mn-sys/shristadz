-- 202611091002_creator_insights.sql
--
-- Creator insight cards (design spec 2026-11-09): last-24h pulse, follower
-- growth over time, and best time-to-post (hour-of-day distribution). Reads
-- existing interaction_events rows scoped to the creator's own content
-- (Video.creatorId for video/product events; target_id for follow events).
-- Ownership-guarded.

create or replace function public.creator_insights(
  p_user_id text,
  p_days integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor text := auth.uid()::text;
  v_since timestamptz := now() - make_interval(days => p_days);
  v_last24 timestamptz := now() - interval '24 hours';
  v_result jsonb;
begin
  if v_actor is distinct from p_user_id
     and not exists (select 1 from public."User" u where u.id = v_actor and u.role in ('ADMIN')) then
    raise exception 'Forbidden';
  end if;

  select jsonb_build_object(
    'last24h', jsonb_build_object(
      'views', (select count(*)::bigint from public.interaction_events e where e.event_type = 'view' and e.created_at >= v_last24 and exists (select 1 from public."Video" v where v.id = e.video_id and v."creatorId" = p_user_id)),
      'engagements', (select count(*)::bigint from public.interaction_events e where e.event_type in ('like','save','share','comment') and e.created_at >= v_last24 and exists (select 1 from public."Video" v where v.id = e.video_id and v."creatorId" = p_user_id)),
      'opens', (select count(*)::bigint from public.interaction_events e where e.event_type = 'product_open' and e.created_at >= v_last24 and exists (select 1 from public."Video" v where v.id = e.video_id and v."creatorId" = p_user_id)),
      'clicks', (select count(*)::bigint from public.interaction_events e where e.event_type = 'store_click' and e.created_at >= v_last24 and exists (select 1 from public."Video" v where v.id = e.video_id and v."creatorId" = p_user_id))
    ),
    'dailyFollows', (
      select coalesce(jsonb_agg(row_to_jsonb(f) order by f.day), '[]'::jsonb)
        from (
          select (e.created_at at time zone 'UTC')::date as day, count(*)::bigint as follows
            from public.interaction_events e
           where e.event_type = 'follow'
             and e.target_id = p_user_id
             and e.created_at >= v_since
           group by 1
        ) f
    ),
    'hourlyViews', (
      select coalesce(jsonb_agg(row_to_jsonb(h) order by h.hour), '[]'::jsonb)
        from (
          select extract(hour from e.created_at at time zone 'UTC')::int as hour,
                 count(*)::bigint as views
            from public.interaction_events e
           where e.event_type = 'view'
             and e.created_at >= v_since
             and exists (select 1 from public."Video" v where v.id = e.video_id and v."creatorId" = p_user_id)
           group by 1
        ) h
    )
  ) into v_result;

  return v_result;
end;
$function$;

comment on function public.creator_insights is
  'Creator insight cards (last 24h pulse, daily follows, hourly views). Ownership-guarded.';

revoke all on function public.creator_insights(text, integer) from public, anon;
grant execute on function public.creator_insights(text, integer) to authenticated, service_role;
