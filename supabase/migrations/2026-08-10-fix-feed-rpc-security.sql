-- Fix get_feed_videos security vulnerability
-- Remove p_viewer_id trust - derive auth.uid() inside function
-- Also fix cursor pagination: tuple comparison + ts|id cursor format

CREATE OR REPLACE FUNCTION public.get_feed_videos(
  p_limit integer DEFAULT 10,
  p_cursor_ts timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_cursor_id text DEFAULT NULL::text,
  p_creator_id text DEFAULT NULL::text,
  p_category_slug text DEFAULT NULL::text,
  p_creator_ids text[] DEFAULT NULL::text[],
  p_viewer_id text DEFAULT NULL::text -- KEEP PARAM but DON'T TRUST IT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_limit int := greatest(least(coalesce(p_limit, 10), 50), 1);
  v_actual_viewer_id text;
  v_videos jsonb;
BEGIN
  -- CRITICAL FIX: NEVER TRUST P_VIEWER_ID FROM CLIENT
  -- Derive viewer identity from authenticated session
  BEGIN
    v_actual_viewer_id := auth.uid()::text;
  EXCEPTION WHEN OTHERS THEN
    v_actual_viewer_id := NULL; -- Anonymous user
  END;

  -- Build base query with isLiked/isSaved derived from ACTUAL auth user
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', v."id",
    'title', v."title",
    'description', v."description",
    'videoUrl', v."videoUrl",
    'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration",
    'contentType', v."contentType",
    'viewCount', v."viewCount",
    'likeCount', COALESCE(v."likeCount", 0),
    'commentCount', COALESCE(v."commentCount", 0),
    'saveCount', COALESCE(v."saveCount", 0),
    'isLiked', EXISTS (
      SELECT 1 FROM public."Like" l WHERE l."videoId" = v."id" AND l."userId" = v_actual_viewer_id
    ),
    'isSaved', EXISTS (
      SELECT 1 FROM public."Save" s WHERE s."videoId" = v."id" AND s."userId" = v_actual_viewer_id
    ),
    'createdAt', v."createdAt",
    'category', CASE WHEN c."id" IS NULL THEN NULL
      ELSE jsonb_build_object('slug', c."slug", 'name', c."name") END,
    'creator', jsonb_build_object(
      'id', u."id",
      'username', u."username",
      'name', u."name",
      'image', u."image",
      'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'displayName', cp."displayName"
    ),
    'products', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p."id",
        'title', p."title",
        'url', p."url",
        'price', p."price",
        'imageUrl', p."imageUrl"
      ) ORDER BY p."id")
      FROM public."ProductLink" p WHERE p."videoId" = v."id"
      LIMIT 1
    ), '[]'::jsonb)
  ) ORDER BY v."createdAt" DESC, v."id" DESC), '[]'::jsonb)
  INTO v_videos
  FROM public."Video" v
  JOIN public."User" u ON u."id" = v."creatorId"
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  LEFT JOIN public."Category" c ON c."id" = v."categoryId"
  WHERE v."status" = 'PUBLISHED'
    AND (p_creator_id IS NULL OR u."id" = p_creator_id)
    AND (p_category_slug IS NULL OR c."slug" = p_category_slug)
    AND (p_creator_ids IS NULL OR u."id" = ANY(p_creator_ids))
    AND (
      p_cursor_ts IS NULL
      OR v."createdAt" < p_cursor_ts
      OR (v."createdAt" = p_cursor_ts AND p_cursor_id IS NOT NULL AND v."id" < p_cursor_id)
    )
  LIMIT v_limit + 1;

  -- Return videos and nextCursor (ts|id format consumed by loadFeed)
  RETURN jsonb_build_object(
    'videos', (SELECT jsonb_agg(j) FROM jsonb_array_elements(v_videos) j LIMIT v_limit),
    'nextCursor', CASE WHEN jsonb_array_length(v_videos) > v_limit
      THEN (
        SELECT concat(j->>'createdAt', '|', j->>'id')
        FROM jsonb_array_elements(v_videos) j
        ORDER BY (j->>'createdAt') DESC, (j->>'id') DESC
        LIMIT 1 OFFSET v_limit - 1
      )
      ELSE NULL END,
    'viewerId', v_actual_viewer_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_feed_videos FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_feed_videos TO anon, authenticated, service_role;
