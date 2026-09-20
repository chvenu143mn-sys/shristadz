-- 202609200003 — get_weekly_trending_videos RPC
-- Replaces the direct .from("Video") query in src/app/api/weekly/route.ts which
-- bypassed video_visibility_ok(). The new RPC enforces published status,
-- deletedAt IS NULL, video_visibility_ok(), and Block exclusion — the same
-- gates get_feed_videos applies — so trending cannot leak private/followers-only/
-- only_me or soft-deleted videos via the public weekly cache.

create or replace function public.get_weekly_trending_videos(p_since timestamptz default (now() - interval '7 days'))
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_viewer_id text := auth.uid()::text;
begin
  return jsonb_build_object(
    'videos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v."id",
        'title', v."title",
        'thumbnailUrl', v."thumbnailUrl",
        'viewCount', coalesce(v."viewCount", 0),
        'likeCount', coalesce(v."likeCount", 0),
        'createdAt', v."createdAt",
        'creator', jsonb_build_object(
          'id', u."id", 'username', u."username", 'name', u."name",
          'image', u."image", 'isVerified', u."isVerified"
        )
      )
      order by v."viewCount" desc nulls last, v."createdAt" desc, v."id" desc)
      from public."Video" v
      join public."User" u on u."id" = v."creatorId"
      where v."status" = 'PUBLISHED'
        and v."deletedAt" is null
        and v."createdAt" >= p_since
        and public.video_visibility_ok(v, v_viewer_id)
        and (v_viewer_id is null or not exists (
          select 1 from public."Block" b
          where (b."blockerId" = v_viewer_id and b."blockedId" = u."id")
             or (b."blockerId" = u."id" and b."blockedId" = v_viewer_id)
        ))
      limit 10
    ), '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.get_weekly_trending_videos(timestamptz) from public;
revoke all on function public.get_weekly_trending_videos(timestamptz) from anon;
grant execute on function public.get_weekly_trending_videos(timestamptz) to anon, authenticated, service_role;
