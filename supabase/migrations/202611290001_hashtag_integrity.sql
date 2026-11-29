-- 202611290001_hashtag_integrity.sql
-- Hashtag system integrity pass.
--
-- Problems being fixed (all verified against the live definitions on disk):
--   1. "Hashtag"."videoCount" was only ever incremented (publish_video and
--      assign_tags_to_video both did `videoCount + 1`, once per tag ASSIGNMENT,
--      not once per published video). Nothing ever decremented it, and a
--      re-assign of the same tag counted it again. The number shown on
--      /hashtags and /h/<tag> was therefore wrong and monotonically growing.
--   2. videos_by_hashtag emitted a "createdAt|id" composite cursor but accepted
--      `p_cursor timestamptz`, so page 2 always failed to parse and the caller
--      silently lost its cursor. Its ordering also ignored `id`, so two videos
--      created in the same microsecond could repeat or vanish across pages.
--   3. get_trending_hashtags and search_all read the denormalized (broken)
--      videoCount, so the trending list and hashtag search results disagreed
--      with the hashtag page.
--   4. get_hashtag_detail's related tags were computed from "Hashtag" alone, so
--      tags with zero publicly-visible videos were offered as "related".
--   5. assign_tags_to_video allowed any authenticated caller to retag ANY video
--      (it never checked ownership) and had no tag cap.
--   6. search_all treated "#beauty" as a literal substring, so a user typing a
--      hashtag into search found nothing.
--
-- Strategy for videoCount: it stays a column (indexes/sorts reference it) but
-- becomes trigger-maintained and derived. A BEFORE INSERT OR UPDATE guard on
-- "Hashtag" overwrites whatever a writer supplied with the recomputed value, so
-- every current and future writer (including publish_video, whose `+1` block is
-- intentionally left untouched) is neutralized without having to re-emit that
-- 235-line function. Link/visibility changes recount the affected tags.
--
-- Count predicate = anonymous-viewer semantics: a video counts toward a tag
-- only when it is PUBLISHED, not soft-deleted, and passes
-- video_visibility_ok(v, NULL). Per-viewer numbers stay live inside
-- get_hashtag_detail / videos_by_hashtag.
--
-- Apply via Supabase SQL editor / MCP. Idempotent: safe to re-run.
-- Rollback: re-apply 202610080004 (videos_by_hashtag), 202611070002 (search_all),
-- 202609250004 (get_trending_hashtags), 20260905101508 (get_sitemap_data),
-- 202609250001 (assign_tags_to_video), and
-- `drop trigger ... on "Hashtag"/"VideoHashtag"/"Video"/"User"`.

-- =============================================================================
-- 1. Derived count helpers
-- =============================================================================

create or replace function public.hashtag_public_video_count(p_hashtag_id uuid)
returns integer
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select count(*)::integer
  from public."VideoHashtag" vh
  join public."Video" v on v.id = vh."videoId"
  where vh."hashtagId" = p_hashtag_id
    and v.status = 'PUBLISHED'
    and v."deletedAt" is null
    and public.video_visibility_ok(v, null::text);
$$;

revoke all on function public.hashtag_public_video_count(uuid) from public;
revoke all on function public.hashtag_public_video_count(uuid) from anon, authenticated;

-- Writes the recomputed value only when it actually differs, so recounting a
-- large tag does not churn the heap. Relies on the BEFORE guard below to keep
-- any other writer honest.
create or replace function public.recount_hashtag(p_hashtag_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_count integer;
begin
  if p_hashtag_id is null then
    return;
  end if;

  v_count := public.hashtag_public_video_count(p_hashtag_id);

  update public."Hashtag"
     set "videoCount" = v_count
   where id = p_hashtag_id
     and "videoCount" is distinct from v_count;
end;
$$;

revoke all on function public.recount_hashtag(uuid) from public;
revoke all on function public.recount_hashtag(uuid) from anon, authenticated;

-- =============================================================================
-- 2. Guards and recount triggers
-- =============================================================================

-- Single source of truth: no writer may store a videoCount that disagrees with
-- the join. A BEFORE trigger sets NEW in place, never issues an UPDATE, so this
-- cannot recurse through the trigger below.
create or replace function public.hashtag_count_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  new."videoCount" := public.hashtag_public_video_count(new.id);
  return new;
end;
$$;

drop trigger if exists hashtag_count_guard on public."Hashtag";
create trigger hashtag_count_guard
  before insert or update on public."Hashtag"
  for each row execute function public.hashtag_count_guard();

-- Link added/removed -> recount that tag.
create or replace function public.hashtag_link_recount()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  perform public.recount_hashtag(coalesce(new."hashtagId", old."hashtagId"));
  return null;
end;
$$;

drop trigger if exists hashtag_link_recount_ins on public."VideoHashtag";
create trigger hashtag_link_recount_ins
  after insert on public."VideoHashtag"
  for each row execute function public.hashtag_link_recount();

drop trigger if exists hashtag_link_recount_del on public."VideoHashtag";
create trigger hashtag_link_recount_del
  after delete on public."VideoHashtag"
  for each row execute function public.hashtag_link_recount();

-- A video becoming visible/invisible moves every tag it carries.
create or replace function public.hashtag_video_recount()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_video_id text;
begin
  if tg_op = 'UPDATE'
     and new.status is not distinct from old.status
     and new."deletedAt" is not distinct from old."deletedAt"
     and new."audience" is not distinct from old."audience" then
    return null;
  end if;

  v_video_id := coalesce(new.id, old.id);

  update public."Hashtag" h
     set "videoCount" = public.hashtag_public_video_count(h.id)
   where h.id in (
     select vh."hashtagId" from public."VideoHashtag" vh where vh."videoId" = v_video_id
   )
   and h."videoCount" is distinct from public.hashtag_public_video_count(h.id);

  return null;
end;
$$;

drop trigger if exists hashtag_video_recount on public."Video";
create trigger hashtag_video_recount
  after update of status, "deletedAt", audience on public."Video"
  for each row execute function public.hashtag_video_recount();

-- Flipping a creator to private (or back) changes video_visibility_ok for all
-- of their videos, so every tag they touch has to be recomputed. The same is
-- true of User."videoVisibility": video_visibility_ok only counts a video for
-- an anonymous viewer when that value is 'everyone'.
create or replace function public.hashtag_creator_privacy_recount()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if new."isPrivateAccount" is not distinct from old."isPrivateAccount"
     and new."videoVisibility" is not distinct from old."videoVisibility" then
    return null;
  end if;

  update public."Hashtag" h
     set "videoCount" = public.hashtag_public_video_count(h.id)
   where h.id in (
     select distinct vh."hashtagId"
     from public."Video" v
     join public."VideoHashtag" vh on vh."videoId" = v.id
     where v."creatorId" = new.id
   )
   and h."videoCount" is distinct from public.hashtag_public_video_count(h.id);

  return null;
end;
$$;

drop trigger if exists hashtag_creator_privacy_recount on public."User";
create trigger hashtag_creator_privacy_recount
  after update of "isPrivateAccount", "videoVisibility" on public."User"
  for each row execute function public.hashtag_creator_privacy_recount();

-- =============================================================================
-- 3. Backfill
-- =============================================================================

update public."Hashtag" h
   set "videoCount" = public.hashtag_public_video_count(h.id)
 where h."videoCount" is distinct from public.hashtag_public_video_count(h.id);

-- =============================================================================
-- 4. assign_tags_to_video — ownership + cap, no manual videoCount
-- =============================================================================

create or replace function public.assign_tags_to_video(p_video_id text, p_tags text[])
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_tag text;
  v_hashtag_id uuid;
  v_added int := 0;
begin
  if p_video_id is null or btrim(p_video_id) = '' then
    raise exception 'Video id is required' using errcode = '22023';
  end if;

  select v."creatorId" into v_owner from public."Video" v where v.id = p_video_id;
  if v_owner is null then
    raise exception 'Video not found' using errcode = 'P0002';
  end if;

  -- Enforced only for user-scoped callers. Service-role/admin callers arrive
  -- with no auth.uid() and keep working.
  if v_uid is not null and v_uid <> v_owner then
    raise exception 'Not allowed to tag this video' using errcode = '42501';
  end if;

  delete from public."VideoHashtag" where "videoId" = p_video_id;

  if p_tags is null then
    return;
  end if;

  for v_tag in
    select t
    from (
      select distinct
        lower(trim(both '#' from btrim(u.tag))) as t
      from unnest(p_tags) as u(tag)
    ) s
    where s.t is not null and s.t <> '' and length(s.t) <= 100
    order by 1
  loop
    exit when v_added >= 100;

    -- videoCount is owned by hashtag_count_guard; this only makes sure the
    -- tag row exists.
    insert into public."Hashtag"("tag")
    values (v_tag)
    on conflict (lower("tag"))
    do update set "tag" = public."Hashtag"."tag"
    returning "id" into v_hashtag_id;

    insert into public."VideoHashtag"("videoId", "hashtagId")
    values (p_video_id, v_hashtag_id)
    on conflict do nothing;

    v_added := v_added + 1;
  end loop;
end;
$function$;

revoke all on function public.assign_tags_to_video(text, text[]) from public;
grant execute on function public.assign_tags_to_video(text, text[]) to authenticated, service_role;

-- =============================================================================
-- 5. videos_by_hashtag — composite keyset cursor, id tiebreaker
-- =============================================================================

-- The cursor column changes type (timestamptz -> text), and `create or replace`
-- cannot change an argument type: it would just add an overload and leave every
-- existing caller resolving the old body. Drop both historical signatures.
drop function if exists public.videos_by_hashtag(text, integer, timestamp with time zone, text);
drop function if exists public.videos_by_hashtag(text, integer, timestamp with time zone);

create or replace function public.videos_by_hashtag(
  p_tag text,
  p_limit integer default 20,
  p_cursor text default null,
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
  v_sort text := case when lower(btrim(coalesce(p_sort, ''))) = 'top' then 'top' else 'recent' end;
  v_viewer_id text;
  v_hashtag_id uuid;
  v_cur_score numeric := 0;
  v_cur_created timestamptz;
  v_cur_id text;
  v_has_cursor boolean := false;
  v_page jsonb := '[]'::jsonb;
  v_next_cursor text;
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

  -- Cursor is "<score>|<createdAt>|<id>". Anything malformed is treated as
  -- "no cursor" so a stale or hand-edited URL still renders page 1.
  if p_cursor is not null and btrim(p_cursor) <> '' then
    begin
      v_cur_score := coalesce(nullif(btrim(split_part(p_cursor, '|', 1)), '')::numeric, 0);
      v_cur_created := nullif(btrim(split_part(p_cursor, '|', 2)), '')::timestamptz;
      v_cur_id := nullif(btrim(regexp_replace(p_cursor, '^[^|]*\|[^|]*\|', '')), '');
      v_has_cursor := v_cur_created is not null and v_cur_id is not null;
    exception when others then
      v_has_cursor := false;
    end;
  end if;

  with base as (
    select
      v.id,
      v.title,
      v.description,
      v."videoUrl",
      v."thumbnailUrl",
      v.duration,
      v.status,
      v."contentType",
      v."categoryId",
      v."skinTypes",
      v.concerns,
      v."priceBand",
      v."viewCount",
      coalesce(v."likeCount", 0) as "likeCount",
      coalesce(v."commentCount", 0) as "commentCount",
      coalesce(v."saveCount", 0) as "saveCount",
      v."createdAt" as created_at,
      u.id as creator_id,
      u.username as creator_username,
      u.name as creator_name,
      u.image as creator_image,
      u."isVerified" as creator_is_verified,
      cp."displayName" as creator_display_name,
      c.slug as category_slug,
      c.name as category_name,
      case
        when v_sort = 'top' then (coalesce(v."likeCount", 0) + coalesce(v."viewCount", 0) / 100)::numeric
        else 0::numeric
      end as score
    from public."Video" v
    join public."VideoHashtag" vh on vh."videoId" = v.id and vh."hashtagId" = v_hashtag_id
    join public."User" u on u.id = v."creatorId"
    left join public."CreatorProfile" cp on cp."userId" = u.id
    left join public."Category" c on c.id = v."categoryId"
    where v.status = 'PUBLISHED'
      and v."deletedAt" is null
      and public.video_visibility_ok(v, v_viewer_id)
      and (v_viewer_id is null or not exists (
        select 1 from public."Block" b
        where (b."blockerId" = v_viewer_id and b."blockedId" = u.id)
           or (b."blockerId" = u.id and b."blockedId" = v_viewer_id)
      ))
  ),
  filtered as (
    select b.*
    from base b
    where v_has_cursor = false
       or b.score < v_cur_score
       or (b.score = v_cur_score and b.created_at < v_cur_created)
       or (b.score = v_cur_score and b.created_at = v_cur_created and b.id < v_cur_id)
  ),
  ordered as (
    select f.*
    from filtered f
    order by f.score desc, f.created_at desc, f.id desc
    limit v_limit + 1
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', o.id,
          'title', o.title,
          'description', o.description,
          'videoUrl', o."videoUrl",
          'thumbnailUrl', o."thumbnailUrl",
          'duration', o.duration,
          'status', o.status,
          'contentType', o."contentType",
          'categoryId', o."categoryId",
          'skinTypes', coalesce(o."skinTypes", '{}'),
          'concerns', coalesce(o.concerns, '{}'),
          'priceBand', o."priceBand",
          'viewCount', o."viewCount",
          'likeCount', o."likeCount",
          'commentCount', o."commentCount",
          'saveCount', o."saveCount",
          'isLiked', exists (
            select 1 from public."Like" l where l."videoId" = o.id and l."userId" = v_viewer_id
          ),
          'isSaved', exists (
            select 1 from public."Save" s where s."videoId" = o.id and s."userId" = v_viewer_id
          ),
          'createdAt', o.created_at,
          'creator', jsonb_build_object(
            'id', o.creator_id,
            'username', o.creator_username,
            'name', o.creator_name,
            'image', o.creator_image,
            'isVerified', o.creator_is_verified,
            'displayName', o.creator_display_name
          ),
          'category', case when o.category_slug is null then null
            else jsonb_build_object('slug', o.category_slug, 'name', o.category_name) end
        )
        order by o.score desc, o.created_at desc, o.id desc
      )
      from (select * from ordered order by score desc, created_at desc, id desc limit v_limit) o
    ), '[]'::jsonb),
    (
      select case
        when (select count(*) from ordered) > v_limit then (
          select concat(o2.score, '|', o2.created_at, '|', o2.id)
          from ordered o2
          order by o2.score desc, o2.created_at desc, o2.id desc
          offset v_limit - 1 limit 1
        )
        else null
      end
    )
  into v_page, v_next_cursor;

  return jsonb_build_object(
    'videos', v_page,
    'nextCursor', v_next_cursor,
    'viewerId', v_viewer_id
  );
end;
$$;

revoke all on function public.videos_by_hashtag(text, integer, text, text) from public;
grant execute on function public.videos_by_hashtag(text, integer, text, text) to anon, authenticated, service_role;

-- =============================================================================
-- 6. get_hashtag_detail — related tags must have a publicly visible video
-- =============================================================================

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

  -- Tag-level stats (live, viewer scoped)
  select coalesce(count(v.id), 0), coalesce(sum(v."viewCount"), 0)
  into v_video_count, v_view_count
  from public."Video" v
  join public."VideoHashtag" vh on vh."videoId" = v.id
  where vh."hashtagId" = v_hid
    and v.status = 'PUBLISHED'
    and v."deletedAt" is null
    and public.video_visibility_ok(v, v_viewer_id);

  -- Top creator for this hashtag (most visible videos on this tag)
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

  -- Related by name similarity, restricted to tags that currently carry at
  -- least one visible video (a typo-similar tag with no content is a dead end).
  select coalesce(jsonb_agg(sl.j order by sl.k0 desc, sl.k1 desc), '[]'::jsonb)
  into v_related
  from (
    select
      jsonb_build_object(
        'tag', h2.tag,
        'videoCount', count(v.id),
        'relatedScore', similarity(h2.tag, v_tag)
      ) as j,
      similarity(h2.tag, v_tag) as k0,
      count(v.id) as k1
    from public."Hashtag" h2
    join public."VideoHashtag" vh2 on vh2."hashtagId" = h2.id
    join public."Video" v on v.id = vh2."videoId"
    where h2.id <> v_hid
      and similarity(h2.tag, v_tag) > 0.2
      and v.status = 'PUBLISHED'
      and v."deletedAt" is null
      and public.video_visibility_ok(v, v_viewer_id)
    group by h2.id, h2.tag
    order by similarity(h2.tag, v_tag) desc, count(v.id) desc
    limit 10
  ) sl;

  -- Fallback: co-occurrence on the same visible videos.
  if v_related is null or jsonb_array_length(v_related) = 0 then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'tag', s.tag,
        'videoCount', s.cooccur,
        'relatedScore', 0.0
      )
      order by s.cooccur desc, s.tag asc
    ), '[]'::jsonb)
    into v_related
    from (
      select h3.tag, count(distinct vh3."videoId") as cooccur
      from public."Hashtag" h3
      join public."VideoHashtag" vh3 on vh3."hashtagId" = h3.id
      join public."Video" v on v.id = vh3."videoId"
      where h3.id <> v_hid
        and v.status = 'PUBLISHED'
        and v."deletedAt" is null
        and public.video_visibility_ok(v, v_viewer_id)
        and vh3."videoId" in (
          select vh4."videoId"
          from public."VideoHashtag" vh4
          where vh4."hashtagId" = v_hid
        )
      group by h3.id, h3.tag
      order by count(distinct vh3."videoId") desc, h3.tag asc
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

revoke all on function public.get_hashtag_detail(text) from public;
grant execute on function public.get_hashtag_detail(text) to anon, authenticated, service_role;

-- =============================================================================
-- 7. get_trending_hashtags — live count, '#' tolerant query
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
  v_q text := nullif(btrim(regexp_replace(coalesce(p_query, ''), '^\s*#', '')), '');
  v_viewer_id text;
  v_results jsonb;
begin
  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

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
    select h.id, h.tag, h."createdAt",
           count(v.id) as "videoCount",
           coalesce(sum(v."viewCount"), 0) as views,
           coalesce(avg(v."viewCount"), 0) as avg_views
    from public."Hashtag" h
    join public."VideoHashtag" vh on vh."hashtagId" = h.id
    join public."Video" v on v.id = vh."videoId"
    where v.status = 'PUBLISHED'
      and v."deletedAt" is null
      and public.video_visibility_ok(v, v_viewer_id)
      and (v_q is null or h.tag ilike '%' || v_q || '%' or similarity(h.tag, v_q) > 0.2)
    group by h.id, h.tag, h."createdAt"
    order by (count(v.id) * (coalesce(avg(v."viewCount"), 0) + 1)) desc,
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
-- 8. search_all — strip a leading '#', live hashtag counts
-- =============================================================================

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
  v_q text := regexp_replace(coalesce(p_query, ''), '^\s*#', '');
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
            'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified", 'role', u."role",
            'creatorProfile', case when cp."displayName" is not null then jsonb_build_object('displayName', cp."displayName", 'tagline', cp."tagline", 'categoryId', cp."categoryId") else null end
          ) as x,
          u."createdAt" as o,
          u."id" as k
        from public."User" u
        left join public."CreatorProfile" cp on cp."userId" = u."id"
        where (u."role" in ('CREATOR','ADMIN')
               or (u."role" = 'BRAND'
                   and exists (select 1 from public."CreatorApplication" ca
                               where ca."userId" = u."id" and ca.status = 'APPROVED')))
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
            'id', u."id", 'username', u."username", 'name', u."name", 'image', u."image", 'isVerified', u."isVerified", 'role', u."role",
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
          and (v_skin is null or v_skin = any(coalesce(v."skinTypes", '{}')))
          and (v_concern is null or v_concern = any(coalesce(v."concerns", '{}')))
          and (v_band is null or v."priceBand" = v_band)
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
        select h."id", h."tag",
               count(v."id") as "videoCount",
               coalesce(sum(v."viewCount"), 0) as "views"
        from public."Hashtag" h
        join public."VideoHashtag" vh on vh."hashtagId" = h."id"
        join public."Video" v on v."id" = vh."videoId"
        where v."status" = 'PUBLISHED'
          and v."deletedAt" is null
          and public.video_visibility_ok(v, v_viewer_id)
          and (v_q = '' or h."tag" ilike '%' || v_q || '%' or similarity(h."tag", v_q) > 0.2)
        group by h."id", h."tag"
        order by
          case when v_q <> '' then similarity(h."tag", v_q) end desc nulls last,
          count(v."id") desc,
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

-- =============================================================================
-- 9. get_sitemap_data — expose hashtag pages
-- =============================================================================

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
        AND coalesce(v."audience", 'everyone') = 'everyone'
        AND public.video_visibility_ok(v, NULL)), '[]'::jsonb),
    'creators', COALESCE((SELECT jsonb_agg(jsonb_build_object('username', u."username", 'updatedAt', u."updatedAt"))
      FROM public."User" u
      WHERE coalesce(u."isPrivateAccount", false) = false
        AND EXISTS (SELECT 1 FROM public."CreatorProfile" cp WHERE cp."userId" = u."id")), '[]'::jsonb),
    'brands', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', u."id", 'updatedAt', u."updatedAt"))
      FROM public."User" u
      WHERE coalesce(u."isPrivateAccount", false) = false
        AND EXISTS (SELECT 1 FROM public."BrandProfile" bp WHERE bp."userId" = u."id")), '[]'::jsonb),
    'categories', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c."id", 'createdAt', c."createdAt"))
      FROM public."Category" c), '[]'::jsonb),
    'hashtags', COALESCE((SELECT jsonb_agg(jsonb_build_object('tag', h."tag", 'createdAt', h."createdAt"))
      FROM public."Hashtag" h
      WHERE EXISTS (
        SELECT 1
        FROM public."VideoHashtag" vh
        JOIN public."Video" v ON v."id" = vh."videoId"
        WHERE vh."hashtagId" = h."id"
          AND v."status" = 'PUBLISHED'
          AND v."deletedAt" IS NULL
          AND public.video_visibility_ok(v, NULL)
      )), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

revoke all on function public.get_sitemap_data() from public;
grant execute on function public.get_sitemap_data() to anon, authenticated, service_role;
