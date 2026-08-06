-- Rogue-agent follow-up finding (CRITICAL): publish_video accepted ANY guid with no
-- ownership check, letting an authenticated user publish someone else's Bunny video
-- (or a random guid) under their own account.
--
-- Fix: an UploadSession table binds a server-minted guid to the user who minted it.
-- create-upload mints the Bunny video and records the binding via create_upload_session;
-- publish_video only publishes guids that (user, guid, status='pending') match, then marks used.

create table if not exists public."VideoUpload" (
  "guid" text primary key,
  "userId" uuid not null,
  "status" text not null default 'pending' check ("status" in ('pending','used')),
  "createdAt" timestamptz not null default now()
);

alter table public."VideoUpload" enable row level security;

drop policy if exists "video_upload_insert_own" on public."VideoUpload";
create policy "video_upload_insert_own"
  on public."VideoUpload" for insert to authenticated
  with check ("userId" = auth.uid());

drop policy if exists "video_upload_select_own" on public."VideoUpload";
create policy "video_upload_select_own"
  on public."VideoUpload" for select to authenticated
  using ("userId" = auth.uid());

create or replace function public.create_upload_session(p_guid text)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;
  if p_guid !~ '^[a-zA-Z0-9-]{8,64}$' then
    return false;
  end if;
  begin
    insert into public."VideoUpload" ("guid", "userId")
    values (p_guid, v_uid)
    on conflict ("guid") do nothing;
  exception when others then
    return false;
  end;
  if exists (select 1 from public."VideoUpload" where "guid" = p_guid and "userId" = v_uid) then
    return true;
  end if;
  return false;
end;
$function$;

create or replace function public.publish_video(p_guid text, p_title text, p_description text, p_video_url text, p_thumbnail_url text, p_category_slug text, p_product_title text, p_product_url text, p_product_price text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_category_id text;
  v_video_id text := gen_random_uuid()::text;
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

  update public."VideoUpload" set "status" = 'used' where "guid" = p_guid;

  insert into public."Video"
    ("id","creatorId","title","description","videoUrl","thumbnailUrl","status","contentType","categoryId",
     "viewCount","likeCount","commentCount","shareCount","saveCount","isFeatured","createdAt","updatedAt")
  values
    (v_video_id, v_uid::text, p_title, p_description, p_video_url, p_thumbnail_url, 'PENDING', 'REVIEW', v_category_id,
     0, 0, 0, 0, 0, false, now(), now());

  if p_product_title is not null and length(btrim(p_product_title)) > 0
     and p_product_url is not null and length(btrim(p_product_url)) > 0 then
    insert into public."ProductLink" ("id","videoId","title","url","price","imageUrl","isAffiliate","createdAt")
    values (gen_random_uuid()::text, v_video_id, btrim(p_product_title), btrim(p_product_url),
            nullif(btrim(coalesce(p_product_price,'')), ''), null, false, now());
  end if;

  update public."User" set "videoCount" = coalesce("videoCount",0) + 1, "updatedAt" = now() where "id" = v_uid::text;

  return jsonb_build_object('id', v_video_id);
end;
$function$;
