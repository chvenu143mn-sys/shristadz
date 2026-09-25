-- Hashtag system: trending + detail RPCs (2026-09-26)
--
-- Adds:
--   1. get_trending_hashtags RPC — trending hashtags by engagement score,
--      with optional pg_trgm similarity filtering for search.
--   2. get_hashtag_detail RPC — tag info + top creators + related hashtags.
--
-- All visibility-filtered via video_visibility_ok. Safe to re-run: drops
-- overloads by name before creating new versions.

-- =============================================================================
-- 1. Drop existing overloads of RPCs (idempotent re-run safety)
-- =============================================================================

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'get_trending_hashtags'
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;

  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'get_hashtag_detail'
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;

  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'videos_by_hashtag'
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;
end $$;

-- =============================================================================
-- 2. get_trending_hashtags
-- =============================================================================

create or replace function public.get_trending_hashtags(
  p_limit integer default 20,
  p_offset integer default 0,
  p_query text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_viewer_id text;
  v_results jsonb;
begin
  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  -- Engagement score: videoCount * (avg viewCount + 1) — surfaces tags
  -- worth engaging with, not just "new" ones. Only hashtags on visible
  -- published videos are returned. Aggregates are computed in the subquery
  -- because Postgres rejects an aggregate call nested inside jsonb_agg().
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'tag', s.tag,
      'videoCount', s."videoCount",
      'viewCount', s.views
    )
    order by (s."videoCount" * (s.avg_views + 1)) desc,
             s."createdAt" desc
  ), '[]'::jsonb)
  into v_results
  from (
    select h.id, h.tag, h."videoCount", h."createdAt",
           coalesce(sum(v."viewCount"), 0) as views,
           coalesce(avg(v."viewCount"), 0) as avg_views
    from public."Hashtag" h
    join public."VideoHashtag" vh on vh."hashtagId" = h.id
    join public."Video" v on v.id = vh."videoId"
    where v.status = 'PUBLISHED'
      and v."deletedAt" is null
      and public.video_visibility_ok(v, v_viewer_id)
      and (v_q is null or h.tag ilike '%' || v_q || '%' or similarity(h.tag, v_q) > 0.2)
    group by h.id, h.tag, h."videoCount", h."createdAt"
    order by (h."videoCount" * (coalesce(avg(v."viewCount"), 0) + 1)) desc,
             h."createdAt" desc
    limit v_limit offset v_offset
  ) s;

  if v_results is null then
    v_results := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'hashtags', v_results,
    'viewerId', v_viewer_id
  );
end;
$function$;

revoke all on function public.get_trending_hashtags(integer, integer, text) from public;
grant execute on function public.get_trending_hashtags(integer, integer, text) to anon, authenticated, service_role;

-- =============================================================================
-- 3. get_hashtag_detail
-- =============================================================================

create or replace function public.get_hashtag_detail(
  p_tag text default ''
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $function$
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
  select coalesce(jsonb_agg(jsonb_build_object(
    'tag', h2.tag,
    'videoCount', h2."videoCount",
    'relatedScore', similarity(h2.tag, v_tag)
  ) order by similarity(h2.tag, v_tag) desc, h2."videoCount" desc), '[]'::jsonb)
  into v_related
  from public."Hashtag" h2
  where h2.id <> v_hid
    and similarity(h2.tag, v_tag) > 0.2
  limit 10;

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
$function$;

revoke all on function public.get_hashtag_detail(text) from public;
grant execute on function public.get_hashtag_detail(text) to anon, authenticated, service_role;

-- =============================================================================
-- 4. videos_by_hashtag (recreated with p_sort parameter: 'top' | 'recent')
-- =============================================================================

create or replace function public.videos_by_hashtag(
  p_tag text,
  p_limit integer default 20,
  p_cursor timestamp with time zone default null,
  p_sort text default 'recent'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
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
  select coalesce(jsonb_agg(jsonb_build_object(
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
  ) order by
    case
      when v_sort = 'top' then (coalesce(v."likeCount", 0) + coalesce(v."viewCount", 0) / 100)
      else 0
    end desc,
    v."createdAt" desc
  ), '[]'::jsonb)
  into v_result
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
  limit v_limit + 1;

  if v_result is null then
    v_result := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'videos', coalesce((select jsonb_agg(j) from jsonb_array_elements(v_result) j limit v_limit), '[]'::jsonb),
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
$function$;

revoke all on function public.videos_by_hashtag(text, integer, timestamp with time zone, text) from public;
grant execute on function public.videos_by_hashtag(text, integer, timestamp with time zone, text) to anon, authenticated, service_role;
