-- Add scheduledAt to Video table for scheduled posts feature
-- Posts with scheduledAt set are stored as 'PENDING' but hidden from feed until scheduled time
-- A background job (future cron) will flip status to PUBLISHED at the scheduled time

-- 1. Add scheduledAt column to Video table
ALTER TABLE public."Video" ADD COLUMN IF NOT EXISTS "scheduledAt" timestamp with time zone;

-- 2. Index for the background job to find due scheduled posts
CREATE INDEX IF NOT EXISTS "idx_video_scheduled_due"
  ON public."Video" ("scheduledAt")
  WHERE "scheduledAt" IS NOT NULL AND "status" = 'PENDING';

-- 3. Extend publish_video with p_scheduled_at parameter
--
-- The parameter list changes, so CREATE OR REPLACE creates a NEW overload
-- instead of replacing the existing one. Two overloads make PostgREST unable
-- to choose a candidate when a caller omits defaulted params (PGRST203), so
-- the superseded signature is dropped first. Argument types, in order:
DROP FUNCTION IF EXISTS public.publish_video(
  text, text, text, text, text, text, text, text, text, text, text,
  boolean, text, text, text, text, boolean, text, text,
  text[], text[], text, jsonb, text, text, text[]
);
CREATE OR REPLACE FUNCTION public.publish_video(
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
  p_audience text default 'everyone',
  p_caption_url text default null,
  p_hashtags text[] default null,
  p_scheduled_at timestamp with time zone default null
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
  v_caption_url text := nullif(btrim(coalesce(p_caption_url, '')), '');
  v_products jsonb := p_products;
  v_consumed int;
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
  v_tag text;
  v_hashtag_id uuid;
  v_scheduled_at timestamp with time zone := p_scheduled_at;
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

  -- H3-11: re-verify the session is still pending inside the consume UPDATE so
  -- a concurrent second publish cannot reuse the same session (0 rows -> abort).
  update public."VideoUpload" set "status" = 'used'
   where "guid" = p_guid and "userId" = v_uid and "status" = 'pending';
  get diagnostics v_consumed = row_count;
  if coalesce(v_consumed, 0) = 0 then
    raise exception 'Upload session not found';
  end if;

  insert into public."Video"
    ("id","creatorId","title","description","videoUrl","thumbnailUrl","status","contentType","categoryId",
     "viewCount","likeCount","commentCount","shareCount","saveCount","isFeatured","disclosure",
     "skinTypes","concerns","priceBand","audience","captionUrl","createdAt","updatedAt","scheduledAt")
  values
    (v_video_id, v_uid::text, p_title, p_description, p_video_url, p_thumbnail_url,
     'PENDING', v_content_type, v_category_id,
     0, 0, 0, 0, 0, false, v_disclosure,
     coalesce(p_skin_types, '{}'), coalesce(p_concerns, '{}'), v_price_band, v_audience, v_caption_url,
     now(), now(), v_scheduled_at);

  -- Assign hashtags (idempotent): normalize the incoming labels, upsert the
  -- tag row, link it to this video.
  if p_hashtags is not null and array_length(p_hashtags, 1) > 0 then
    delete from public."VideoHashtag" where "videoId" = v_video_id;

    for v_tag in
      select distinct lower(trim(both '#' from u.tag))
      from unnest(p_hashtags) as u(tag)
      where trim(both '#' from u.tag) !~ '^\s*$'
    loop
      if length(v_tag) > 100 then
        continue;
      end if;

      insert into public."Hashtag"("tag", "videoCount")
      values (v_tag, 1)
      on conflict (lower("tag"))
      do update set "videoCount" = "Hashtag"."videoCount" + 1
      returning "id" into v_hashtag_id;

      insert into public."VideoHashtag"("videoId", "hashtagId")
      values (v_video_id, v_hashtag_id)
      on conflict do nothing;
    end loop;
  end if;

  -- Product handling (same as v4 — multi-product JSON path)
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

  return jsonb_build_object(
    'id', v_video_id,
    'scheduledAt', v_scheduled_at
  );
end;
$function$;

revoke all on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, jsonb, text, text, text[], timestamp with time zone) from public;
grant execute on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, jsonb, text, text, text[], timestamp with time zone) to authenticated, service_role;