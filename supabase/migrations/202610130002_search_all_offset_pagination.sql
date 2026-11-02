-- PERF-006: search_all honors LIMIT/OFFSET instead of returning every match
--
-- The six result branches each ended with `limit v_limit` applied AFTER
-- `jsonb_agg(...)`. jsonb_agg returns exactly one row, so that limit was a
-- no-op: search_all returned the ENTIRE matching set for videos, creators,
-- brands, products and categories regardless of p_limit (hashtags, whose limit
-- sits inside its derived table, was the only branch that worked). The route's
-- MAX_FETCH_WINDOW ceiling therefore never bound anything - every search
-- request shipped every matching row, and /api/search could only page by
-- re-fetching a growing prefix (`limit + offset + 1`) and slicing it, which is
-- O(page^2) across a crawl.
--
-- Fix: wrap each branch so LIMIT/OFFSET apply to the base rows before the
-- aggregate, and add p_offset so the caller fetches one page (`limit + 1`)
-- rather than every row up to the page. Ordering gets an id tiebreak so page
-- boundaries are stable when createdAt ties.
--
-- Adding a parameter changes the function signature, which Postgres treats as a
-- NEW overload; leaving the old one in place would make every named-argument
-- call ambiguous. So drop all overloads by name first (same pattern as
-- 202609250003_search_hashtags.sql), then recreate and re-grant.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'search_all'
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;
end $$;

create or replace function public.search_all(
  p_query text default '',
  p_type text default 'all',
  p_category_id text default null,
  p_limit integer default 20,
  p_cursor timestamp with time zone default null,
  p_skin_type text default null,
  p_concern text default null,
  p_price_band text default null,
  p_content_type text default null,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare
  v_q text := coalesce(p_query, '');
  v_viewer_id text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_skin text := nullif(btrim(coalesce(p_skin_type, '')), '');
  v_concern text := nullif(btrim(coalesce(p_concern, '')), '');
  v_band text := nullif(btrim(coalesce(p_price_band, '')), '');
  v_ct text := nullif(btrim(coalesce(p_content_type, '')), '');
  v_results jsonb := '{}'::jsonb;
begin
  if p_type in ('all','videos') then
    v_results := jsonb_set(v_results, '{videos}', (
      select coalesce(jsonb_agg(t.x order by t.o desc, t.k desc), '[]'::jsonb)
      from (
        select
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
          ) as x,
          v."createdAt" as o,
          v."id" as k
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
        order by v."createdAt" desc, v."id" desc
        limit v_limit offset v_offset
      ) t
    ));
  end if;

  if p_type in ('all','creators') then
    v_results := jsonb_set(v_results, '{creators}', (
      select coalesce(jsonb_agg(t.x order by t.o desc, t.k desc), '[]'::jsonb)
      from (
        select
          jsonb_build_object(
            'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image",
            'isVerified', u."isVerified", 'role', u."role",
            'creatorProfile', case when cp."displayName" is not null then jsonb_build_object('displayName', cp."displayName", 'tagline', cp."tagline", 'categoryId', cp."categoryId") else null end
          ) as x,
          u."createdAt" as o,
          u."id" as k
        from public."User" u
        left join public."CreatorProfile" cp on cp."userId" = u."id"
        where u."role" = 'CREATOR'
          and (v_q = '' or u."username" ilike '%' || v_q || '%' or u."name" ilike '%' || v_q || '%' or cp."displayName" ilike '%' || v_q || '%')
          and (p_cursor is null or u."createdAt" < p_cursor)
        order by u."createdAt" desc, u."id" desc
        limit v_limit offset v_offset
      ) t
    ));
  end if;

  if p_type in ('all','brands') then
    v_results := jsonb_set(v_results, '{brands}', (
      select coalesce(jsonb_agg(t.x order by t.o desc, t.k desc), '[]'::jsonb)
      from (
        select
          jsonb_build_object(
            'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image",
            'isVerified', u."isVerified", 'role', u."role",
            'brandProfile', case when bp."brandName" is not null then jsonb_build_object('brandName', bp."brandName", 'description', bp."description", 'logo', bp."logo") else null end
          ) as x,
          u."createdAt" as o,
          u."id" as k
        from public."User" u
        left join public."BrandProfile" bp on bp."userId" = u."id"
        where u."role" = 'BRAND'
          and (v_q = '' or u."username" ilike '%' || v_q || '%' or u."name" ilike '%' || v_q || '%' or bp."brandName" ilike '%' || v_q || '%')
          and (p_cursor is null or u."createdAt" < p_cursor)
        order by u."createdAt" desc, u."id" desc
        limit v_limit offset v_offset
      ) t
    ));
  end if;

  if p_type in ('all','products') then
    v_results := jsonb_set(v_results, '{products}', (
      select coalesce(jsonb_agg(t.x order by t.o desc, t.k desc), '[]'::jsonb)
      from (
        select
          jsonb_build_object(
            'id', p."id", 'videoId', p."videoId", 'title', p."title", 'url', p."url", 'price', p."price",
            'imageUrl', p."imageUrl", 'isAffiliate', p."isAffiliate",
            'video', jsonb_build_object('id', v."id", 'title', v."title", 'thumbnailUrl', v."thumbnailUrl", 'creatorId', v."creatorId")
          ) as x,
          p."createdAt" as o,
          p."id" as k
        from public."ProductLink" p
        join public."Video" v on v."id" = p."videoId"
        where v."status" = 'PUBLISHED'
          and v."deletedAt" is null
          and public.video_visibility_ok(v, v_viewer_id)
          and (v_q = '' or p."title" ilike '%' || v_q || '%')
          and (v_skin is null or v_skin = any(coalesce(p."skinTypes", '{}')))
          and (v_band is null or p."priceBand" = v_band)
          and (p_cursor is null or p."createdAt" < p_cursor)
        order by p."createdAt" desc, p."id" desc
        limit v_limit offset v_offset
      ) t
    ));
  end if;

  if p_type in ('all','hashtags') then
    v_results := jsonb_set(v_results, '{hashtags}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'tag', s."tag",
          'videoCount', s."videoCount",
          'viewCount', s."views"
        )
        order by
          case when v_q <> '' then similarity(s."tag", v_q) end desc nulls last,
          s."videoCount" desc,
          s."tag" desc
      ), '[]'::jsonb)
      from (
        select h."id", h."tag", h."videoCount",
               coalesce(sum(v."viewCount"), 0) as "views"
        from public."Hashtag" h
        join public."VideoHashtag" vh on vh."hashtagId" = h."id"
        join public."Video" v on v."id" = vh."videoId"
        where v."status" = 'PUBLISHED'
          and v."deletedAt" is null
          and public.video_visibility_ok(v, v_viewer_id)
          and (v_q = '' or h."tag" ilike '%' || v_q || '%' or similarity(h."tag", v_q) > 0.2)
        group by h."id", h."tag", h."videoCount"
        order by
          case when v_q <> '' then similarity(h."tag", v_q) end desc nulls last,
          h."videoCount" desc,
          h."tag" desc
        limit v_limit offset v_offset
      ) s
    ));
  end if;

  if p_type in ('all','categories') then
    v_results := jsonb_set(v_results, '{categories}', (
      select coalesce(jsonb_agg(t.x order by t.o asc, t.k asc), '[]'::jsonb)
      from (
        select
          jsonb_build_object('id', c."id", 'name', c."name", 'slug', c."slug", 'icon', c."icon") as x,
          c."name" as o,
          c."id" as k
        from public."Category" c
        where v_q = '' or c."name" ilike '%' || v_q || '%'
        order by c."name" asc, c."id" asc
        limit v_limit offset v_offset
      ) t
    ));
  end if;

  return v_results;
end;
$function$;

revoke all on function public.search_all(text, text, text, integer, timestamp with time zone, text, text, text, text, integer) from public;
grant execute on function public.search_all(text, text, text, integer, timestamp with time zone, text, text, text, text, integer) to anon, authenticated, service_role;
