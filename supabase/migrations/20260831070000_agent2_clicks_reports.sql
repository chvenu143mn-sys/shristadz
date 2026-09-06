-- 20260831070000_agent2_clicks_reports.sql
-- Agent 2: product link click counting + report target columns.
--
-- 1. ProductLink."clickCount": authoritative per-link open counter used as the
--    trust signal on feed + product pages.
-- 2. record_product_click: SECURITY DEFINER increment; also bumps the linked
--    catalog Product.clickCount when the link is cataloged.
-- 3. Report target columns: the /api/reports route + ReportSheet UIs already
--    accept commentId/profileId/creatorId/messageId, but the table lacked the
--    columns, so every comment/profile/creator/message report failed with 500
--    ("Failed to submit report"). Columns are added; nothing else changes.
-- 4. Read RPC payloads expose clickCount on product objects.

alter table public."ProductLink"
  add column if not exists "clickCount" integer not null default 0;

alter table public."Report"
  add column if not exists "commentId" text,
  add column if not exists "profileId" text,
  add column if not exists "creatorId" text,
  add column if not exists "messageId" text;

-- The /api/reports route inserts without timestamps; give the columns DB
-- defaults so raw inserts (app + admin + scripts) never 500 on NOT NULL.
alter table public."Report"
  alter column "createdAt" set default now(),
  alter column "updatedAt" set default now();

create or replace function public.record_product_click(p_product_id text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_catalog_id text;
begin
  update public."ProductLink" pl
    set "clickCount" = coalesce(pl."clickCount", 0) + 1
    where pl."id" = p_product_id
    returning pl."productId" into v_catalog_id;

  if v_catalog_id is not null then
    update public."Product" c
      set "clickCount" = coalesce(c."clickCount", 0) + 1
      where c."id" = v_catalog_id;
  end if;
end;
$function$;

revoke all on function public.record_product_click(text) from public;
grant execute on function public.record_product_click(text) to anon, authenticated, service_role;

-- Expose clickCount on every product payload that feeds a UI surface.
create or replace function public.get_feed_videos(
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

create or replace function public.get_product_detail(p_product_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_viewer_id text := auth.uid()::text;
  v_result jsonb;
begin
  select jsonb_build_object(
    'product', jsonb_build_object(
      'id', pl.id,
      'title', pl.title,
      'url', pl.url,
      'price', pl.price,
      'mrp', pl."mrp",
      'discountPercent', pl."discountPercent",
      'couponCode', pl."couponCode",
      'couponLabel', pl."couponLabel",
      'clickCount', coalesce(pl."clickCount", 0),
      'imageUrl', pl."imageUrl",
      'realImageUrl', pl."realImageUrl",
      'description', pl.description,
      'isAffiliate', coalesce(pl."isAffiliate", false),
      'storeName', pl."storeName",
      'goodFor', pl."goodFor",
      'skipIf', pl."skipIf",
      'variant', pl."variant",
      'quantity', pl."quantity",
      'urlCheckedAt', pl."urlCheckedAt",
      'videoId', pl."videoId"
    ),
    'video', (
      select jsonb_build_object(
        'id', v.id,
        'title', v.title,
        'thumbnailUrl', v."thumbnailUrl",
        'duration', v.duration,
        'viewCount', coalesce(v."viewCount", 0),
        'likeCount', coalesce(v."likeCount", 0),
        'commentCount', coalesce(v."commentCount", 0),
        'disclosure', v.disclosure,
        'category', c.name
      ) from public."Video" v join public."Category" c on c.id = v."categoryId"
      where v.id = pl."videoId"
    ),
    'creator', (
      select jsonb_build_object(
        'id', u.id,
        'username', u.username,
        'displayName', u.name,
        'image', u.image,
        'isVerified', u."isVerified",
        'followerCount', u."followerCount"
      ) from public."Video" v join public."User" u on u.id = v."creatorId"
      where v.id = pl."videoId"
    ),
    'siblings', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'title', s.title,
          'url', s.url,
          'price', s.price,
          'mrp', s."mrp",
          'discountPercent', s."discountPercent",
          'couponCode', s."couponCode",
          'clickCount', coalesce(s."clickCount", 0),
          'imageUrl', s."imageUrl",
          'realImageUrl', s."realImageUrl",
          'description', s.description,
          'isAffiliate', coalesce(s."isAffiliate", false),
          'storeName', s."storeName",
          'goodFor', s."goodFor",
          'skipIf', s."skipIf",
          'variant', s."variant",
          'quantity', s."quantity",
          'videoId', s."videoId"
        ) order by s."createdAt"), '[]'::jsonb)
      from public."ProductLink" s where s."videoId" = pl."videoId"
    )
  )
  into v_result
  from public."ProductLink" pl
  where pl.id = p_product_id
    and exists (
      select 1 from public."Video" v
      where v.id = pl."videoId"
        and public.video_visibility_ok(v, v_viewer_id)
    );
  return v_result;
end;
$function$;

revoke all on function public.get_product_detail(text) from public;
grant execute on function public.get_product_detail(text) to anon, authenticated, service_role;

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
    'disclosure', v."disclosure",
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
        'price', p."price", 'mrp', p."mrp", 'discountPercent', p."discountPercent",
        'couponCode', p."couponCode",
        'clickCount', coalesce(p."clickCount", 0),
        'imageUrl', p."imageUrl", 'realImageUrl', p."realImageUrl", 'isAffiliate', p."isAffiliate"))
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

revoke all on function public.get_video_detail(text) from public;
grant execute on function public.get_video_detail(text) to anon, authenticated, service_role;
