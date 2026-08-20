-- Commerce verdict + disclosure + link-trust columns, then extend the user-facing
-- RPCs (publish_video, get_feed_videos, get_product_detail) so uploads carry a
-- structured verdict and the feed/detail surfaces can render trust labels.
--
-- Apply via Supabase SQL editor / supabase CLI (files under supabase/migrations are
-- applied manually today). These columns must exist BEFORE deploying the app build
-- that calls publish_video with the new p_* parameters, or publishing will fail.
-- NOT safe for `prisma db push` drop prompts: Video/ProductLink columns added here
-- are Prisma-modeled; the RPC rewrites are manual DB objects. get_product_detail is
-- rewritten in-place from its earlier definition; nothing depends on migrating it separately.

-- 1. Verdict + disclosure schema.
alter table public."Video"
  add column if not exists disclosure text
  check (disclosure is null or disclosure = any (array['SELF_PURCHASED','AFFILIATE','PAID_PARTNERSHIP']));

alter table public."ProductLink"
  add column if not exists "goodFor" text,
  add column if not exists "skipIf" text,
  add column if not exists "storeName" text,
  add column if not exists "urlCheckedAt" timestamptz;

-- 2. publish_video: preserve the upload-session guard, add verdict/disclosure/link-trust.
--    Full superset of the previously-applied signature (product description/image/affiliate
--    params already relied on by the app) plus the new commerce params.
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
  p_url_checked boolean default false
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

  update public."VideoUpload" set "status" = 'used' where "guid" = p_guid;

  insert into public."Video"
    ("id","creatorId","title","description","videoUrl","thumbnailUrl","status","contentType","categoryId",
     "viewCount","likeCount","commentCount","shareCount","saveCount","isFeatured","disclosure","createdAt","updatedAt")
  values
    (v_video_id, v_uid::text, p_title, p_description, p_video_url, p_thumbnail_url, 'PENDING', 'REVIEW', v_category_id,
     0, 0, 0, 0, 0, false, v_disclosure, now(), now());

  if p_product_title is not null and length(btrim(p_product_title)) > 0
     and p_product_url is not null and length(btrim(p_product_url)) > 0 then
    insert into public."ProductLink"
      ("id","videoId","title","url","price","description","imageUrl","isAffiliate",
       "goodFor","skipIf","storeName","urlCheckedAt","createdAt")
    values
      (gen_random_uuid()::text, v_video_id, btrim(p_product_title), btrim(p_product_url),
       nullif(btrim(coalesce(p_product_price,'')), ''),
       nullif(btrim(coalesce(p_product_description,'')), ''),
       nullif(btrim(coalesce(p_product_image_url,'')), ''),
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

revoke all on function public.publish_video(
  text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean
) from public;
grant execute on function public.publish_video(
  text, text, text, text, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean
) to authenticated, service_role;

-- Old 12-param publish_video (managed outside the repo) is distinct from the new 17-param
-- signature; CREATE OR REPLACE would leave it behind. Callers pass only named params, so
-- the new function matches either way — drop the stale overload explicitly.
drop function if exists public.publish_video(
  text, text, text, text, text, text, text, text, text, text, text, boolean
);

-- 3. get_feed_videos: expose disclosure, verdict, store, link-trust and isFollowing.
create or replace function public.get_feed_videos(
  p_limit integer default 10,
  p_cursor_ts timestamp with time zone default null,
  p_cursor_id text default null,
  p_creator_id text default null,
  p_category_slug text default null,
  p_creator_ids text[] default null,
  p_viewer_id text default null -- KEEP PARAM but DON'T TRUST IT
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_limit int := greatest(least(coalesce(p_limit, 10), 50), 1);
  v_actual_viewer_id text;
  v_videos jsonb;
begin
  -- CRITICAL: NEVER TRUST P_VIEWER_ID FROM CLIENT. Derive from authenticated session.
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
    and (p_creator_id is null or u."id" = p_creator_id)
    and (p_category_slug is null or c."slug" = p_category_slug)
    and (p_creator_ids is null or u."id" = any(p_creator_ids))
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
$$;

revoke all on function public.get_feed_videos from public;
grant execute on function public.get_feed_videos to anon, authenticated, service_role;

-- 4. get_product_detail: expose disclosure, verdict, store and link-trust on the detail
--    page. The pinned version of this function already shipped; recreate it unconditionally.
--    Products are only visible when their video is PUBLISHED (same gate as before).
create or replace function public.get_product_detail(p_product_id text)
returns jsonb
language sql
security definer
stable
set search_path to 'public', 'pg_temp'
as $$
  select jsonb_build_object(
    'product', jsonb_build_object(
      'id', pl.id,
      'title', pl.title,
      'url', pl.url,
      'price', pl.price,
      'imageUrl', pl."imageUrl",
      'description', pl.description,
      'isAffiliate', coalesce(pl."isAffiliate", false),
      'storeName', pl."storeName",
      'goodFor', pl."goodFor",
      'skipIf', pl."skipIf",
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
          'imageUrl', s."imageUrl",
          'isAffiliate', coalesce(s."isAffiliate", false),
          'videoId', s."videoId"
        ) order by s."createdAt"), '[]'::jsonb)
      from public."ProductLink" s where s."videoId" = pl."videoId"
    )
  )
  from public."ProductLink" pl
  where pl.id = p_product_id
    and exists (select 1 from public."Video" v
                where v.id = pl."videoId" and v.status = 'PUBLISHED');
$$;

revoke all on function public.get_product_detail(text) from public;
grant execute on function public.get_product_detail(text) to anon, authenticated, service_role;
