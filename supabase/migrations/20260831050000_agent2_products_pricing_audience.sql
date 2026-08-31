-- 20260831050000_agent2_products_pricing_audience.sql
-- Agent 2 (upload/product/commerce) consolidated migration.
--
-- 1. ProductLink: mrp + discountPercent (computed) + coupon code/label.
-- 2. Video."audience": per-video audience ('everyone' | 'followers') composing
--    with the account-level "videoVisibility" (most restrictive wins).
-- 3. video_visibility_ok: honor per-video audience.
-- 4. publish_video: optional p_audience param; products JSON may carry
--    mrp/discountPercent/couponCode/couponLabel (backward compatible).
-- 5. get_product_detail: FIX — enforce video_visibility_ok (followers-only
--    products were reachable via direct URL) + expose new fields.
-- 6. get_feed_videos: re-apply Part 7 (202608200004) correct definition — the
--    live function had regressed (no visibility/deletedAt/block filter) — and
--    add MRP/discount/coupon to the product payload.
-- 7. get_video_detail / search_all: add new product fields.

-- =============================================================================
-- 1. Columns
-- =============================================================================

alter table public."ProductLink"
  add column if not exists "mrp" numeric,
  add column if not exists "discountPercent" numeric,
  add column if not exists "couponCode" text,
  add column if not exists "couponLabel" text;

alter table public."Video"
  add column if not exists "audience" text not null default 'everyone';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'Video_audience_check'
  ) then
    alter table public."Video"
      add constraint "Video_audience_check" check ("audience" in ('everyone','followers'));
  end if;
end $$;

-- =============================================================================
-- 2. video_visibility_ok — per-video audience composition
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
                WHEN 'everyone'  THEN
                  -- per-video audience narrows account-level 'everyone'
                  coalesce(p_video."audience", 'everyone') = 'everyone'
                    OR (coalesce(p_viewer_id, '') <> '' AND EXISTS (
                      SELECT 1 FROM public."Follow" f
                      WHERE f."followerId" = p_viewer_id AND f."followingId" = p_video."creatorId"
                    ))
                WHEN 'followers' THEN coalesce(p_viewer_id, '') <> '' AND EXISTS (
                  SELECT 1 FROM public."Follow" f
                  WHERE f."followerId" = p_viewer_id AND f."followingId" = p_video."creatorId"
                )
                ELSE FALSE
              END
    )
$function$;

REVOKE ALL ON FUNCTION public.video_visibility_ok(public."Video", text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.video_visibility_ok(public."Video", text) FROM anon;
GRANT EXECUTE ON FUNCTION public.video_visibility_ok(public."Video", text) TO authenticated, service_role;

-- =============================================================================
-- 3. publish_video v4 — optional p_audience + mrp/coupon in products JSON
-- =============================================================================

drop function if exists public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text);
drop function if exists public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, text);
drop function if exists public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, jsonb);

create or replace function public.publish_video(
  p_guid text,
  p_title text,
  p_description text,
  p_video_url text,
  p_thumbnail_url text,
  p_category_slug text,
  p_product_title text default null,
  p_product_url text default null,
  p_product_price text default null,
  p_product_description text default null,
  p_product_image_url text default null,
  p_is_affiliate boolean default false,
  p_disclosure text default null,
  p_good_for text default null,
  p_skip_if text default null,
  p_store_name text default null,
  p_url_checked boolean default false,
  p_product_real_image_url text default null,
  p_content_type text default 'REVIEW',
  p_skin_types text[] default '{}',
  p_concerns text[] default '{}',
  p_price_band text default null,
  p_products jsonb default null,
  p_audience text default 'everyone'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_category_id text;
  v_video_id text := gen_random_uuid()::text;
  v_disclosure text := nullif(btrim(coalesce(p_disclosure, '')), '');
  v_content_type text := nullif(btrim(coalesce(p_content_type, '')), '');
  v_price_band text := nullif(btrim(coalesce(p_price_band, '')), '');
  v_audience text := coalesce(nullif(btrim(coalesce(p_audience, '')), ''), 'everyone');
  v_products jsonb := p_products;
  prod jsonb;
  v_title text;
  v_url text;
  v_price text;
  v_mrp text;
  v_desc text;
  v_img text;
  v_real_img text;
  v_good text;
  v_skip text;
  v_variant text;
  v_quantity text;
  v_store text;
  v_coupon_code text;
  v_coupon_label text;
  v_is_aff boolean;
  v_url_checked boolean;
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;

  if v_audience not in ('everyone','followers') then
    v_audience := 'everyone';
  end if;

  if not exists (
    select 1 from public."VideoUpload"
    where "guid" = p_guid and "userId" = v_uid and "status" = 'pending'
  ) then
    raise exception 'Upload session not found';
  end if;

  select "id" into v_category_id from public."Category" where "slug" = p_category_slug;
  if v_category_id is null then
    raise exception 'Unknown category';
  end if;

  if v_disclosure is not null
     and v_disclosure not in ('SELF_PURCHASED','AFFILIATE','PAID_PARTNERSHIP') then
    raise exception 'Invalid disclosure';
  end if;

  if v_content_type is null
     or v_content_type not in ('REVIEW','DUPE','HAUL','GRWM','TUTORIAL','DEMO') then
    v_content_type := 'REVIEW';
  end if;

  if v_price_band is not null
     and v_price_band not in ('UNDER_300','UNDER_500','UNDER_1000','UNDER_2000','ABOVE_2000') then
    v_price_band := null;
  end if;

  update public."VideoUpload" set "status" = 'used' where "guid" = p_guid;

  insert into public."Video"
    ("id","creatorId","title","description","videoUrl","thumbnailUrl","status","contentType","categoryId",
     "viewCount","likeCount","commentCount","shareCount","saveCount","isFeatured","disclosure",
     "skinTypes","concerns","priceBand","audience","createdAt","updatedAt")
  values
    (v_video_id, v_uid::text, p_title, p_description, p_video_url, p_thumbnail_url, 'PENDING', v_content_type, v_category_id,
     0, 0, 0, 0, 0, false, v_disclosure,
     coalesce(p_skin_types, '{}'), coalesce(p_concerns, '{}'), v_price_band, v_audience, now(), now());

  if v_products is not null and jsonb_typeof(v_products) = 'array' and jsonb_array_length(v_products) > 0 then
    for prod in select * from jsonb_array_elements(v_products)
    loop
      v_title := nullif(btrim(coalesce(prod->>'title','')), '');
      v_url := nullif(btrim(coalesce(prod->>'url','')), '');
      if v_title is null or v_url is null then continue; end if;
      v_price := nullif(btrim(coalesce(prod->>'price','')), '');
      v_mrp := nullif(btrim(coalesce(prod->>'mrp','')), '');
      v_desc := nullif(btrim(coalesce(prod->>'description','')), '');
      v_img := nullif(btrim(coalesce(prod->>'imageUrl','')), '');
      v_real_img := nullif(btrim(coalesce(prod->>'realImageUrl','')), '');
      v_good := nullif(btrim(coalesce(prod->>'goodFor','')), '');
      v_skip := nullif(btrim(coalesce(prod->>'skipIf','')), '');
      v_variant := nullif(btrim(coalesce(prod->>'variant','')), '');
      v_quantity := nullif(btrim(coalesce(prod->>'quantity','')), '');
      v_store := nullif(btrim(coalesce(prod->>'storeName','')), '');
      v_coupon_code := nullif(btrim(coalesce(prod->>'couponCode','')), '');
      v_coupon_label := nullif(btrim(coalesce(prod->>'couponLabel','')), '');
      v_is_aff := coalesce((prod->>'isAffiliate')::boolean, false);
      v_url_checked := coalesce((prod->>'urlChecked')::boolean, false);
      insert into public."ProductLink"
        ("id","videoId","title","url","price","mrp","discountPercent","couponCode","couponLabel",
         "description","imageUrl","realImageUrl","isAffiliate",
         "goodFor","skipIf","storeName","urlCheckedAt","variant","quantity","createdAt")
      values
        (gen_random_uuid()::text, v_video_id, v_title, v_url,
         case when v_price ~ '^[0-9]+(\.[0-9]{1,2})?$' then v_price::numeric else null end,
         case when v_mrp ~ '^[0-9]+(\.[0-9]{1,2})?$' then v_mrp::numeric else null end,
         case
           when v_mrp ~ '^[0-9]+(\.[0-9]{1,2})?$' and v_price ~ '^[0-9]+(\.[0-9]{1,2})?$'
             and v_mrp::numeric > 0 and v_price::numeric < v_mrp::numeric
           then round(((v_mrp::numeric - v_price::numeric) / v_mrp::numeric * 100))::int::numeric
           else null
         end,
         left(v_coupon_code, 40),
         left(v_coupon_label, 120),
         v_desc, v_img, v_real_img, v_is_aff, v_good, v_skip, v_store,
         case when v_url_checked then now() else null end,
         v_variant, v_quantity, now());
    end loop;
  elsif p_product_title is not null and length(btrim(p_product_title)) > 0
     and p_product_url is not null and length(btrim(p_product_url)) > 0 then
    insert into public."ProductLink"
      ("id","videoId","title","url","price","description","imageUrl","realImageUrl","isAffiliate",
       "goodFor","skipIf","storeName","urlCheckedAt","variant","quantity","createdAt")
    values
      (gen_random_uuid()::text, v_video_id, btrim(p_product_title), btrim(p_product_url),
       case when nullif(btrim(coalesce(p_product_price,'')), '') ~ '^[0-9]+(\.[0-9]{1,2})?$' then nullif(btrim(coalesce(p_product_price,'')), '')::numeric else null end,
       nullif(btrim(coalesce(p_product_description,'')), ''),
       nullif(btrim(coalesce(p_product_image_url,'')), ''),
       nullif(btrim(coalesce(p_product_real_image_url,'')), ''),
       coalesce(p_is_affiliate, false),
       nullif(btrim(coalesce(p_good_for,'')), ''),
       nullif(btrim(coalesce(p_skip_if,'')), ''),
       nullif(btrim(coalesce(p_store_name,'')), ''),
       case when p_url_checked then now() else null end,
       null, null, now());
  end if;

  update public."User" set "videoCount" = coalesce("videoCount",0) + 1, "updatedAt" = now() where "id" = v_uid::text;

  return jsonb_build_object('id', v_video_id);
end;
$function$;

revoke all on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, text, jsonb, text) from public;
grant execute on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, text, jsonb, text) to authenticated, service_role;

-- =============================================================================
-- 4. get_product_detail — visibility FIX + new fields
-- =============================================================================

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

-- =============================================================================
-- 5. get_feed_videos — re-apply Part 7 + new product fields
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
        'mrp', p."mrp",
        'discountPercent', p."discountPercent",
        'couponCode', p."couponCode",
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

revoke all on function public.() from public;
grant execute on function public.() to anon, authenticated, service_role;

-- =============================================================================
-- 6. get_video_detail — add new product fields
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

revoke all on function public.() from public;
grant execute on function public.() to anon, authenticated, service_role;

-- =============================================================================
-- 7. search_all product payload — add new fields.
--    Preserves the live 9-param signature (beauty filters from 202608230004);
--    only the products jsonb payload gains mrp/discountPercent/couponCode.
-- =============================================================================

create or replace function public.search_all(
  p_query text default ''::text,
  p_type text default 'all'::text,
  p_category_id text default null::text,
  p_limit integer default 20,
  p_cursor timestamp with time zone default null::timestamp with time zone,
  p_skin_type text default null::text,
  p_concern text default null::text,
  p_price_band text default null::text,
  p_content_type text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_q_unaccent text := nullif(unaccent(coalesce(v_q, '')), '');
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
        and (v_q is null or (
          unaccent(v."title") ilike '%' || v_q_unaccent || '%'
          or unaccent(v."description") ilike '%' || v_q_unaccent || '%'
        ))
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
        and (v_q is null or (
          unaccent(u."username") ilike '%' || v_q_unaccent || '%'
          or unaccent(u."name") ilike '%' || v_q_unaccent || '%'
          or unaccent(coalesce(cp."displayName",'')) ilike '%' || v_q_unaccent || '%'
        ))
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
        and (v_q is null or (
          unaccent(u."username") ilike '%' || v_q_unaccent || '%'
          or unaccent(u."name") ilike '%' || v_q_unaccent || '%'
          or unaccent(coalesce(bp."brandName",'')) ilike '%' || v_q_unaccent || '%'
        ))
        and (p_cursor is null or u."createdAt" < p_cursor)
      limit v_limit
    ));
  end if;

  if p_type in ('all','products') then
    v_results := jsonb_set(v_results, '{products}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', p."id", 'videoId', p."videoId", 'title', p."title", 'url', p."url", 'price', p."price",
          'mrp', p."mrp", 'discountPercent', p."discountPercent", 'couponCode', p."couponCode",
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
        and (v_q is null or unaccent(p."title") ilike '%' || v_q_unaccent || '%')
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
      where v_q is null or unaccent(c."name") ilike '%' || v_q_unaccent || '%'
      limit v_limit
    ));
  end if;

  return v_results;
end;
$function$;

revoke all on function public.() from public;
grant execute on function public.() to anon, authenticated, service_role;
