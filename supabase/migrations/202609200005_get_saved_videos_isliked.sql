-- 202609200005 — add isLiked to get_saved_videos
-- Removes the N+1 .from("Like") query in src/app/api/saved/route.ts.
-- The saved page already knows the viewer is the owner (get_saved_videos
-- enforces auth.uid() = p_user_id), so isLiked can be computed with a single
-- EXISTS() subquery — identical to the pattern in get_feed_videos and
-- get_video_detail. Output shape is additive (items gain `isLiked`).

create or replace function public.get_saved_videos(
  p_user_id text,
  p_limit integer default 50,
  p_cursor timestamp with time zone default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_viewer_id text;
  v_result jsonb;
BEGIN
  IF auth.uid()::text IS DISTINCT FROM p_user_id THEN
    RETURN jsonb_build_object('items', '[]'::jsonb, 'nextCursor', NULL);
  END IF;

  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', v."id", 'title', v."title", 'description', v."description",
    'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration", 'contentType', v."contentType",
    'viewCount', v."viewCount", 'likeCount', v."likeCount",
    'commentCount', v."commentCount", 'shareCount', v."shareCount",
    'saveCount', v."saveCount", 'createdAt', v."createdAt",
    'savedAt', s."createdAt",
    'isLiked', exists (
      select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_viewer_id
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
        'price', p."price", 'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate"))
      FROM public."ProductLink" p WHERE p."videoId" = v."id"), '[]'::jsonb)
  ) ORDER BY s."createdAt" DESC, s."videoId" DESC), '[]'::jsonb) INTO v_result
  FROM public."Save" s
  JOIN public."Video" v ON v."id" = s."videoId" AND v."status" = 'PUBLISHED'
  LEFT JOIN public."Category" c ON c."id" = v."categoryId"
  LEFT JOIN public."User" u ON u."id" = v."creatorId"
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  WHERE s."userId" = p_user_id
    AND v."deletedAt" IS NULL
    AND public.video_visibility_ok(v, v_viewer_id)
    AND (p_cursor IS NULL OR s."createdAt" < p_cursor)
  LIMIT v_limit + 1;

  IF jsonb_array_length(v_result) > v_limit THEN
    v_result := jsonb_build_object(
      'items', (SELECT jsonb_agg(elem ORDER BY ord)
                  FROM jsonb_array_elements(v_result) WITH ORDINALITY AS t(elem, ord)
                 WHERE ord <= v_limit),
      'nextCursor', v_result#>>'{' || (v_limit::text) || ',savedAt}'
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  END IF;

  RETURN v_result;
END;
$function$;

revoke all on function public.get_saved_videos(text, integer, timestamp with time zone) from public;
grant execute on function public.get_saved_videos(text, integer, timestamp with time zone) to anon, authenticated, service_role;
