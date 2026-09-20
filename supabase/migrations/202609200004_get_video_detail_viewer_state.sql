-- 202609200004 — extend get_video_detail with viewer isLiked/isSaved
-- Removes the need for src/app/(main)/video/[id]/page.tsx to issue direct
-- .from("Like")/.from("Save") queries (which bypassed the RPC layer).
-- The RPC already knows auth.uid() — adds two EXISTS() subqueries, identical
-- to the pattern in get_feed_videos. Output shape is additive.

create or replace function public.get_video_detail(p_video_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_viewer_id text := auth.uid()::text;
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'id', v."id", 'title', v."title", 'description', v."description",
    'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl",
    'captionUrl', v."captionUrl",
    'duration', v."duration", 'contentType', v."contentType",
    'viewCount', v."viewCount", 'likeCount', v."likeCount",
    'commentCount', v."commentCount", 'shareCount', v."shareCount",
    'saveCount', v."saveCount", 'createdAt', v."createdAt",
    'disclosure', v."disclosure",
    'isLiked', exists (
      select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_viewer_id
    ),
    'isSaved', exists (
      select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_viewer_id
    ),
    'category', CASE WHEN c."id" IS NULL THEN NULL
      ELSE jsonb_build_object('id', c."id", 'name', c."name", 'slug', c."slug") END,
    'creator', jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount", 'followingCount', u."followingCount",
      'creatorProfile', CASE WHEN cp."userId" IS NULL THEN NULL
        ELSE jsonb_build_object('displayName', cp."displayName", 'tagline', cp."tagline",
          'categoryId', cp."categoryId", 'socialLinks', cp."socialLinks") END),
    'products', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p."id", 'title', p."title", 'url', p."url",
        'price', p."price", 'mrp', p."mrp", 'discountPercent', p."discountPercent",
        'couponCode', p."couponCode",
        'clickCount', coalesce(p."clickCount", 0),
        'imageUrl', p."imageUrl", 'realImageUrl', p."realImageUrl", 'isAffiliate', p."isAffiliate"))
      FROM public."ProductLink" p WHERE p."videoId" = v."id"), '[]'::jsonb)
  ) INTO v_result
  FROM public."Video" v
  LEFT JOIN public."Category" c ON c."id" = v."categoryId"
  LEFT JOIN public."User" u ON u."id" = v."creatorId"
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  WHERE v."id" = p_video_id
    AND public.video_visibility_ok(v, v_viewer_id);

  RETURN v_result;
END;
$function$;

grant execute on function public.get_video_detail(text) to authenticated, service_role, anon;
