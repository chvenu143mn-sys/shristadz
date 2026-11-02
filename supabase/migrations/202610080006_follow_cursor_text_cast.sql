-- SP2 CTRL-BUG-013 follow-up-2: the parenthesized nextCursor expression from
-- 202610080005, "'{' || k || ',field}'", evaluates to TEXT, but jsonb #>> is
-- defined as (jsonb, text[]) — only a bare literal like #>>'{' gets coerced to
-- text[] implicitly, a computed string does not, raising
-- "operator does not exist: jsonb #>> text" the moment the has-more branch
-- fires. Cast the concatenated path to text[] explicitly.
--
-- Applies to get_followers / get_following / get_saved_videos (the three that
-- build a path expression; get_public_liked_videos in 202610080005 uses the
-- -> int form and is unaffected).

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
      'nextCursor', v_result#>>(('{' || ((v_limit - 1)::text) || ',createdAt}')::text[])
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
      'nextCursor', v_result#>>(('{' || ((v_limit - 1)::text) || ',createdAt}')::text[])
    );
  else
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  end if;

  return v_result;
end;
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
      'nextCursor', v_result#>>(('{' || ((v_limit - 1)::text) || ',savedAt}')::text[])
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  END IF;

  RETURN v_result;
END;
$$;
