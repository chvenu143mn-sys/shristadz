-- 202611280002_notification_detail.sql
--
-- The activity list links every row to its own deep-link detail page. The page
-- needs the enriched single row (actor profile + video title/poster) without
-- re-running the paginated feed RPC, and without exposing other users' rows.
--
-- SECURITY DEFINER + owner check: the actor join cannot run under the caller's
-- RLS (public."User" select is own-row only), same reason get_notifications_feed
-- is SECURITY DEFINER.
--
-- Returns NULL when the id does not exist OR belongs to another user, so the
-- route can notFound() without leaking existence.
--
-- Apply via Supabase SQL editor / supabase MCP. Rollback: drop the function.

create or replace function public.get_notification_detail(p_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := (select auth.uid())::text;
  v_row jsonb;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;

  select jsonb_build_object(
    'id', n."id",
    'type', n."type",
    'title', n."title",
    'body', n."body",
    'isRead', n."isRead",
    'createdAt', n."createdAt",
    'route', n."route",
    'data', n."data",
    'actor', case when n."data" ? 'actorId' then jsonb_build_object(
      'id', n."data"->>'actorId',
      'username', n."data"->>'actorUsername',
      'name', n."data"->>'actorName',
      'image', u."image",
      'isVerified', u."isVerified"
    ) else null end,
    'video', case when n."data" ? 'videoId' then jsonb_build_object(
      'id', n."data"->>'videoId',
      'title', v."title",
      'thumbnailUrl', coalesce(v."thumbnailUrl", '')
    ) else null end
  )
  into v_row
  from public."Notification" n
  left join public."User" u on u."id" = n."data"->>'actorId'
  left join public."Video" v on v."id" = n."data"->>'videoId'
  where n."id" = p_id
    and n."userId" = v_uid;

  return v_row;
end;
$function$;

revoke all on function public.get_notification_detail(text) from public;
revoke all on function public.get_notification_detail(text) from anon;
grant execute on function public.get_notification_detail(text) to authenticated, service_role;
