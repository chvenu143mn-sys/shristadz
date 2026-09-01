-- 20260831060000_agent2_visibility_rpc_hardening.sql
-- Closes the same followers-only leak class found in get_feed_videos /
-- get_product_detail (fixed in 20260831050000) across the remaining
-- viewer-facing RPCs that return videos or products:
--   get_trending_data          -> video_visibility_ok added
--   get_products_data          -> video_visibility_ok added
--   get_saved_videos           -> video_visibility_ok + deletedAt added
--                                 (viewer == owner already enforced)
--   get_sitemap_data           -> only audience='everyone' + deletedAt videos
--                                 in the public sitemap
--   get_product_catalog_detail -> video_visibility_ok + deletedAt on the
--                                 videos subquery and the videoCount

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
  limit 8;

  return jsonb_build_object('videos', coalesce(v_videos, '[]'::jsonb),
    'topCreators', v_creators, 'topBrands', v_brands);
end;
$function$;

revoke all on function public.get_trending_data(integer) from public;
grant execute on function public.get_trending_data(integer) to anon, authenticated, service_role;

create or replace function public.get_products_data(
  p_q text default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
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

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', p."id", 'title', p."title", 'url', p."url",
    'price', p."price", 'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate",
    'video', jsonb_build_object(
      'id', v."id", 'title', v."title", 'thumbnailUrl', v."thumbnailUrl",
      'creator', jsonb_build_object(
        'id', u."id", 'username', u."username", 'name', u."name",
        'image', u."image",
        'creatorProfile', CASE WHEN cp."userId" IS NULL THEN NULL
          ELSE jsonb_build_object('displayName', cp."displayName") END))
  ) ORDER BY p."createdAt" DESC), '[]'::jsonb) INTO v_result
  FROM public."ProductLink" p
  JOIN public."Video" v ON v."id" = p."videoId" AND v."status" = 'PUBLISHED'
  JOIN public."User" u ON u."id" = v."creatorId"
  LEFT JOIN public."CreatorProfile" cp ON cp."userId" = u."id"
  WHERE public.video_visibility_ok(v, v_viewer_id)
    AND (v_q IS NULL OR p."title" ILIKE '%' || v_q || '%')
  LIMIT v_limit;

  RETURN v_result;
END;
$function$;

revoke all on function public.get_products_data(text, integer) from public;
grant execute on function public.get_products_data(text, integer) to anon, authenticated, service_role;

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
  ) ORDER BY s."createdAt" DESC), '[]'::jsonb) INTO v_result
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
      'items', (SELECT jsonb_agg(elem) FROM jsonb_array_elements(v_result) elem LIMIT v_limit),
      'nextCursor', v_result#>>'{' || (v_limit::text) || ',createdAt}'
    );
  ELSE
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  END IF;

  RETURN v_result;
END;
$function$;

revoke all on function public.get_saved_videos(text, integer, timestamp with time zone) from public;
grant execute on function public.get_saved_videos(text, integer, timestamp with time zone) to anon, authenticated, service_role;

create or replace function public.get_sitemap_data()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'videos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', v."id", 'updatedAt', v."updatedAt"))
      FROM public."Video" v
      WHERE v."status" = 'PUBLISHED'
        AND v."deletedAt" IS NULL
        AND coalesce(v."audience", 'everyone') = 'everyone'), '[]'::jsonb),
    'creators', COALESCE((SELECT jsonb_agg(jsonb_build_object('username', u."username", 'updatedAt', u."updatedAt"))
      FROM public."User" u WHERE EXISTS (SELECT 1 FROM public."CreatorProfile" cp WHERE cp."userId" = u."id")), '[]'::jsonb),
    'brands', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', u."id", 'updatedAt', u."updatedAt"))
      FROM public."User" u WHERE EXISTS (SELECT 1 FROM public."BrandProfile" bp WHERE bp."userId" = u."id")), '[]'::jsonb),
    'categories', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c."id", 'createdAt', c."createdAt"))
      FROM public."Category" c), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

revoke all on function public.get_sitemap_data() from public;
grant execute on function public.get_sitemap_data() to anon, authenticated, service_role;

create or replace function public.get_product_catalog_detail(p_product_id text)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with viewer as (select auth.uid()::text as id)
  select jsonb_build_object(
    'product', jsonb_build_object(
      'id', p.id,
      'title', p.title,
      'canonicalUrl', p."canonicalUrl",
      'imageUrl', p."imageUrl",
      'priceMin', p."priceMin",
      'priceMax', p."priceMax",
      'storeName', p."storeName",
      'videoCount', (
        select count(*)::int
        from public."ProductLink" pl
        join public."Video" v on v.id = pl."videoId" and v.status = 'PUBLISHED' and v."deletedAt" is null
        where pl."productId" = p.id
          and public.video_visibility_ok(v, (select id from viewer))
      ),
      'clickCount', p."clickCount"
    ),
    'videos', coalesce((
      select jsonb_agg(j) from (
        select jsonb_build_object(
          'id', v.id,
          'title', v.title,
          'thumbnailUrl', v."thumbnailUrl",
          'duration', v.duration,
          'viewCount', v."viewCount",
          'likeCount', v."likeCount",
          'disclosure', v.disclosure,
          'contentType', v."contentType",
          'skinTypes', v."skinTypes",
          'concerns', v."concerns",
          'createdAt', v."createdAt",
          'creator', jsonb_build_object(
            'id', u.id,
            'username', u.username,
            'name', u.name,
            'image', u.image,
            'isVerified', u."isVerified"
          ),
          'productLink', jsonb_build_object(
            'id', pl.id,
            'price', pl.price,
            'goodFor', pl."goodFor",
            'skipIf', pl."skipIf",
            'isAffiliate', pl."isAffiliate"
          )
        ) as j
        from public."ProductLink" pl
        join public."Video" v on v.id = pl."videoId" and v.status = 'PUBLISHED' and v."deletedAt" is null
        join public."User" u on u.id = v."creatorId"
        where pl."productId" = p_product_id
          and public.video_visibility_ok(v, (select id from viewer))
        order by v."createdAt" desc
        limit 50
      ) rows
    ), '[]'::jsonb),
    'alternatives', coalesce((
      select jsonb_agg(j) from (
        select jsonb_build_object(
          'id', alt.id,
          'title', alt.title,
          'priceMin', alt."priceMin",
          'imageUrl', alt."imageUrl",
          'videoCount', alt."videoCount"
        ) as j
        from public."Product" alt
        where alt."categoryId" = p."categoryId"
          and alt.id <> p.id
          and (p."priceMin" is null or alt."priceMin" <= p."priceMin")
        order by alt."videoCount" desc
        limit 6
      ) rows
    ), '[]'::jsonb)
  )
  from public."Product" p
  where p.id = p_product_id;
$function$;

revoke all on function public.get_product_catalog_detail(text) from public;
grant execute on function public.get_product_catalog_detail(text) to anon, authenticated, service_role;
