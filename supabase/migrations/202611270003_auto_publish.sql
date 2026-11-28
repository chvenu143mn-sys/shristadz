-- 202611270003_auto_publish.sql
--
-- Phase 3: the publisher.
--
-- Adds the provenance columns and their partial indexes, the only
-- post-encode decision point (try_auto_publish), the eight-argument webhook
-- function with the seven-argument one kept as a delegating wrapper, and the
-- publish_video body that records the transcode and caption fingerprints.
--
-- Hand-applied via SQL editor / MCP. NOT safe for ORM schema-sync tooling.

-- ---------------------------------------------------------------------------
-- 1. Provenance columns and indexes
-- ---------------------------------------------------------------------------
alter table public."Video" add column if not exists "autoPublishedAt" timestamptz;
alter table public."Video" add column if not exists "autoPublishSample" boolean not null default false;
alter table public."Video" add column if not exists "reuploadMatch" boolean not null default false;

-- The chronological createdAt desc form would not serve the queue's
-- riskScore desc, createdAt asc, id asc cursor, so these carry that order.
create index if not exists "Video_auto_published_idx"
  on public."Video" ("riskScore" desc, "createdAt" asc, id asc)
  where "autoPublishedAt" is not null;

create index if not exists "Video_auto_sample_idx"
  on public."Video" ("riskScore" desc, "createdAt" asc, id asc)
  where "autoPublishSample" = true and "autoPublishedAt" is not null;

create index if not exists "Video_reupload_match_idx"
  on public."Video" ("riskScore" desc, "createdAt" asc, id asc)
  where "reuploadMatch" = true;

-- Serves the webhook's equality branch. The legacy leading-wildcard
-- like '%guid%' fallback still scans, exactly as today.
create index if not exists "Video_bunny_guid_idx"
  on public."Video" ("bunny_guid")
  where "bunny_guid" is not null;

-- ---------------------------------------------------------------------------
-- 2. try_auto_publish(text) — the only PENDING -> PUBLISHED flip
-- ---------------------------------------------------------------------------
create or replace function public.try_auto_publish(p_video_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public','pg_temp'
as $$
declare
  v_status text;
  v_creator text;
  v_transcoded timestamptz;
  v_decision text;
  v_asset text;
  v_caption text;
  v_cover text;
  v_role text;
  v_flag text;
  v_match text;
  v_live int := 0;
  v_updated int := 0;
  v_sampled boolean := false;
begin
  -- An unhandled error here would abort apply_bunny_transcode_event and make
  -- Bunny retry the same event forever.
  begin
    select status, "creatorId", "transcodeFinishedAt", "moderationDecision",
           "assetFingerprint", "captionFingerprint", "coverFingerprint"
      into v_status, v_creator, v_transcoded, v_decision,
           v_asset, v_caption, v_cover
      from public."Video"
     where id = p_video_id
     for update;

    if not found or v_status is distinct from 'PENDING' then
      return jsonb_build_object('published', false, 'reason', 'NOT_PENDING');
    end if;

    if v_transcoded is null then
      return jsonb_build_object('published', false, 'reason', 'NOT_TRANSCODED');
    end if;

    -- Re-upload match runs before the flag check, so a match reaches a human
    -- even when auto-publish is off. It returns immediately so the update can
    -- never be rolled back by a later step.
    if v_creator is not null then
      select r.id into v_match
        from public."Video" r
       where r."creatorId" = v_creator
         and r.status = 'REMOVED'
         and r.id <> p_video_id
         and (
           (v_asset is not null and r."assetFingerprint" = v_asset)
           or (
             v_caption is not null and v_cover is not null
             and r."captionFingerprint" = v_caption
             and r."coverFingerprint" = v_cover
           )
         )
       limit 1;

      if v_match is not null then
        update public."Video"
           set status = 'FLAGGED',
               "moderationDecision" = 'AUTO_HELD',
               "reuploadMatch" = true,
               "moderationReasons" = array_append(
                 coalesce("moderationReasons", '{}'),
                 'reupload_match'
               )
         where id = p_video_id;

        return jsonb_build_object('published', false, 'reason', 'REUPLOAD_MATCH');
      end if;
    end if;

    if v_decision is distinct from 'AUTO_PASS' then
      return jsonb_build_object('published', false, 'reason', 'RISK_NOT_PASSED');
    end if;

    select value into v_flag
      from public."AppSetting"
     where key = 'auto_publish_enabled'
     limit 1;

    if coalesce(v_flag, '') <> 'true' then
      return jsonb_build_object('published', false, 'reason', 'AUTO_PUBLISH_OFF');
    end if;

    if v_creator is null or not public.creator_auto_publish_eligible(v_creator) then
      return jsonb_build_object('published', false, 'reason', 'INELIGIBLE');
    end if;

    select role into v_role from public."User" where id = v_creator;

    if v_role = 'SUSPENDED' then
      return jsonb_build_object('published', false, 'reason', 'SUSPENDED');
    end if;

    select count(*) into v_live
      from public."CreatorStrike"
     where "creatorId" = v_creator
       and "createdAt" > now() - interval '90 days';

    if exists (
      select 1 from public."CreatorUploadHold" h
       where h."creatorId" = v_creator
         and h."endsAt" > now()
         and (h.source = 'ADMIN' or v_live >= 3)
    ) then
      return jsonb_build_object('published', false, 'reason', 'UPLOAD_HOLD');
    end if;

    update public."Video" v
       set status = 'PUBLISHED',
           "autoPublishedAt" = now(),
           "autoPublishSample" = (
             (select count(*) from public."Video" p
               where p."creatorId" = v."creatorId"
                 and p."autoPublishedAt" is not null
                 and p.id <> v.id) < 3
             or abs(hashtext(v.id) % 10) = 0
           )
     where v.id = p_video_id and v.status = 'PENDING';

    get diagnostics v_updated = row_count;

    select "autoPublishSample" into v_sampled
      from public."Video"
     where id = p_video_id;

    return jsonb_build_object(
      'published', v_updated = 1,
      'reason', case when v_updated = 1 then null else 'RACED' end,
      'sampled', coalesce(v_sampled, false)
    );
  exception when others then
    return jsonb_build_object('published', false, 'reason', 'INTERNAL');
  end;
end;
$$;

revoke all on function public.try_auto_publish(text) from public, anon, authenticated;
grant execute on function public.try_auto_publish(text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. apply_bunny_transcode_event — eight arguments
-- ---------------------------------------------------------------------------
create or replace function public.apply_bunny_transcode_event(
  p_rpc_secret text,
  p_guid text,
  p_fingerprint text,
  p_payload jsonb,
  p_error_message text,
  p_resolved boolean,
  p_broken boolean,
  p_asset_fingerprint text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_owner uuid;
  v_video_id text;
begin
  if p_rpc_secret is null or length(p_rpc_secret) < 16 then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  select sha256 into v_hash from public.bunny_webhook_secrets where name = 'bunny-webhook';
  if v_hash is null then
    raise exception 'webhook secret is not configured' using errcode = '42501';
  end if;
  if encode(extensions.digest(p_rpc_secret, 'sha256'), 'hex') <> v_hash then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_guid is null or p_fingerprint is null then
    raise exception 'invalid event' using errcode = '22023';
  end if;

  begin
    insert into public.webhook_events (source, payload, fingerprint, error_message, resolved)
    values ('bunny', p_payload, p_fingerprint, p_error_message, p_resolved);
  exception when unique_violation then
    return jsonb_build_object('journaled', false, 'reason', 'duplicate');
  end;

  -- Compensation runs only for a definitively broken asset, and only on the
  -- delivery that actually created the journal row.
  if p_broken then
    update public."Video"
       set status = 'REMOVED'
     where status = 'PENDING'
       and "videoUrl" like '%' || p_guid || '%';

    select "userId" into v_owner from public."VideoUpload" where guid = p_guid limit 1;
    if v_owner is not null then
      perform public.release_video_upload(v_owner);
      insert into public."Notification" ("id", "userId", "type", "title", "body")
      values (
        gen_random_uuid(),
        v_owner,
        'MODERATION',
        'Video processing failed',
        'Your video could not be processed. Your upload slot was refunded - please try uploading again.'
      );
    end if;
  end if;

  -- A finished delivery records when the encode finished and, when the
  -- fingerprint was computable, its content identity. A delivery with no
  -- playable duration arrives with p_resolved false, so nothing is written and
  -- the publisher's second check refuses it.
  if p_resolved
     and coalesce(p_payload->>'Status', '') ~ '^[0-9]+$'
     and (p_payload->>'Status')::int in (3,4) then
    update public."VideoUpload"
       set "transcodeFinishedAt" = now(),
           "assetFingerprint" = coalesce(p_asset_fingerprint, "assetFingerprint")
     where guid = p_guid;

    update public."Video"
       set "transcodeFinishedAt" = now(),
           "assetFingerprint" = coalesce(p_asset_fingerprint, "assetFingerprint")
     where "bunny_guid" = p_guid
    returning id into v_video_id;

    if v_video_id is null then
      update public."Video"
         set "transcodeFinishedAt" = now(),
             "assetFingerprint" = coalesce(p_asset_fingerprint, "assetFingerprint")
       where "videoUrl" like '%' || p_guid || '%'
         and "bunny_guid" is null
      returning id into v_video_id;
    end if;

    if v_video_id is not null then
      perform public.try_auto_publish(v_video_id);
    end if;
  end if;

  return jsonb_build_object('journaled', true, 'compensated', p_broken);
end;
$$;

revoke all on function public.apply_bunny_transcode_event(text,text,text,jsonb,text,boolean,boolean,text) from public;
grant execute on function public.apply_bunny_transcode_event(text,text,text,jsonb,text,boolean,boolean,text) to anon, authenticated;

-- The seven-argument definition survives as a delegating wrapper so an older
-- deployment keeps working for the whole deploy window and a code rollback has
-- a callable definition without any SQL step. Dropped by a Phase 3 follow-up
-- once no deployment older than the new webhook route remains live.
create or replace function public.apply_bunny_transcode_event(
  p_rpc_secret text,
  p_guid text,
  p_fingerprint text,
  p_payload jsonb,
  p_error_message text,
  p_resolved boolean,
  p_broken boolean
) returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select public.apply_bunny_transcode_event(
    p_rpc_secret => p_rpc_secret,
    p_guid => p_guid,
    p_fingerprint => p_fingerprint,
    p_payload => p_payload,
    p_error_message => p_error_message,
    p_resolved => p_resolved,
    p_broken => p_broken,
    p_asset_fingerprint => null
  );
$$;

revoke all on function public.apply_bunny_transcode_event(text,text,text,jsonb,text,boolean,boolean) from public;
grant execute on function public.apply_bunny_transcode_event(text,text,text,jsonb,text,boolean,boolean) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. publish_video — same signature and grants, body records the fingerprints
-- ---------------------------------------------------------------------------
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
  v_transcode_finished timestamptz;
  v_asset_fingerprint text;
  v_caption_fp text;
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

  -- Read the transcode provenance before the session is consumed, so the read
  -- is order-independent.
  select "transcodeFinishedAt", "assetFingerprint"
    into v_transcode_finished, v_asset_fingerprint
    from public."VideoUpload"
   where "guid" = p_guid and "userId" = v_uid and "status" = 'pending';

  v_caption_fp := encode(
    extensions.digest(
      regexp_replace(lower(btrim(coalesce(p_title, ''))), '\s+', ' ', 'g'),
      'sha256'
    ),
    'hex'
  );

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
     "skinTypes","concerns","priceBand","audience","captionUrl","createdAt","updatedAt",
     "transcodeFinishedAt","assetFingerprint","captionFingerprint")
  values
    (v_video_id, v_uid::text, p_title, p_description, p_video_url, p_thumbnail_url,
     'PENDING', v_content_type, v_category_id,
     0, 0, 0, 0, 0, false, v_disclosure,
     coalesce(p_skin_types, '{}'), coalesce(p_concerns, '{}'), v_price_band, v_audience, v_caption_url,
     now(), now(),
     v_transcode_finished, v_asset_fingerprint, v_caption_fp);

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
    'id', v_video_id
  );
end;
$function$;

revoke all on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, jsonb, text, text, text[], timestamp with time zone) from public;
grant execute on function public.publish_video(text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, text, text, text[], text[], text, jsonb, text, text, text[], timestamp with time zone) to authenticated, service_role;

/*
-- ---------------------------------------------------------------------------
-- Restore block: the previous publish_video body, verbatim from
-- 202611250004_fix_publish_video_scheduled_at.sql. Intentionally commented
-- out. The seven-argument webhook function needs no restore block: it survives
-- as the delegating wrapper above.
-- ---------------------------------------------------------------------------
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
     "skinTypes","concerns","priceBand","audience","captionUrl","createdAt","updatedAt")
  values
    (v_video_id, v_uid::text, p_title, p_description, p_video_url, p_thumbnail_url,
     'PENDING', v_content_type, v_category_id,
     0, 0, 0, 0, 0, false, v_disclosure,
     coalesce(p_skin_types, '{}'), coalesce(p_concerns, '{}'), v_price_band, v_audience, v_caption_url,
     now(), now());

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
    'id', v_video_id
  );
end;
$function$;
*/

-- Rollback:
--   run the publish_video restore block above, then
--   drop function public.apply_bunny_transcode_event(text,text,text,jsonb,text,boolean,boolean,text);
--   drop function public.try_auto_publish(text);
--   drop index public."Video_bunny_guid_idx";
--   drop index public."Video_reupload_match_idx";
--   drop index public."Video_auto_sample_idx";
--   drop index public."Video_auto_published_idx";
--   alter table public."Video" drop column "reuploadMatch";
--   alter table public."Video" drop column "autoPublishSample";
--   alter table public."Video" drop column "autoPublishedAt";
