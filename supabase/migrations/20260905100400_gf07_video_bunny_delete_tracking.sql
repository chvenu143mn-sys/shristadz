-- 20260905100400_gf07_video_bunny_delete_tracking.sql
-- GF-07: track Bunny cleanup state on Video; delete_my_video records the guid and
-- marks bunny_deleted=false while CDN cleanup is pending + pending-delete view.
-- Current live delete_my_video is the REMOVED variant from 20260831040000.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: drop view public.videos_pending_bunny_delete; re-apply 20260831040000 delete_my_video; alter table public."Video" drop column if exists bunny_guid; alter table public."Video" drop column if exists bunny_deleted;

alter table public."Video" add column if not exists bunny_deleted boolean default null;
alter table public."Video" add column if not exists bunny_guid text;

create index if not exists "Video_bunny_pending_idx"
  on public."Video" ("status")
  where "status" = 'REMOVED' and bunny_deleted is distinct from true;

create or replace function public.delete_my_video(p_video_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_uid text := (select auth.uid())::text;
  v_url text;
  v_guid text;
  v_found boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT "videoUrl" INTO v_url
    FROM public."Video"
   WHERE "id" = p_video_id AND "creatorId" = v_uid;

  v_guid := substring(v_url from 'b-cdn\.net/([0-9a-f-]{36})/');

  UPDATE public."Video"
     SET "status" = 'REMOVED',
         "deletedAt" = now(),
         "updatedAt" = now(),
         bunny_guid = coalesce(v_guid, bunny_guid),
         bunny_deleted = case when coalesce(v_guid, bunny_guid) is null then bunny_deleted else false end
   WHERE "id" = p_video_id
     AND "creatorId" = v_uid
     AND "status" <> 'REMOVED'
  RETURNING TRUE INTO v_found;

  RETURN jsonb_build_object('deleted', coalesce(v_found, false));
END;
$function$;

revoke all on function public.delete_my_video(text) from public;
grant execute on function public.delete_my_video(text) to authenticated, service_role;

create or replace view public.videos_pending_bunny_delete as
select "id", "creatorId", "videoUrl", bunny_guid, "deletedAt"
  from public."Video"
 where "status" = 'REMOVED'
   and bunny_deleted is distinct from true;

revoke all on table public.videos_pending_bunny_delete from public, anon, authenticated;
grant select on table public.videos_pending_bunny_delete to service_role;
