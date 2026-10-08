-- SP2 CTRL-BUG-013 follow-up: two cursor-contract defects in the profile-list
-- RPCs, found by live fixture verification of 202610080004 (ffix probe).
--
-- 1. get_followers / get_following / get_saved_videos built the nextCursor with
--    "v_result#>>'{' || k || ',field}'". PostgreSQL binds 'any other operator'
--    (#>>) tighter than ||, so this parses as (v_result#>>'{') || k || ',field}'
--    and raises 22023 "malformed array literal: {" the moment the has-more
--    branch fires (>limit rows). Latent in the pre-202610080004 code too (same
--    unparenthesized form in 20260831060000:207, 20260905101500:79,
--    202609200005:75) — masked only because the LIMIT no-op of CTRL-BUG-013
--    meant the branch never fired. Fixed by parenthesizing the array expression.
-- 2. get_public_liked_videos used item->>'createdAt' as nextCursor while the
--    keyset compares l."createdAt" (the LIKE time) — item createdAt is the
--    VIDEO's creation time, a different timeline: the cursor was almost always
--    older than every like timestamp, so a second page returned nothing (or a
--    wrong partial page). Items now expose 'likedAt' = l."createdAt" (additive
--    field; mappers ignore unknown keys) and the cursor reads likedAt — the
--    same convention get_saved_videos already uses via savedAt.

create or replace function public.get_followers(
  p_user_id text,
  p_limit integer default 50,
  p_cursor timestamp with time zone default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_result jsonb;
begin
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'createdAt', f."createdAt"
    ) as j,
    f."createdAt" as k0
    from public."Follow" f
    join public."User" u on u."id" = f."followerId"
    where f."followingId" = p_user_id
      and (p_cursor is null or f."createdAt" < p_cursor)
    order by f."createdAt" desc
    limit v_limit + 1
  ) sl;

  if jsonb_array_length(v_result) > v_limit then
    v_result := jsonb_build_object(
      'items', (select jsonb_agg(j) from (select j from jsonb_array_elements(v_result) j limit v_limit) sx),
      'nextCursor', v_result#>>('{' || ((v_limit - 1)::text) || ',createdAt}')
    );
  else
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  end if;

  return v_result;
end;
$$;

create or replace function public.get_following(
  p_user_id text,
  p_limit integer default 50,
  p_cursor timestamp with time zone default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_result jsonb;
begin
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'createdAt', f."createdAt"
    ) as j,
    f."createdAt" as k0
    from public."Follow" f
    join public."User" u on u."id" = f."followingId"
    where f."followerId" = p_user_id
      and (p_cursor is null or f."createdAt" < p_cursor)
    order by f."createdAt" desc
    limit v_limit + 1
  ) sl;

  if jsonb_array_length(v_result) > v_limit then
    v_result := jsonb_build_object(
      'items', (select jsonb_agg(j) from (select j from jsonb_array_elements(v_result) j limit v_limit) sx),
      'nextCursor', v_result#>>('{' || ((v_limit - 1)::text) || ',createdAt}')
    );
  else
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  end if;

  return v_result;
end;
$$;

create or replace function public.get_public_liked_videos(
  p_user_id text,
  p_limit integer default 50,
  p_cursor timestamp with time zone default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_viewer_id text := auth.uid()::text;
  v_show boolean;
  v_private boolean;
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_can_view boolean;
  v_result jsonb;
begin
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

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', v."id", 'title', v."title", 'description', v."description",
      'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl",
      'duration', v."duration", 'contentType', v."contentType",
      'likeCount', v."likeCount", 'commentCount', v."commentCount",
      'shareCount', v."shareCount", 'saveCount', v."saveCount",
      'viewCount', v."viewCount",
      'createdAt', v."createdAt",
      'likedAt', l."createdAt",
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
    ) as j,
    l."createdAt" as k0
    from public."Like" l
    join public."Video" v ON v."id" = l."videoId"
    join public."User" u ON u."id" = v."creatorId"
    LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
    LEFT JOIN public."Category" c ON c."id" = v."categoryId"
    WHERE l."userId" = p_user_id
      AND public.video_visibility_ok(v, v_viewer_id)
      AND (p_cursor IS NULL OR l."createdAt" < p_cursor)
    ORDER BY l."createdAt" DESC
    LIMIT v_limit + 1
  ) sl;

  IF jsonb_array_length(v_result) > v_limit THEN
    v_result := jsonb_build_object(
      'items', (SELECT jsonb_agg(j) FROM (SELECT j FROM jsonb_array_elements(v_result) j LIMIT v_limit) sx),
      'nextCursor', v_result->(v_limit - 1)->>'likedAt',
      'canView', true
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL, 'canView', true);
  END IF;

  RETURN v_result;
END;
$$;

create or replace function public.get_saved_videos(
  p_user_id text,
  p_limit integer default 50,
  p_cursor timestamp with time zone default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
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

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc, sl.k1 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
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
    ) as j,
    s."createdAt" as k0,
    s."videoId" as k1
    from public."Save" s
    JOIN public."Video" v ON v."id" = s."videoId" AND v."status" = 'PUBLISHED'
    LEFT JOIN public."Category" c ON c."id" = v."categoryId"
    LEFT JOIN public."User" u ON u."id" = v."creatorId"
    LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
    WHERE s."userId" = p_user_id
      AND v."deletedAt" IS NULL
      AND public.video_visibility_ok(v, v_viewer_id)
      AND (p_cursor IS NULL OR s."createdAt" < p_cursor)
    ORDER BY s."createdAt" DESC, s."videoId" DESC
    LIMIT v_limit + 1
  ) sl;

  IF jsonb_array_length(v_result) > v_limit THEN
    v_result := jsonb_build_object(
      'items', (SELECT jsonb_agg(elem ORDER BY ord)
                FROM jsonb_array_elements(v_result) WITH ORDINALITY AS t(elem, ord)
               WHERE ord <= v_limit),
      'nextCursor', v_result#>>('{' || ((v_limit - 1)::text) || ',savedAt}')
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  END IF;

  RETURN v_result;
END;
$$;


