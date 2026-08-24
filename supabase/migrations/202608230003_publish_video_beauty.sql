-- publish_video v3: adds beauty attributes (skinTypes, concerns, priceBand) and
-- caller-controlled contentType (war-room Parts 9/24 doubt-based filters).
-- Replaces both prior overloads with a single unambiguous signature.

drop function if exists public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean);
drop function if exists public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text);

create or replace function public.publish_video(
  p_guid text,
  p_title text,
  p_description text,
  p_video_url text,
  p_thumbnail_url text,
  p_category_slug text,
  p_product_title text,
  p_product_url text,
  p_product_price text,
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
  p_price_band text default null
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
begin
  if v_uid is null then
    raise exception 'Unauthorized';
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
     "skinTypes","concerns","priceBand","createdAt","updatedAt")
  values
    (v_video_id, v_uid::text, p_title, p_description, p_video_url, p_thumbnail_url, 'PENDING', v_content_type, v_category_id,
     0, 0, 0, 0, 0, false, v_disclosure,
     coalesce(p_skin_types, '{}'), coalesce(p_concerns, '{}'), v_price_band, now(), now());

  if p_product_title is not null and length(btrim(p_product_title)) > 0
     and p_product_url is not null and length(btrim(p_product_url)) > 0 then
    insert into public."ProductLink"
      ("id","videoId","title","url","price","description","imageUrl","realImageUrl","isAffiliate",
       "goodFor","skipIf","storeName","urlCheckedAt","createdAt")
    values
      (gen_random_uuid()::text, v_video_id, btrim(p_product_title), btrim(p_product_url),
       nullif(btrim(coalesce(p_product_price,'')), ''),
       nullif(btrim(coalesce(p_product_description,'')), ''),
       nullif(btrim(coalesce(p_product_image_url,'')), ''),
       nullif(btrim(coalesce(p_product_real_image_url,'')), ''),
       coalesce(p_is_affiliate, false),
       nullif(btrim(coalesce(p_good_for,'')), ''),
       nullif(btrim(coalesce(p_skip_if,'')), ''),
       nullif(btrim(coalesce(p_store_name,'')), ''),
       case when p_url_checked then now() else null end,
       now());
  end if;

  update public."User" set "videoCount" = coalesce("videoCount",0) + 1, "updatedAt" = now() where "id" = v_uid::text;

  return jsonb_build_object('id', v_video_id);
end;
$function$;

revoke all on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text) from public;
grant execute on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text) to authenticated, service_role;
