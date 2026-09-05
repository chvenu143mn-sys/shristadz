-- 20260905101507_h333_trending_account_status.sql
-- H3-33: get_trending_data's topCreators/topBrands subqueries ranked purely by
-- followerCount with no lifecycle filter, so DELETED / DELETION_PENDING
-- accounts (purged to 'Deleted User' shells) could surface in trending.
-- Fix: exclude users with accountStatus IN ('DELETED','DELETION_PENDING') in
-- both subqueries. Column name "accountStatus" verified in
-- 20260831040000_account_lifecycle_consolidated.sql (text NOT NULL DEFAULT
-- 'ACTIVE', so plain NOT IN is null-safe). Videos query + shape unchanged.
-- Body based on 20260831060000 get_trending_data.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-apply 20260831060000 get_trending_data.

create or replace function public.get_trending_data(
  p_limit integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_limit int := greatest(least(coalesce(p_limit, 30), 50), 1);
  v_viewer_id text;
  v_videos jsonb;
  v_creators jsonb;
  v_brands jsonb;
begin
  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v."id", 'title', v."title", 'description', v."description",
    'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration", 'contentType', v."contentType",
    'likeCount', v."likeCount", 'commentCount', v."commentCount",
    'shareCount', v."shareCount", 'saveCount', v."saveCount", 'viewCount', v."viewCount",
    'createdAt', v."createdAt",
    'disclosure', v."disclosure",
    'category', case when c."id" is null then null
      else jsonb_build_object('slug', c."slug", 'name', c."name") end,
    'creator', jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified", 'followerCount', u."followerCount",
      'creatorProfile', case when cp."displayName" is not null
        then jsonb_build_object('displayName', cp."displayName")
        else null end),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p."id", 'title', p."title", 'url', p."url",
        'price', p."price", 'imageUrl', p."imageUrl", 'realImageUrl', p."realImageUrl", 'isAffiliate', p."isAffiliate"))
      from public."ProductLink" p where p."videoId" = v."id"), '[]'::jsonb)
  ) order by v."likeCount" desc, v."createdAt" desc), '[]'::jsonb)
  into v_videos
  from public."Video" v
  join public."User" u on u."id" = v."creatorId"
  left join public."CreatorProfile" cp on cp."userId" = u."id"
  left join public."Category" c on c."id" = v."categoryId"
  where v."status" = 'PUBLISHED'
    and v."deletedAt" is null
    and public.video_visibility_ok(v, v_viewer_id)
  limit v_limit;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', u."id", 'username', u."username", 'name', u."name",
    'image', u."image", 'isVerified', u."isVerified",
    'followerCount', u."followerCount", 'videoCount', u."videoCount",
    'creatorProfile', jsonb_build_object(
      'displayName', cp."displayName", 'categoryId', cp."categoryId")
  ) order by u."followerCount" desc), '[]'::jsonb)
  into v_creators
  from public."User" u
  join public."CreatorProfile" cp on cp."userId" = u."id"
  where u."accountStatus" not in ('DELETED', 'DELETION_PENDING')
  limit 8;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', u."id", 'username', u."username", 'name', u."name",
    'image', u."image", 'isVerified', u."isVerified",
    'followerCount', u."followerCount", 'videoCount', u."videoCount",
    'brandProfile', jsonb_build_object(
      'brandName', bp."brandName", 'logo', bp."logo", 'categoryId', bp."categoryId")
  ) order by u."followerCount" desc), '[]'::jsonb)
  into v_brands
  from public."User" u
  join public."BrandProfile" bp on bp."userId" = u."id"
  where u."accountStatus" not in ('DELETED', 'DELETION_PENDING')
  limit 8;

  return jsonb_build_object('videos', coalesce(v_videos, '[]'::jsonb),
    'topCreators', v_creators, 'topBrands', v_brands);
end;
$function$;

revoke all on function public.get_trending_data(integer) from public;
grant execute on function public.get_trending_data(integer) to anon, authenticated, service_role;
