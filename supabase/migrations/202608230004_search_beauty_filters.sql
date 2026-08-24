-- search_all v2: beauty doubt-filters (skin type, concern, price band, content type)
-- plus beauty fields in video payloads. get_feed_videos also exposes beauty fields
-- so the discover page can filter client-side from the stored beauty profile.

drop function if exists public.search_all(text, text, text, integer, timestamp with time zone);

create or replace function public.search_all(
  p_query text default '',
  p_type text default 'all',
  p_category_id text default null,
  p_limit integer default 20,
  p_cursor timestamp with time zone default null,
  p_skin_type text default null,
  p_concern text default null,
  p_price_band text default null,
  p_content_type text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_q text := coalesce(p_query, '');
  v_viewer_id text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_skin text := nullif(btrim(coalesce(p_skin_type, '')), '');
  v_concern text := nullif(btrim(coalesce(p_concern, '')), '');
  v_band text := nullif(btrim(coalesce(p_price_band, '')), '');
  v_ct text := nullif(btrim(coalesce(p_content_type, '')), '');
  v_results jsonb := '{}'::jsonb;
begin
  if p_type in ('all','videos') then
    v_results := jsonb_set(v_results, '{videos}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', v."id", 'title', v."title", 'description', v."description",
          'videoUrl', v."videoUrl", 'thumbnailUrl', v."thumbnailUrl", 'duration', v."duration",
          'status', v."status", 'contentType', v."contentType", 'categoryId', v."categoryId",
          'skinTypes', coalesce(v."skinTypes", '{}'), 'concerns', coalesce(v."concerns", '{}'),
          'priceBand', v."priceBand",
          'viewCount', v."viewCount", 'likeCount', v."likeCount", 'commentCount', v."commentCount",
          'shareCount', v."shareCount", 'saveCount', v."saveCount", 'isFeatured', v."isFeatured",
          'rejectionReason', v."rejectionReason",
          'creator', jsonb_build_object(
            'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified",
            'creatorProfile', case when cp."displayName" is not null then jsonb_build_object('displayName', cp."displayName") else null end
          ),
          'category', jsonb_build_object('id', c."id", 'name', c."name", 'slug', c."slug")
        )
        order by v."createdAt" desc
      ), '[]'::jsonb)
      from public."Video" v
      join public."User" u on u."id" = v."creatorId"
      join public."Category" c on c."id" = v."categoryId"
      left join public."CreatorProfile" cp on cp."userId" = u."id"
      where v."status" = 'PUBLISHED'
        and v."deletedAt" is null
        and public.video_visibility_ok(v, v_viewer_id)
        and (v_q = '' or v."title" ilike '%' || v_q || '%' or v."description" ilike '%' || v_q || '%')
        and (p_category_id is null or v."categoryId" = p_category_id)
        and (v_skin is null or v_skin = any(coalesce(v."skinTypes", '{}')))
        and (v_concern is null or v_concern = any(coalesce(v."concerns", '{}')))
        and (v_band is null or v."priceBand" = v_band)
        and (v_ct is null or v."contentType" = v_ct)
        and (p_cursor is null or v."createdAt" < p_cursor)
      limit v_limit
    ));
  end if;

  if p_type in ('all','creators') then
    v_results := jsonb_set(v_results, '{creators}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified", 'role', u."role",
          'creatorProfile', case when cp."displayName" is not null then jsonb_build_object('displayName', cp."displayName", 'tagline', cp."tagline", 'categoryId', cp."categoryId") else null end
        )
        order by u."createdAt" desc
      ), '[]'::jsonb)
      from public."User" u
      left join public."CreatorProfile" cp on cp."userId" = u."id"
      where u."role" = 'CREATOR'
        and (v_q = '' or u."username" ilike '%' || v_q || '%' or u."name" ilike '%' || v_q || '%' or cp."displayName" ilike '%' || v_q || '%')
        and (p_cursor is null or u."createdAt" < p_cursor)
      limit v_limit
    ));
  end if;

  if p_type in ('all','brands') then
    v_results := jsonb_set(v_results, '{brands}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified", 'role', u."role",
          'brandProfile', case when bp."brandName" is not null then jsonb_build_object('brandName', bp."brandName", 'description', bp."description", 'logo', bp."logo") else null end
        )
        order by u."createdAt" desc
      ), '[]'::jsonb)
      from public."User" u
      left join public."BrandProfile" bp on bp."userId" = u."id"
      where u."role" = 'BRAND'
        and (v_q = '' or u."username" ilike '%' || v_q || '%' or u."name" ilike '%' || v_q || '%' or bp."brandName" ilike '%' || v_q || '%')
        and (p_cursor is null or u."createdAt" < p_cursor)
      limit v_limit
    ));
  end if;

  if p_type in ('all','products') then
    v_results := jsonb_set(v_results, '{products}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', p."id", 'videoId', p."videoId", 'title', p."title", 'url', p."url", 'price', p."price",
          'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate",
          'video', jsonb_build_object('id', v."id", 'title', v."title", 'thumbnailUrl', v."thumbnailUrl", 'creatorId', v."creatorId")
        )
        order by p."createdAt" desc
      ), '[]'::jsonb)
      from public."ProductLink" p
      join public."Video" v on v."id" = p."videoId"
      where v."status" = 'PUBLISHED'
        and v."deletedAt" is null
        and public.video_visibility_ok(v, v_viewer_id)
        and (v_q = '' or p."title" ilike '%' || v_q || '%')
        and (v_skin is null or v_skin = any(coalesce(v."skinTypes", '{}')))
        and (v_concern is null or v_concern = any(coalesce(v."concerns", '{}')))
        and (v_band is null or v."priceBand" = v_band)
        and (p_cursor is null or p."createdAt" < p_cursor)
      limit v_limit
    ));
  end if;

  if p_type in ('all','categories') then
    v_results := jsonb_set(v_results, '{categories}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', c."id", 'name', c."name", 'slug', c."slug", 'icon', c."icon"
        )
        order by c."name" asc
      ), '[]'::jsonb)
      from public."Category" c
      where v_q = '' or c."name" ilike '%' || v_q || '%'
      limit v_limit
    ));
  end if;

  return v_results;
end;
$function$;

revoke all on function public.search_all(text, text, text, integer, timestamp with time zone, text, text, text, text) from public;
grant execute on function public.search_all(text, text, text, integer, timestamp with time zone, text, text, text, text) to anon, authenticated, service_role;

-- get_feed_videos: expose beauty fields (additive; discover client-side filters).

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
as $function$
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
    'skinTypes', coalesce(v."skinTypes", '{}'),
    'concerns', coalesce(v."concerns", '{}'),
    'priceBand', v."priceBand",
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

revoke all on function public.get_feed_videos(integer, timestamp with time zone, text, text, text, text[], text) from public;
grant execute on function public.get_feed_videos(integer, timestamp with time zone, text, text, text, text[], text) to anon, authenticated, service_role;
