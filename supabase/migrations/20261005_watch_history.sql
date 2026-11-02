-- 20261005_watch_history.sql
-- FIX: watch progress was write-only (heartbeats recorded, no reader) while
-- the app claimed "keeps your place". Reader RPC for continue-watching:
-- the caller's most recently touched videos that are started-but-unfinished
-- (2 <= pct < 95) and still PUBLISHED + visible. Cursor is updated_at ISO.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: drop function public.get_my_watch_history(timestamptz, integer).

create or replace function public.get_my_watch_history(
  p_cursor timestamptz default null,
  p_limit integer default 20
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_items jsonb;
  v_next timestamptz;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;

  select coalesce(jsonb_agg(row order by row->>'updatedAt' desc), '[]'::jsonb)
    into v_items
  from (
    select jsonb_build_object(
      'videoId', v."id",
      'title', v."title",
      'thumbnailUrl', v."thumbnailUrl",
      'pct', w.pct,
      'secondsWatched', w.seconds_watched,
      'updatedAt', w.updated_at,
      'creator', jsonb_build_object(
        'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image")
    ) as row,
    w.updated_at as ts
    from public.watch_progress w
    join public."Video" v on v."id" = w.video_id
      and v."status" = 'PUBLISHED'
      and v."deletedAt" is null
    left join public."User" u on u."id" = v."creatorId"
    where w.viewer_id = v_uid
      and w.pct >= 2 and w.pct < 95
      and (p_cursor is null or w.updated_at < p_cursor)
      and public.video_visibility_ok(v, v_uid)
    order by w.updated_at desc
    limit v_limit + 1
  ) t;

  if jsonb_array_length(coalesce(v_items, '[]'::jsonb)) > v_limit then
    v_next := (v_items->(v_limit)->>'updatedAt')::timestamptz;
    v_items := (
      select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
      from jsonb_array_elements(v_items) with ordinality as x(elem, ord)
      where ord <= v_limit
    );
  else
    v_next := null;
  end if;

  return jsonb_build_object('items', coalesce(v_items, '[]'::jsonb), 'nextCursor', v_next);
end;
$function$;

revoke all on function public.get_my_watch_history(timestamptz, integer) from public;
grant execute on function public.get_my_watch_history(timestamptz, integer) to authenticated, service_role;
