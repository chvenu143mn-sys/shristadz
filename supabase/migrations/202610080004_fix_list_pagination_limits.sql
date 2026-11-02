-- SP2 CTRL-BUG-013: LIMIT on an aggregate query is a silent no-op in PostgreSQL —
-- LIMIT constrains OUTPUT rows (always 1 after jsonb_agg with no GROUP BY), never
-- the rows fed into the aggregate. Every list RPC built on the pattern
--
--   select coalesce(jsonb_agg(...) order by K), '[]'::jsonb) into v_x
--   from ... where ... limit N;
--
-- therefore shipped its ENTIRE table on every call (all published videos, all
-- comments of a video, all followers, all brands/creators/products, all trending
-- rows, top-N admin stats, …) with a nextCursor computed at offset N anyway. The
-- paired element slice repeated the same mistake:
--
--   (select jsonb_agg(j) from jsonb_array_elements(v_x) j limit N)
--
-- LIMIT after the aggregate is equally a no-op, so the "slice" never sliced.
-- Fixed by moving every LIMIT inside a subquery (the idiom get_my_videos /
-- get_product_catalog_detail already use) and re-aggregating over the bounded
-- set. Response shapes and cursor conventions are unchanged:
--   - feed / comments / hashtags: cursor = createdAt|id of the LAST SHIPPED row
--     (offset N-1) with a strict < keyset — unchanged.
--   - liked: cursor = createdAt of the LAST SHIPPED row (index N-1) — unchanged.
-- Also fixes two cursor-contract bugs surfaced by the same audit:
--   - get_followers / get_following returned nextCursor = the item id while the
--     keyset compares f."createdAt" < p_cursor (timestamptz) — sending that
--     cursor would raise 22007 invalid input syntax. Items now expose createdAt
--     and the cursor is the createdAt of the last shipped row (offset N-1).
--   - get_saved_videos indexed element N (the FIRST NOT-shipped row) while the
--     keyset is strict < — silently skipping row N+1 on every page transition.
--     Now indexes N-1 (last shipped row).

create or replace function public.get_feed_videos(
  p_limit integer default 10,
  p_cursor_ts timestamp with time zone default null,
  p_cursor_id text default null,
  p_creator_id text default null,
  p_category_slug text default null,
  p_creator_ids text[] default null,
  p_viewer_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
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

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc, sl.k1 desc), '[]'::jsonb)
  into v_videos
  from (
    select jsonb_build_object(
      'id', v."id",
      'title', v."title",
      'description', v."description",
      'videoUrl', v."videoUrl",
      'thumbnailUrl', v."thumbnailUrl",
      'captionUrl', v."captionUrl",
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
          'mrp', p."mrp",
          'discountPercent', p."discountPercent",
          'couponCode', p."couponCode",
          'clickCount', coalesce(p."clickCount", 0),
          'imageUrl', p."imageUrl",
          'realImageUrl', p."realImageUrl",
          'isAffiliate', p."isAffiliate",
          'storeName', p."storeName",
          'goodFor', p."goodFor",
          'skipIf', p."skipIf",
          'variant', p."variant",
          'quantity', p."quantity",
          'urlCheckedAt', p."urlCheckedAt"
        ) order by p."createdAt")
        from public."ProductLink" p where p."videoId" = v."id"
      ), '[]'::jsonb)
    ) as j,
    v."createdAt" as k0,
    v."id" as k1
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
    order by v."createdAt" desc, v."id" desc
    limit v_limit + 1
  ) sl;

  return jsonb_build_object(
    'videos', (select jsonb_agg(j) from (select j from jsonb_array_elements(v_videos) j limit v_limit) sx),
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
$$;

create or replace function public.get_public_video_comments(
  p_video_id text,
  p_cursor_ts timestamp with time zone default null,
  p_cursor_id text default null,
  p_limit integer default 20
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_viewer_id text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_comments jsonb;
begin
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc, sl.k1 desc), '[]'::jsonb)
  into v_comments
  from (
    select jsonb_build_object(
      'id', c."id",
      'videoId', c."videoId",
      'text', c."text",
      'createdAt', c."createdAt",
      'likeCount', 0,
      'isLiked', false,
      'isCreator', v."creatorId" = c."userId",
      'replyCount', 0,
      'user', jsonb_build_object(
        'id', u."id",
        'name', u."name",
        'username', u."username",
        'image', u."image",
        'isVerified', u."isVerified"
      )
    ) as j,
    c."createdAt" as k0,
    c."id" as k1
    from public."Comment" c
    join public."User" u on u."id" = c."userId"
    join public."Video" v on v."id" = c."videoId"
    where c."videoId" = p_video_id
      and c."deletedAt" is null
      and (v_viewer_id is null or not exists (
        select 1 from public."Block" b
        where (b."blockerId" = v_viewer_id and b."blockedId" = c."userId")
           or (b."blockerId" = c."userId" and b."blockedId" = v_viewer_id)
      ))
      and (
        p_cursor_ts is null
        or c."createdAt" < p_cursor_ts
        or (c."createdAt" = p_cursor_ts and p_cursor_id is not null and c."id" < p_cursor_id)
      )
    order by c."createdAt" desc, c."id" desc
    limit v_limit + 1
  ) sl;

  return jsonb_build_object(
    'comments', (select jsonb_agg(j) from (select j from jsonb_array_elements(v_comments) j limit v_limit) sx),
    'nextCursor', case when jsonb_array_length(v_comments) > v_limit
      then (
        select concat(j->>'createdAt', '|', j->>'id')
        from jsonb_array_elements(v_comments) j
        order by (j->>'createdAt') desc, (j->>'id') desc
        limit 1 offset v_limit - 1
      )
      else null end
  );
end;
$$;

create or replace function public.videos_by_hashtag(
  p_tag text,
  p_limit integer default 20,
  p_cursor timestamp with time zone default null,
  p_sort text default 'recent'::text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_tag text := lower(trim(both '#' from coalesce(p_tag, '')));
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_sort text := coalesce(nullif(btrim(p_sort), ''), 'recent');
  v_viewer_id text;
  v_hashtag_id uuid;
  v_result jsonb;
begin
  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  if v_tag = '' then
    return jsonb_build_object('videos', '[]'::jsonb, 'nextCursor', null, 'viewerId', v_viewer_id);
  end if;

  select h.id into v_hashtag_id
  from public."Hashtag" h
  where lower(h.tag) = v_tag
  limit 1;

  if v_hashtag_id is null then
    return jsonb_build_object('videos', '[]'::jsonb, 'nextCursor', null, 'viewerId', v_viewer_id);
  end if;

  -- 'top' = engagement-weighted (likeCount + viewCount / 100, then newest)
  -- 'recent' = chronological descending
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc, sl.k1 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', v.id,
      'title', v.title,
      'description', v.description,
      'videoUrl', v."videoUrl",
      'thumbnailUrl', v."thumbnailUrl",
      'duration', v.duration,
      'status', v.status,
      'contentType', v."contentType",
      'categoryId', v."categoryId",
      'skinTypes', coalesce(v."skinTypes", '{}'),
      'concerns', coalesce(v.concerns, '{}'),
      'priceBand', v."priceBand",
      'viewCount', v."viewCount",
      'likeCount', coalesce(v."likeCount", 0),
      'commentCount', coalesce(v."commentCount", 0),
      'saveCount', coalesce(v."saveCount", 0),
      'isLiked', exists (
        select 1 from public."Like" l where l."videoId" = v.id and l."userId" = v_viewer_id
      ),
      'isSaved', exists (
        select 1 from public."Save" s where s."videoId" = v.id and s."userId" = v_viewer_id
      ),
      'createdAt', v."createdAt",
      'creator', jsonb_build_object(
        'id', u.id, 'username', u.username, 'name', u.name, 'image', u.image, 'isVerified', u."isVerified",
        'displayName', cp."displayName"
      ),
      'category', case when c.id is null then null
        else jsonb_build_object('slug', c.slug, 'name', c.name) end
    ) as j,
    case
      when v_sort = 'top' then (coalesce(v."likeCount", 0) + coalesce(v."viewCount", 0) / 100)
      else 0
    end as k0,
    v."createdAt" as k1
    from public."Video" v
    join public."VideoHashtag" vh on vh."videoId" = v.id and vh."hashtagId" = v_hashtag_id
    join public."User" u on u.id = v."creatorId"
    left join public."CreatorProfile" cp on cp."userId" = u.id
    left join public."Category" c on c.id = v."categoryId"
    where v.status = 'PUBLISHED'
      and v."deletedAt" is null
      and (v_viewer_id is null or not exists (
        select 1 from public."Block" b
        where (b."blockerId" = v_viewer_id and b."blockedId" = u.id)
           or (b."blockerId" = u.id and b."blockedId" = v_viewer_id)
      ))
      and (p_cursor is null or v."createdAt" < p_cursor)
    order by
      case
        when v_sort = 'top' then (coalesce(v."likeCount", 0) + coalesce(v."viewCount", 0) / 100)
        else 0
      end desc,
      v."createdAt" desc
    limit v_limit + 1
  ) sl;

  if v_result is null then
    v_result := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'videos', coalesce((select jsonb_agg(j) from (select j from jsonb_array_elements(v_result) j limit v_limit) sx), '[]'::jsonb),
    'nextCursor', case when jsonb_array_length(v_result) > v_limit
      then (
        select concat(j->>'createdAt', '|', j->>'id')
        from jsonb_array_elements(v_result) j
        order by (j->>'createdAt') desc, (j->>'id') desc
        limit 1 offset v_limit - 1
      )
      else null end,
    'viewerId', v_viewer_id
  );
end;
$$;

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
      'nextCursor', v_result#>>'{' || ((v_limit - 1)::text) || ',createdAt}'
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
      'nextCursor', v_result#>>'{' || ((v_limit - 1)::text) || ',createdAt}'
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
      'nextCursor', v_result->(v_limit - 1)->>'createdAt',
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
      'nextCursor', v_result#>>'{' || ((v_limit - 1)::text) || ',savedAt}'
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  END IF;

  RETURN v_result;
END;
$$;

create or replace function public.get_brands_data(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_result jsonb;
BEGIN
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount", 'videoCount', u."videoCount",
      'brandProfile', jsonb_build_object(
        'brandName', bp."brandName", 'description', bp."description",
        'logo', bp."logo", 'website', bp."website", 'categoryId', bp."categoryId")
    ) as j,
    u."followerCount" as k0
    from public."User" u
    JOIN public."BrandProfile" bp ON bp."userId" = u."id"
    ORDER BY u."followerCount" DESC
    LIMIT v_limit
  ) sl;

  RETURN v_result;
END;
$$;

create or replace function public.get_creators_data(p_q text default null, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_q text := CASE WHEN p_q IS NULL THEN NULL ELSE lower(regexp_replace(p_q, '[%_]', '', 'g')) END;
  v_result jsonb;
BEGIN
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount", 'videoCount', u."videoCount",
      'creatorProfile', jsonb_build_object(
        'displayName', cp."displayName", 'tagline', cp."tagline", 'categoryId', cp."categoryId")
    ) as j,
    u."followerCount" as k0
    from public."User" u
    JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
    WHERE (v_q IS NULL OR lower(u."username") ILIKE '%' || v_q || '%' OR lower(u."name") ILIKE '%' || v_q || '%')
    ORDER BY u."followerCount" DESC
    LIMIT v_limit
  ) sl;

  RETURN v_result;
END;
$$;

create or replace function public.get_products_data(p_q text default null, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_q text := CASE WHEN p_q IS NULL THEN NULL ELSE regexp_replace(p_q, '[%_]', '', 'g') END;
  v_viewer_id text;
  v_result jsonb;
BEGIN
  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', p."id", 'title', p."title", 'url', p."url",
      'price', p."price", 'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate",
      'video', jsonb_build_object(
        'id', v."id", 'title', v."title", 'thumbnailUrl', v."thumbnailUrl",
        'creator', jsonb_build_object(
          'id', u."id", 'username', u."username", 'name', u."name",
          'image', u."image",
          'creatorProfile', CASE WHEN cp."userId" IS NULL THEN NULL
            ELSE jsonb_build_object('displayName', cp."displayName") END))
    ) as j,
    p."createdAt" as k0
    from public."ProductLink" p
    JOIN public."Video" v ON v."id" = p."videoId" AND v."status" = 'PUBLISHED'
    JOIN public."User" u ON u."id" = v."creatorId"
    LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
    WHERE public.video_visibility_ok(v, v_viewer_id)
      AND (v_q IS NULL OR p."title" ILIKE '%' || v_q || '%')
    ORDER BY p."createdAt" DESC
    LIMIT v_limit
  ) sl;

  RETURN v_result;
END;
$$;

create or replace function public.get_suggestions_data(p_exclude_ids text[] default null, p_limit integer default 12)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 12), 50), 1);
  v_result jsonb;
BEGIN
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount", 'videoCount', u."videoCount",
      'creatorProfile', jsonb_build_object(
        'displayName', cp."displayName", 'tagline', cp."tagline", 'categoryId', cp."categoryId")
    ) as j,
    u."followerCount" as k0
    from public."User" u
    JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
    WHERE (p_exclude_ids IS NULL OR NOT (u."id" = ANY(p_exclude_ids)))
    ORDER BY u."followerCount" DESC
    LIMIT v_limit
  ) sl;

  RETURN v_result;
END;
$$;

create or replace function public.get_trending_data(p_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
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

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc, sl.k1 desc), '[]'::jsonb)
  into v_videos
  from (
    select jsonb_build_object(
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
    ) as j,
    v."likeCount" as k0,
    v."createdAt" as k1
    from public."Video" v
    join public."User" u on u."id" = v."creatorId"
    left join public."CreatorProfile" cp on cp."userId" = u."id"
    left join public."Category" c on c."id" = v."categoryId"
    where v."status" = 'PUBLISHED'
      and v."deletedAt" is null
      and public.video_visibility_ok(v, v_viewer_id)
    order by v."likeCount" desc, v."createdAt" desc
    limit v_limit
  ) sl;

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_creators
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount", 'videoCount', u."videoCount",
      'creatorProfile', jsonb_build_object(
        'displayName', cp."displayName", 'categoryId', cp."categoryId")
    ) as j,
    u."followerCount" as k0
    from public."User" u
    join public."CreatorProfile" cp on cp."userId" = u."id"
    where u."accountStatus" not in ('DELETED', 'DELETION_PENDING')
    order by u."followerCount" desc
    limit 8
  ) sl;

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_brands
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount", 'videoCount', u."videoCount",
      'brandProfile', jsonb_build_object(
        'brandName', bp."brandName", 'logo', bp."logo", 'categoryId', bp."categoryId")
    ) as j,
    u."followerCount" as k0
    from public."User" u
    join public."BrandProfile" bp on bp."userId" = u."id"
    where u."accountStatus" not in ('DELETED', 'DELETION_PENDING')
    order by u."followerCount" desc
    limit 8
  ) sl;

  return jsonb_build_object('videos', coalesce(v_videos, '[]'::jsonb),
    'topCreators', v_creators, 'topBrands', v_brands);
end;
$$;

create or replace function public.get_hashtag_detail(p_tag text default ''::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $$
declare
  v_tag text := lower(trim(both '#' from coalesce(p_tag, '')));
  v_viewer_id text;
  v_video_count int := 0;
  v_view_count int := 0;
  v_top_creator jsonb := null;
  v_related jsonb := '[]'::jsonb;
  v_hid uuid;
begin
  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  if v_tag = '' then
    return jsonb_build_object(
      'tag', null,
      'videoCount', 0,
      'viewCount', 0,
      'topCreator', null,
      'relatedHashtags', '[]'::jsonb,
      'viewerId', v_viewer_id
    );
  end if;

  -- Resolve hashtag id (case-insensitive)
  select h.id into v_hid
  from public."Hashtag" h
  where lower(h.tag) = v_tag
  limit 1;

  if v_hid is null then
    return jsonb_build_object(
      'tag', v_tag,
      'videoCount', 0,
      'viewCount', 0,
      'topCreator', null,
      'relatedHashtags', '[]'::jsonb,
      'viewerId', v_viewer_id
    );
  end if;

  -- Tag-level stats
  select coalesce(count(v.id), 0), coalesce(sum(v."viewCount"), 0)
  into v_video_count, v_view_count
  from public."Video" v
  join public."VideoHashtag" vh on vh."videoId" = v.id
  where vh."hashtagId" = v_hid
    and v.status = 'PUBLISHED'
    and v."deletedAt" is null
    and public.video_visibility_ok(v, v_viewer_id);

  -- Top creator for this hashtag (most videos on this tag)
  select coalesce(jsonb_build_object(
    'id', u.id,
    'username', u.username,
    'name', u.name,
    'image', u.image,
    'isVerified', u."isVerified",
    'displayName', cp."displayName"
  ), null)
  into v_top_creator
  from public."VideoHashtag" vh
  join public."Video" v on v.id = vh."videoId"
  join public."User" u on u.id = v."creatorId"
  left join public."CreatorProfile" cp on cp."userId" = u.id
  where vh."hashtagId" = v_hid
    and v.status = 'PUBLISHED'
    and v."deletedAt" is null
    and public.video_visibility_ok(v, v_viewer_id)
  group by u.id, u.username, u.name, u.image, u."isVerified", cp."displayName"
  order by count(*) desc
  limit 1;

  -- Related hashtags: pg_trgm similarity > 0.2, exclude self, cap 10
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc, sl.k1 desc), '[]'::jsonb)
  into v_related
  from (
    select jsonb_build_object(
      'tag', h2.tag,
      'videoCount', h2."videoCount",
      'relatedScore', similarity(h2.tag, v_tag)
    ) as j,
    similarity(h2.tag, v_tag) as k0,
    h2."videoCount" as k1
    from public."Hashtag" h2
    where h2.id <> v_hid
      and similarity(h2.tag, v_tag) > 0.2
    order by similarity(h2.tag, v_tag) desc, h2."videoCount" desc
    limit 10
  ) sl;

  -- Fallback: co-occurrence (tags appearing on the same videos)
  if v_related is null or jsonb_array_length(v_related) = 0 then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'tag', s.tag,
        'videoCount', s."videoCount",
        'relatedScore', 0.0
      )
      order by s.cooccur desc, s."videoCount" desc
    ), '[]'::jsonb)
    into v_related
    from (
      select h3.id, h3.tag, h3."videoCount", count(*) as cooccur
      from public."Hashtag" h3
      join public."VideoHashtag" vh3 on vh3."hashtagId" = h3.id
      where h3.id <> v_hid
        and vh3."videoId" in (
          select vh4."videoId"
          from public."VideoHashtag" vh4
          where vh4."hashtagId" = v_hid
        )
      group by h3.id, h3.tag, h3."videoCount"
      order by count(*) desc, h3."videoCount" desc
      limit 10
    ) s;
  end if;

  return jsonb_build_object(
    'tag', v_tag,
    'videoCount', v_video_count,
    'viewCount', v_view_count,
    'topCreator', v_top_creator,
    'relatedHashtags', v_related,
    'viewerId', v_viewer_id
  );
end;
$$;

create or replace function public.get_scaling_stats()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_slow jsonb := '[]'::jsonb;
  v_conn jsonb;
begin
  begin
    select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
    into v_slow
    from (
      select jsonb_build_object('query', left(query, 80), 'mean_ms', round(mean_exec_time::numeric), 'calls', calls) as j,
        mean_exec_time as k0
      from pg_stat_statements
      where query not like '%pg_stat_statements%'
      order by mean_exec_time desc
      limit 5
    ) sl;
  exception when undefined_table then
    v_slow := '[]'::jsonb;
  end;

  select jsonb_build_object('active', count(*), 'max', (select setting::int from pg_settings where name='max_connections'))
  into v_conn
  from pg_stat_activity where state = 'active';

  return jsonb_build_object('slowQueries', v_slow, 'connections', v_conn);
end;
$$;

create or replace function public.get_storage_stats()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_db text;
  v_tables jsonb;
begin
  select pg_size_pretty(pg_database_size(current_database())) into v_db;
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_tables
  from (
    select jsonb_build_object('label', relname, 'bytes', pg_total_relation_size(relid)) as j,
      pg_total_relation_size(relid) as k0
    from pg_stat_user_tables where schemaname='public'
    order by pg_total_relation_size(relid) desc
    limit 10
  ) sl;
  return jsonb_build_object('dbSize', v_db, 'tables', v_tables);
end;
$$;
