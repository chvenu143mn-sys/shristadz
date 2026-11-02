-- 202608200004 — Privacy settings + video visibility + soft delete + media management
--
-- Part 1  Columns: User privacy fields, Video."deletedAt"
-- Part 2  video_visibility_ok() — shared visibility predicate (SECURITY DEFINER, STABLE)
-- Part 3  get_my_privacy / update_my_privacy
-- Part 4  get_user_public_privacy
-- Part 5  get_my_videos (own library, excludes soft-deleted)
-- Part 6  delete_my_video (owner soft delete)
-- Part 6b get_my_video_meta (owner meta for Bunny URL capture pre-delete)
-- Part 7  get_feed_videos   — visibility filter added
-- Part 8  get_video_detail  — visibility filter added
-- Part 9  search_all        — visibility filter added (videos + products)
-- Part 10 get_public_liked_videos — showLikedVideos gate + nextCursor fix
-- Part 11 get_user_profile  — exposes isPrivateAccount/videoVisibility, count excludes DELETED
-- Part 12 add_comment       — allowComments + visibility gate (inline, invoker-safe)
-- Part 13 toggle_like       — visibility gate (inline, invoker-safe)
-- Part 14 Grants
--
-- Idempotent: safe to run repeatedly.

-- =============================================================================
-- Part 1: Columns
-- =============================================================================

ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS "isPrivateAccount" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "videoVisibility" text NOT NULL DEFAULT 'everyone',
  ADD COLUMN IF NOT EXISTS "showActivityStatus" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "showLikedVideos" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "allowComments" boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'User_videoVisibility_values'
  ) THEN
    ALTER TABLE public."User"
      ADD CONSTRAINT "User_videoVisibility_values"
      CHECK ("videoVisibility" IN ('everyone','followers','only_me'));
  END IF;
END $$;

ALTER TABLE public."Video"
  ADD COLUMN IF NOT EXISTS "deletedAt" timestamp with time zone;

-- =============================================================================
-- Part 2: Visibility helper
--
-- Determines whether p_viewer_id may see video v.
-- SECURITY DEFINER: read-path callers include SECURITY INVOKER functions
-- (add_comment, toggle_like) where authenticated session has restricted RLS;
-- the definer lookup bypasses it. REVOKE EXECUTE keeps it off PostgREST.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.video_visibility_ok(
  p_video public."Video",
  p_viewer_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_video."status" = 'PUBLISHED'
    AND p_video."deletedAt" IS NULL
    AND (
          p_viewer_id IS NOT NULL AND p_viewer_id = p_video."creatorId"
      OR  NOT EXISTS (SELECT 1 FROM public."User" cu WHERE cu."id" = p_video."creatorId" AND cu."isPrivateAccount" = true)
          AND CASE coalesce((SELECT u2."videoVisibility" FROM public."User" u2 WHERE u2."id" = p_video."creatorId")::text, 'everyone')
                WHEN 'everyone'  THEN TRUE
                WHEN 'followers' THEN coalesce(p_viewer_id, '') <> '' AND EXISTS (
                  SELECT 1 FROM public."Follow" f
                  WHERE f."followerId" = p_viewer_id AND f."followingId" = p_video."creatorId"
                )
                ELSE FALSE
              END
    )
$function$;

-- =============================================================================
-- Part 3: Own privacy settings
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_my_privacy()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT jsonb_build_object(
    'isPrivateAccount', u."isPrivateAccount",
    'videoVisibility', u."videoVisibility",
    'showActivityStatus', u."showActivityStatus",
    'showLikedVideos', u."showLikedVideos",
    'allowComments', u."allowComments",
    'updatedAt', u."updatedAt"
  ) INTO v_out
  FROM public."User" u WHERE u."id" = v_uid;
  RETURN coalesce(v_out, '{}'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_my_privacy(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  UPDATE public."User" u SET
    "isPrivateAccount" = CASE WHEN jsonb_typeof(coalesce(p->'isPrivateAccount','null'::jsonb)) = 'boolean'
                              THEN (p->>'isPrivateAccount')::boolean ELSE u."isPrivateAccount" END,
    "videoVisibility"  = CASE WHEN p->>'videoVisibility' IN ('everyone','followers','only_me')
                              THEN p->>'videoVisibility' ELSE u."videoVisibility" END,
    "showActivityStatus" = CASE WHEN jsonb_typeof(coalesce(p->'showActivityStatus','null'::jsonb)) = 'boolean'
                              THEN (p->>'showActivityStatus')::boolean ELSE u."showActivityStatus" END,
    "showLikedVideos"  = CASE WHEN jsonb_typeof(coalesce(p->'showLikedVideos','null'::jsonb)) = 'boolean'
                              THEN (p->>'showLikedVideos')::boolean ELSE u."showLikedVideos" END,
    "allowComments"    = CASE WHEN jsonb_typeof(coalesce(p->'allowComments','null'::jsonb)) = 'boolean'
                              THEN (p->>'allowComments')::boolean ELSE u."allowComments" END,
    "updatedAt" = now() AT TIME ZONE 'utc'
  WHERE u."id" = v_uid
  RETURNING jsonb_build_object(
    'isPrivateAccount', u."isPrivateAccount",
    'videoVisibility', u."videoVisibility",
    'showActivityStatus', u."showActivityStatus",
    'showLikedVideos', u."showLikedVideos",
    'allowComments', u."allowComments",
    'updatedAt', u."updatedAt"
  ) INTO v_out;

  RETURN coalesce(v_out, '{}'::jsonb);
END;
$function$;

-- =============================================================================
-- Part 4: Public privacy prefs (what other viewers may learn)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_user_public_privacy(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_out jsonb;
BEGIN
  SELECT jsonb_build_object(
    'userId', u."id",
    'isPrivateAccount', u."isPrivateAccount",
    'videoVisibility', u."videoVisibility",
    'showLikedVideos', coalesce(u."showLikedVideos", false) OR (v_uid IS NOT NULL AND u."id" = v_uid),
    'isViewerFollowing', CASE WHEN v_uid IS NULL THEN false ELSE EXISTS (
      SELECT 1 FROM public."Follow" f
      WHERE f."followerId" = v_uid AND f."followingId" = u."id"
    ) END,
    'isSelf', u."id" = v_uid
  ) INTO v_out
  FROM public."User" u WHERE u."id" = p_user_id;
  RETURN v_out;
END;
$function$;

-- =============================================================================
-- Part 5: Own video library (excludes soft-deleted so DELETED rows don't list)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_my_videos(p_limit integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 30), 100), 1);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  RETURN (
    SELECT jsonb_build_object(
      'items', coalesce((
        SELECT jsonb_agg(item ORDER BY item->>'createdAt' DESC)
        FROM (
          SELECT jsonb_build_object(
            'id', v."id",
            'title', v."title",
            'description', v."description",
            'thumbnailUrl', v."thumbnailUrl",
            'videoUrl', v."videoUrl",
            'duration', v."duration",
            'status', v."status",
            'viewCount', coalesce(v."viewCount", 0),
            'likeCount', coalesce(v."likeCount", 0),
            'commentCount', coalesce(v."commentCount", 0),
            'saveCount', coalesce(v."saveCount", 0),
            'disclosure', v."disclosure",
            'createdAt', v."createdAt"
          ) AS item
          FROM public."Video" v
          WHERE v."creatorId" = v_uid
            AND v."status" <> 'DELETED'
          ORDER BY v."createdAt" DESC
          LIMIT v_limit
        ) rows
      ), '[]'::jsonb),
      'total', (
        SELECT count(*) FROM public."Video" v
        WHERE v."creatorId" = v_uid AND v."status" <> 'DELETED'
      )
    )
  );
END;
$function$;

-- =============================================================================
-- Part 6: Owner soft delete
-- =============================================================================

CREATE OR REPLACE FUNCTION public.delete_my_video(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_found boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  UPDATE public."Video"
     SET "status" = 'DELETED',
         "deletedAt" = now(),
         "updatedAt" = now()
   WHERE "id" = p_video_id
     AND "creatorId" = v_uid
     AND "status" <> 'DELETED'
  RETURNING TRUE INTO v_found;

  RETURN jsonb_build_object('deleted', coalesce(v_found, false));
END;
$function$;

-- =============================================================================
-- Part 7: get_feed_videos — visibility filter
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_feed_videos(
  p_limit integer DEFAULT 10,
  p_cursor_ts timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_cursor_id text DEFAULT NULL::text,
  p_creator_id text DEFAULT NULL::text,
  p_category_slug text DEFAULT NULL::text,
  p_creator_ids text[] DEFAULT NULL::text[],
  p_viewer_id text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit int := greatest(least(coalesce(p_limit, 10), 50), 1);
  v_actual_viewer_id text;
  v_videos jsonb;
begin
  begin
    v_actual_viewer_id := auth.uid()::text;
  exception when others then
    v_actual_viewer_id := null;
  end;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v."id",
    'title', v."title",
    'description', v."description",
    'videoUrl', v."videoUrl",
    'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration",
    'contentType', v."contentType",
    'disclosure', v."disclosure",
    'viewCount', v."viewCount",
    'likeCount', coalesce(v."likeCount", 0),
    'commentCount', coalesce(v."commentCount", 0),
    'saveCount', coalesce(v."saveCount", 0),
    'isLiked', exists (
      select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_actual_viewer_id
    ),
    'isSaved', exists (
      select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_actual_viewer_id
    ),
    'createdAt', v."createdAt",
    'category', case when c."id" is null then null
      else jsonb_build_object('slug', c."slug", 'name', c."name") end,
    'creator', jsonb_build_object(
      'id', u."id",
      'username', u."username",
      'name', u."name",
      'image', u."image",
      'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'displayName', cp."displayName",
      'isFollowing', exists (
        select 1 from public."Follow" f
        where f."followerId" = v_actual_viewer_id and f."followingId" = u."id"
      )
    ),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p."id",
        'title', p."title",
        'url', p."url",
        'price', p."price",
        'imageUrl', p."imageUrl",
        'isAffiliate', p."isAffiliate",
        'storeName', p."storeName",
        'goodFor', p."goodFor",
        'skipIf', p."skipIf",
        'urlCheckedAt', p."urlCheckedAt"
      ) order by p."id")
      from public."ProductLink" p where p."videoId" = v."id"
      limit 1
    ), '[]'::jsonb)
  ) order by v."createdAt" desc, v."id" desc), '[]'::jsonb)
  into v_videos
  from public."Video" v
  join public."User" u on u."id" = v."creatorId"
  left join public."CreatorProfile" cp on cp."userId" = u."id"
  left join public."Category" c on c."id" = v."categoryId"
  where v."status" = 'PUBLISHED'
    and v."deletedAt" is null
    and public.video_visibility_ok(v, v_actual_viewer_id)
    and (p_creator_id is null or u."id" = p_creator_id)
    and (p_category_slug is null or c."slug" = p_category_slug)
    and (p_creator_ids is null or u."id" = any(p_creator_ids))
    and (v_actual_viewer_id is null or not exists (
      select 1 from public."Block" b
      where (b."blockerId" = v_actual_viewer_id and b."blockedId" = u."id")
         or (b."blockerId" = u."id" and b."blockedId" = v_actual_viewer_id)
    ))
    and (
      p_cursor_ts is null
      or v."createdAt" < p_cursor_ts
      or (v."createdAt" = p_cursor_ts and p_cursor_id is not null and v."id" < p_cursor_id)
    )
  limit v_limit + 1;

  return jsonb_build_object(
    'videos', (select jsonb_agg(j) from jsonb_array_elements(v_videos) j limit v_limit),
    'nextCursor', case when jsonb_array_length(v_videos) > v_limit
      then (
        select concat(j->>'createdAt', '|', j->>'id')
        from jsonb_array_elements(v_videos) j
        order by (j->>'createdAt') desc, (j->>'id') desc
        limit 1 offset v_limit - 1
      )
      else null end,
    'viewerId', v_actual_viewer_id
  );
end;
$function$;

-- =============================================================================
-- Part 8: get_video_detail — only returns the video if the viewer can see it
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_video_detail(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_viewer_id text := auth.uid()::text;
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'id', v."id", 'title', v."title", 'description', v."description",
    'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration", 'contentType', v."contentType",
    'viewCount', v."viewCount", 'likeCount', v."likeCount",
    'commentCount', v."commentCount", 'shareCount', v."shareCount",
    'saveCount', v."saveCount", 'createdAt', v."createdAt",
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

-- =============================================================================
-- Part 9: search_all — videos and products respect visibility
-- =============================================================================

CREATE OR REPLACE FUNCTION public.search_all(
  p_query text DEFAULT ''::text,
  p_type text DEFAULT 'all'::text,
  p_category_id text DEFAULT NULL::text,
  p_limit integer DEFAULT 20,
  p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_q text := coalesce(p_query, '');
  v_viewer_id text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_results jsonb := '{}'::jsonb;
BEGIN
  IF p_type IN ('all','videos') THEN
    v_results := jsonb_set(v_results, '{videos}', (
      SELECT coalesce(jsonb_agg(
        jsonb_build_object(
          'id', v."id", 'title', v."title", 'description', v."description",
          'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl", 'duration', v."duration",
          'status', v."status", 'contentType', v."contentType", 'categoryId', v."categoryId",
          'viewCount', v."viewCount", 'likeCount', v."likeCount", 'commentCount', v."commentCount",
          'shareCount', v."shareCount", 'saveCount', v."saveCount", 'isFeatured', v."isFeatured",
          'rejectionReason', v."rejectionReason",
          'creator', jsonb_build_object(
            'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified",
            'creatorProfile', CASE WHEN cp."displayName" IS NOT NULL THEN jsonb_build_object('displayName', cp."displayName") ELSE NULL END
          ),
          'category', jsonb_build_object('id', c."id", 'name', c."name", 'slug', c."slug")
        )
        ORDER BY v."createdAt" DESC
      ), '[]'::jsonb)
      FROM public."Video" v
      JOIN public."User" u ON u."id" = v."creatorId"
      JOIN public."Category" c ON c."id" = v."categoryId"
      LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
      WHERE v."status" = 'PUBLISHED'
        AND v."deletedAt" IS NULL
        AND public.video_visibility_ok(v, v_viewer_id)
        AND (v_q = '' OR v."title" ILIKE '%' || v_q || '%' OR v."description" ILIKE '%' || v_q || '%')
        AND (p_category_id IS NULL OR v."categoryId" = p_category_id)
        AND (p_cursor IS NULL OR v."createdAt" < p_cursor)
      LIMIT v_limit
    ));
  END IF;

  IF p_type IN ('all','creators') THEN
    v_results := jsonb_set(v_results, '{creators}', (
      SELECT coalesce(jsonb_agg(
        jsonb_build_object(
          'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified", 'role', u."role",
          'creatorProfile', CASE WHEN cp."displayName" IS NOT NULL THEN jsonb_build_object('displayName', cp."displayName", 'tagline', cp."tagline", 'categoryId', cp."categoryId") ELSE NULL END
        )
        ORDER BY u."createdAt" DESC
      ), '[]'::jsonb)
      FROM public."User" u
      LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
      WHERE u."role" = 'CREATOR'
        AND (v_q = '' OR u."username" ILIKE '%' || v_q || '%' OR u."name" ILIKE '%' || v_q || '%' OR cp."displayName" ILIKE '%' || v_q || '%')
        AND (p_cursor IS NULL OR u."createdAt" < p_cursor)
      LIMIT v_limit
    ));
  END IF;

  IF p_type IN ('all','brands') THEN
    v_results := jsonb_set(v_results, '{brands}', (
      SELECT coalesce(jsonb_agg(
        jsonb_build_object(
          'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified", 'role', u."role",
          'brandProfile', CASE WHEN bp."brandName" IS NOT NULL THEN jsonb_build_object('brandName', bp."brandName", 'description', bp."description", 'logo', bp."logo") ELSE NULL END
        )
        ORDER BY u."createdAt" DESC
      ), '[]'::jsonb)
      FROM public."User" u
      LEFT JOIN public."BrandProfile" bp ON bp."userId" = u."id"
      WHERE u."role" = 'BRAND'
        AND (v_q = '' OR u."username" ILIKE '%' || v_q || '%' OR u."name" ILIKE '%' || v_q || '%' OR bp."brandName" ILIKE '%' || v_q || '%')
        AND (p_cursor IS NULL OR u."createdAt" < p_cursor)
      LIMIT v_limit
    ));
  END IF;

  IF p_type IN ('all','products') THEN
    v_results := jsonb_set(v_results, '{products}', (
      SELECT coalesce(jsonb_agg(
        jsonb_build_object(
          'id', p."id", 'videoId', p."videoId", 'title', p."title", 'url', p."url", 'price', p."price",
          'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate",
          'video', jsonb_build_object('id', v."id", 'title', v."title", 'thumbnailUrl', v."thumbnailUrl", 'creatorId', v."creatorId")
        )
        ORDER BY p."createdAt" DESC
      ), '[]'::jsonb)
      FROM public."ProductLink" p
      JOIN public."Video" v ON v."id" = p."videoId"
      WHERE v."status" = 'PUBLISHED'
        AND v."deletedAt" IS NULL
        AND public.video_visibility_ok(v, v_viewer_id)
        AND (v_q = '' OR p."title" ILIKE '%' || v_q || '%')
        AND (p_cursor IS NULL OR p."createdAt" < p_cursor)
      LIMIT v_limit
    ));
  END IF;

  IF p_type IN ('all','categories') THEN
    v_results := jsonb_set(v_results, '{categories}', (
      SELECT coalesce(jsonb_agg(
        jsonb_build_object(
          'id', c."id", 'name', c."name", 'slug', c."slug", 'icon', c."icon"
        )
        ORDER BY c."name" ASC
      ), '[]'::jsonb)
      FROM public."Category" c
      WHERE v_q = '' OR c."name" ILIKE '%' || v_q || '%'
      LIMIT v_limit
    ));
  END IF;

  RETURN v_results;
END;
$function$;

-- =============================================================================
-- Part 10: get_public_liked_videos — showLikedVideos gate + nextCursor fix
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_public_liked_videos(
  p_user_id text,
  p_limit integer DEFAULT 50,
  p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_viewer_id text := auth.uid()::text;
  v_show boolean;
  v_private boolean;
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_can_view boolean;
  v_result jsonb;
BEGIN
  SELECT u."showLikedVideos", u."isPrivateAccount"
    INTO v_show, v_private
    FROM public."User" u WHERE u."id" = p_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('items', '[]'::jsonb, 'nextCursor', null, 'canView', false);
  END IF;

  v_can_view := coalesce(v_show, false) OR p_user_id = v_viewer_id;

  IF NOT v_can_view THEN
    RETURN jsonb_build_object('items', '[]'::jsonb, 'nextCursor', null, 'canView', false);
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', v."id", 'title', v."title", 'description', v."description",
    'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration", 'contentType', v."contentType",
    'likeCount', v."likeCount", 'commentCount', v."commentCount",
    'shareCount', v."shareCount", 'saveCount', v."saveCount", 'viewCount', v."viewCount",
    'createdAt', v."createdAt",
    'category', CASE WHEN c."id" IS NULL THEN NULL
      ELSE jsonb_build_object('slug', c."slug", 'name', c."name") END,
    'creator', jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified", 'followerCount', u."followerCount",
      'creatorProfile', CASE WHEN cp."displayName" IS NOT NULL
        THEN jsonb_build_object('displayName', cp."displayName", 'tagline', cp."tagline", 'socialLinks', cp."socialLinks")
        ELSE NULL END),
    'products', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p."id", 'title', p."title", 'url', p."url",
        'price', p."price", 'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate"))
      FROM public."ProductLink" p WHERE p."videoId" = v."id"), '[]'::jsonb)
  ) ORDER BY l."createdAt" DESC), '[]'::jsonb)
  INTO v_result
  FROM public."Like" l
  JOIN public."Video" v ON v."id" = l."videoId"
  JOIN public."User" u ON u."id" = v."creatorId"
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  LEFT JOIN public."Category" c ON c."id" = v."categoryId"
  WHERE l."userId" = p_user_id
    AND public.video_visibility_ok(v, v_viewer_id)
    AND (p_cursor IS NULL OR l."createdAt" < p_cursor)
  LIMIT v_limit + 1;

  IF jsonb_array_length(v_result) > v_limit THEN
    v_result := jsonb_build_object(
      'items', (SELECT jsonb_agg(elem) FROM jsonb_array_elements(v_result) elem LIMIT v_limit),
      'nextCursor', v_result->(v_limit - 1)->>'createdAt',
      'canView', true
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL, 'canView', true);
  END IF;

  RETURN v_result;
END;
$function$;

-- =============================================================================
-- Part 11: get_user_profile — expose privacy prefs, video count excludes DELETED
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_user_profile(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_user record;
  v_is_following boolean := false;
  v_creator jsonb;
  v_brand jsonb;
BEGIN
  SELECT u."id" AS id, u."username" AS username, u."name" AS name, u."bio" AS bio,
         u."image" AS image, u."isVerified" AS "isVerified",
         u."isPrivateAccount" AS "isPrivateAccount",
         u."videoVisibility" AS "videoVisibility",
         u."showLikedVideos" AS "showLikedVideos",
         (SELECT count(*) FROM public."Video" v WHERE v."creatorId" = u."id" AND v."status" = 'PUBLISHED' AND v."deletedAt" IS NULL) AS video_count,
         (SELECT count(*) FROM public."Follow" f WHERE f."followingId" = u."id") AS follower_count,
         (SELECT count(*) FROM public."Follow" f WHERE f."followerId" = u."id") AS following_count,
         cp."displayName" AS cp_display, cp."tagline" AS cp_tagline,
         cp."categoryId" AS cp_category, cp."socialLinks" AS cp_social,
         bp."brandName" AS bp_name, bp."description" AS bp_desc,
         bp."logo" AS bp_logo, bp."website" AS bp_website, bp."categoryId" AS bp_category, bp."isBrandVerified" AS bp_verified
  INTO v_user
  FROM public."User" u
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  LEFT JOIN public."BrandProfile" bp ON bp."userId" = u."id"
  WHERE u."id" = p_user_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_uid IS NOT NULL AND v_uid <> p_user_id THEN
    SELECT EXISTS (SELECT 1 FROM public."Follow" WHERE "followerId" = v_uid AND "followingId" = p_user_id)
      INTO v_is_following;
  END IF;

  IF v_user.cp_display IS NOT NULL THEN
    v_creator := jsonb_build_object('displayName', v_user.cp_display, 'tagline', v_user.cp_tagline, 'categoryId', v_user.cp_category, 'socialLinks', v_user.cp_social);
  ELSE
    v_creator := NULL;
  END IF;

  IF v_user.bp_name IS NOT NULL THEN
    v_brand := jsonb_build_object('brandName', v_user.bp_name, 'description', v_user.bp_desc, 'logo', v_user.bp_logo, 'website', v_user.bp_website, 'categoryId', v_user.bp_category, 'isBrandVerified', v_user.bp_verified);
  ELSE
    v_brand := NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_user.id,
    'username', v_user.username,
    'name', v_user.name,
    'bio', v_user.bio,
    'image', v_user.image,
    'isVerified', v_user."isVerified",
    'videoCount', v_user.video_count,
    'followerCount', v_user.follower_count,
    'followingCount', v_user.following_count,
    'isFollowing', v_is_following,
    'isPrivateAccount', v_user."isPrivateAccount",
    'videoVisibility', v_user."videoVisibility",
    'showLikedVideos', coalesce(v_user."showLikedVideos", false) OR (v_uid IS NOT NULL AND p_user_id = v_uid),
    'creatorProfile', v_creator,
    'brandProfile', v_brand
  );
END;
$function$;

-- =============================================================================
-- Part 12: add_comment — allowComments gate + visibility gate
--
-- SECURITY INVOKER: authenticated session queries run under RLS, so the
-- visibility check uses video_visibility_ok() (SECURITY DEFINER helper) rather
-- than a direct Video SELECT.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.add_comment(p_video_id text, p_text text)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_comment_id text := gen_random_uuid()::text;
  v_video_row public."Video";
  v_author record;
  v_actor_name text;
  v_user record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF p_text IS NULL OR length(btrim(p_text)) = 0 THEN
    RAISE EXCEPTION 'Comment text required';
  END IF;

  SELECT * INTO v_video_row FROM public."Video" WHERE "id" = p_video_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Video not found';
  END IF;

  IF NOT public.video_visibility_ok(v_video_row, v_uid) THEN
    RAISE EXCEPTION 'Video not found';
  END IF;

  SELECT u.id, u."allowComments", u."isPrivateAccount"
    INTO v_author
    FROM public."User" u WHERE u.id = v_video_row."creatorId";

  IF FOUND THEN
    IF coalesce(v_author."allowComments", true) = false AND v_video_row."creatorId" <> v_uid THEN
      RAISE EXCEPTION 'Comments are turned off for this video';
    END IF;
    IF coalesce(v_author."isPrivateAccount", false) = true
       AND v_video_row."creatorId" <> v_uid
       AND NOT EXISTS (
         SELECT 1 FROM public."Follow" f
         WHERE f."followerId" = v_uid AND f."followingId" = v_video_row."creatorId"
       ) THEN
      RAISE EXCEPTION 'Comments are turned off for this video';
    END IF;
  END IF;

  INSERT INTO public."Comment" ("id","userId","videoId","text","createdAt")
  VALUES (v_comment_id, v_uid, p_video_id, btrim(p_text), now());

  UPDATE public."Video" SET "commentCount" = coalesce("commentCount",0) + 1 WHERE "id" = p_video_id;

  IF v_video_row."creatorId" IS NOT NULL AND v_video_row."creatorId" <> v_uid THEN
    SELECT coalesce(nullif(u."name", ''), u."username") INTO v_actor_name FROM public."User" u WHERE u."id" = v_uid;
    INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt")
    VALUES (gen_random_uuid()::text, v_video_row."creatorId", 'COMMENT', v_actor_name || ' commented on your video', btrim(p_text), false, now());
  END IF;

  SELECT u."id", u."username", u."name", u."image", u."isVerified"
    INTO v_user
    FROM public."User" u WHERE u."id" = v_uid;

  RETURN jsonb_build_object(
    'comment', jsonb_build_object(
      'id', v_comment_id,
      'text', btrim(p_text),
      'createdAt', now(),
      'user', jsonb_build_object(
        'id', v_user."id",
        'username', v_user."username",
        'name', v_user."name",
        'image', v_user."image",
        'isVerified', v_user."isVerified"
      )
    )
  );
END;
$function$;

-- =============================================================================
-- Part 13: toggle_like — visibility gate
-- =============================================================================

CREATE OR REPLACE FUNCTION public.toggle_like(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_video_row public."Video";
  v_deleted boolean;
  v_creator_id text;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_video_row FROM public."Video" WHERE "id" = p_video_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Video not found';
  END IF;
  IF NOT public.video_visibility_ok(v_video_row, v_uid) THEN
    RAISE EXCEPTION 'Video not found';
  END IF;

  DELETE FROM public."Like"
  WHERE "userId" = v_uid AND "videoId" = p_video_id
  RETURNING TRUE INTO v_deleted;

  IF v_deleted THEN
    UPDATE public."Video" SET "likeCount" = greatest(coalesce("likeCount",0) - 1, 0)
    WHERE "id" = p_video_id;
    RETURN jsonb_build_object('liked', false);
  END IF;

  INSERT INTO public."Like" ("id","userId","videoId","createdAt")
  VALUES (gen_random_uuid()::text, v_uid, p_video_id, now())
  ON CONFLICT ("userId","videoId") DO NOTHING;

  IF FOUND THEN
    UPDATE public."Video" SET "likeCount" = coalesce("likeCount",0) + 1
    WHERE "id" = p_video_id;

    SELECT "creatorId" INTO v_creator_id FROM public."Video" WHERE "id" = p_video_id;
    IF v_creator_id IS NOT NULL AND v_creator_id <> v_uid THEN
      SELECT coalesce(nullif(u."name", ''), u."username") INTO v_actor_name
      FROM public."User" u WHERE u."id" = v_uid;
      INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt")
      VALUES (gen_random_uuid()::text, v_creator_id, 'LIKE', v_actor_name || ' liked your video', v_actor_name, false, now());
    END IF;

    RETURN jsonb_build_object('liked', true);
  END IF;

  RETURN jsonb_build_object('liked', true);
END;
$function$;

-- =============================================================================
-- Part 6b: Owner video meta (Bunny URLs + status only, any status except DELETED)
-- Used by the delete endpoint to capture stream URLs before soft delete —
-- get_video_detail cannot serve it because it hides drafts and private videos.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_my_video_meta(p_video_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  SELECT jsonb_build_object(
    'id', v."id",
    'status', v."status",
    'videoUrl', v."videoUrl",
    'thumbnailUrl', v."thumbnailUrl"
  ) INTO v_result
  FROM public."Video" v
  WHERE v."id" = p_video_id
    AND v."creatorId" = v_uid;

  RETURN v_result;
END;
$function$;

-- =============================================================================
-- Part 14: Grants
-- =============================================================================

-- SECURITY DEFINER read-path callers invoke it with owner privileges; the
-- SECURITY INVOKER callers (add_comment/toggle_like) run as authenticated, so
-- EXECUTE is granted to authenticated. Direct probing reveals no more than
-- get_video_detail already does (null when not visible).
REVOKE ALL ON FUNCTION public.video_visibility_ok(public."Video", text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.video_visibility_ok(public."Video", text) FROM anon;

GRANT EXECUTE ON FUNCTION public.video_visibility_ok(public."Video", text) TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_my_privacy() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_my_privacy(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_public_privacy(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_videos(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_my_video(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_video_meta(text) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_privacy() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_my_privacy(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_videos(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_my_video(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_video_meta(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_privacy() FROM anon;
REVOKE ALL ON FUNCTION public.update_my_privacy(jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.get_my_videos(integer) FROM anon;
REVOKE ALL ON FUNCTION public.delete_my_video(text) FROM anon;
REVOKE ALL ON FUNCTION public.get_my_video_meta(text) FROM anon;
