-- Extend publish_video with p_hashtags parameter (2026-09-25)
--
-- Adds an optional p_hashtags text[] parameter to publish_video.
-- The hashtags are assigned to the video via assign_tags_to_video after
-- the video row is created.
-- Apply via Supabase SQL editor / supabase MCP.

-- Drop the old signature (25 params + caption_url = 26 params)
drop function if exists public.publish_video(
  text, text, text, text, text, text, text, text, text, text, text,
  boolean, text, text, text, text, boolean, text, text, text[], text[],
  text, jsonb, text, text
);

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
  p_audience text default 'everyone',
  p_caption_url text default null,
  p_hashtags text[] default null
)
returns jsonb
language plpgsql
security definer
as $function$
declare
  v_video_id text;
  v_category_id text;
  v_audience text;
  v_disclosure text;
  v_content_type text;
  v_price_band text;
  v_products jsonb;
  v_prod jsonb;
  v_consumed int;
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
begin
  v_video_id := gen_random_uuid()::text;

  -- validate guid/session ownership
  if not exists (
    select 1 from public."VideoUpload"
    where "guid" = p_guid and "userId" = auth.uid()::text and "status" = 'pending'
  ) then
    raise exception 'Upload session not found';
  end if;

  if p_title is null or length(btrim(p_title)) = 0 then
    raise exception 'Title is required';
  end if;

  v_category_id := null;
  select "id" into v_category_id from public."Category" where "slug" = p_category_slug;
  if v_category_id is null then
    raise exception 'Unknown category';
  end if;

  v_audience := coalesce(p_audience, 'everyone');
  if v_audience not in ('everyone', 'followers') then
    v_audience := 'everyone';
  end if;

  v_disclosure := nullif(btrim(coalesce(p_disclosure, '')), '');
  if v_disclosure is not null and v_disclosure not in ('SELF_PURCHASED', 'AFFILIATE', 'PAID_PARTNERSHIP') then
    raise exception 'Invalid disclosure';
  end if;

  v_content_type := nullif(btrim(coalesce(p_content_type, '')), '');
  if v_content_type is null or v_content_type not in ('REVIEW', 'DUPE', 'HAUL', 'GRWM', 'TUTORIAL', 'DEMO') then
    v_content_type := 'REVIEW';
  end if;

  v_price_band := nullif(btrim(coalesce(p_price_band, '')), '');
  if v_price_band is not null and v_price_band not in ('UNDER_300', 'UNDER_500', 'UNDER_1000', 'UNDER_2000', 'ABOVE_2000') then
    v_price_band := null;
  end if;

  -- consume the session
  update public."VideoUpload" set "status" = 'used'
    where "guid" = p_guid and "userId" = auth.uid()::text and "status" = 'pending';
  get diagnostics v_consumed = row_count;
  if coalesce(v_consumed, 0) = 0 then
    raise exception 'Upload session not found';
  end if;

  insert into public."Video"
    ("id", "creatorId", "title", "description", "videoUrl", "thumbnailUrl", "status", "contentType", "categoryId",
     "viewCount", "likeCount", "commentCount", "shareCount", "saveCount", "isFeatured", "disclosure",
     "skinTypes", "concerns", "priceBand", "audience", "captionUrl", "createdAt", "updatedAt")
  values
    (v_video_id, auth.uid()::text, p_title, p_description, p_video_url, p_thumbnail_url, 'PENDING', v_content_type, v_category_id,
     0, 0, 0, 0, 0, false, v_disclosure,
     coalesce(p_skin_types, '{}'), coalesce(p_concerns, '{}'), v_price_band, v_audience,
     nullif(btrim(coalesce(p_caption_url, '')), ''), now(), now());

  -- insert products
  if p_products is not null and jsonb_typeof(p_products) = 'array' and jsonb_array_length(p_products) > 0 then
    for v_prod in select * from jsonb_array_elements(p_products)
    loop
      v_title := nullif(btrim(coalesce(v_prod->>'title', '')), '');
      v_url := nullif(btrim(coalesce(v_prod->>'url', '')), '');
      if v_title is null or v_url is null then
        continue;
      end if;
      v_price := nullif(btrim(coalesce(v_prod->>'price', '')), '');
      v_mrp := nullif(btrim(coalesce(v_prod->>'mrp', '')), '');
      v_desc := nullif(btrim(coalesce(v_prod->>'description', '')), '');
      v_img := nullif(btrim(coalesce(v_prod->>'imageUrl', '')), '');
      v_real_img := nullif(btrim(coalesce(v_prod->>'realImageUrl', '')), '');
      v_good := nullif(btrim(coalesce(v_prod->>'goodFor', '')), '');
      v_skip := nullif(btrim(coalesce(v_prod->>'skipIf', '')), '');
      v_variant := nullif(btrim(coalesce(v_prod->>'variant', '')), '');
      v_quantity := nullif(btrim(coalesce(v_prod->>'quantity', '')), '');
      v_store := nullif(btrim(coalesce(v_prod->>'storeName', '')), '');
      v_coupon_code := nullif(btrim(coalesce(v_prod->>'couponCode', '')), '');
      v_coupon_label := nullif(btrim(coalesce(v_prod->>'couponLabel', '')), '');
      v_is_aff := coalesce((v_prod->>'isAffiliate')::boolean, false);
      v_url_checked := coalesce((v_prod->>'urlChecked')::boolean, false);

      insert into public."ProductLink"
        ("id", "videoId", "title", "url", "price", "mrp", "discountPercent", "couponCode", "couponLabel",
         "description", "imageUrl", "realImageUrl", "isAffiliate",
         "goodFor", "skipIf", "storeName", "urlCheckedAt", "variant", "quantity", "createdAt")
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
      ("id", "videoId", "title", "url", "price", "description", "imageUrl", "realImageUrl", "isAffiliate",
       "goodFor", "skipIf", "storeName", "urlCheckedAt", "variant", "quantity", "createdAt")
    values
      (gen_random_uuid()::text, v_video_id, btrim(p_product_title), btrim(p_product_url),
       case when nullif(btrim(coalesce(p_product_price, '')), '') ~ '^[0-9]+(\.[0-9]{1,2})?$'
         then nullif(btrim(coalesce(p_product_price, '')), '')::numeric else null end,
       nullif(btrim(coalesce(p_product_description, '')), ''),
       nullif(btrim(coalesce(p_product_image_url, '')), ''),
       nullif(btrim(coalesce(p_product_real_image_url, '')), ''),
       coalesce(p_is_affiliate, false),
       nullif(btrim(coalesce(p_good_for, '')), ''),
       nullif(btrim(coalesce(p_skip_if, '')), ''),
       nullif(btrim(coalesce(p_store_name, '')), ''),
       case when p_url_checked then now() else null end,
       null, null, now());
  end if;

  -- assign hashtags
  if p_hashtags is not null and array_length(p_hashtags, 1) > 0 then
    -- Clean up any existing tags for this video first (idempotent)
    delete from public."VideoHashtag" where "videoId" = v_video_id;

    for v_tag in
      select distinct lower(trim(both '#' from unnest(p_hashtags)))
      where trim(both '#' from unnest(p_hashtags)) !~ '^\s*$'
    loop
      if length(v_tag) > 100 then
        continue;
      end if;

      -- Upsert hashtag
      insert into public."Hashtag"("tag", "videoCount")
      values (v_tag, 1)
      on conflict (lower("tag"))
      do update set "videoCount" = "Hashtag"."videoCount" + 1
      where lower("Hashtag"."tag") = v_tag
      returning "id" into v_prod;

      -- Insert join if not already present
      insert into public."VideoHashtag"("videoId", "hashtagId")
      values (v_video_id, v_prod::uuid)
      on conflict do nothing;
    end loop;
  end if;

  update public."User" set "videoCount" = coalesce("videoCount", 0) + 1, "updatedAt" = now() where "id" = auth.uid()::text;

  return jsonb_build_object('id', v_video_id);
end;
$function$;

revoke all on function public.publish_video(
  text, text, text, text, text, text, text, text, text, text, text,
  boolean, text, text, text, text, boolean, text, text, text[], text[],
  text, jsonb, text, text, text[]
) from public;
grant execute on function public.publish_video(
  text, text, text, text, text, text, text, text, text, text, text,
  boolean, text, text, text, text, boolean, text, text, text[], text[],
  text, jsonb, text, text, text[]
) to authenticated, service_role;
