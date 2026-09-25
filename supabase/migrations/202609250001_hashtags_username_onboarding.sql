-- Hashtag system + username uniqueness + onboarding enforcement (2026-09-25)
--
-- Adds:
--   1. Hashtag + VideoHashtag tables for persistent hashtag storage
--   2. assign_tags_to_video RPC for idempotent tag association
--   3. videos_by_hashtag RPC for hashtag content pages
--   4. UNIQUE constraint on User.username (after dedup)
--   5. contentPreferences jsonb column on User
--   6. Updates complete_my_onboarding to accept username + content prefs
--   7. Add 'username' to set_my_onboarding_step whitelist
--   8. Resets onboardingCompletedAt for users without a proper username
--
-- Safe to re-run: every function is dropped by NAME first (all overloads), so
-- return-type and argument-list changes never collide with a previous version.

-- =============================================================================
-- 1. Hashtag tables
-- =============================================================================

create table if not exists public."Hashtag" (
  id uuid primary key default gen_random_uuid(),
  tag text not null,
  "videoCount" integer not null default 0,
  "createdAt" timestamp with time zone not null default now()
);

create unique index if not exists "Hashtag_tag_unique" on public."Hashtag"(lower("tag"));

-- public."Video"."id" is TEXT (not uuid) — the FK column must be text too.
create table if not exists public."VideoHashtag" (
  "videoId" text references public."Video"("id") on delete cascade,
  "hashtagId" uuid references public."Hashtag"("id") on delete cascade,
  "createdAt" timestamp with time zone not null default now(),
  primary key ("videoId", "hashtagId")
);

create index if not exists "VideoHashtag_hashtagId_idx" on public."VideoHashtag"("hashtagId");

-- =============================================================================
-- 2. assign_tags_to_video RPC
-- =============================================================================

create or replace function public.assign_tags_to_video(p_video_id text, p_tags text[])
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tag text;
  v_hashtag_id uuid;
begin
  -- Clean up any existing tags for this video first (idempotent)
  delete from public."VideoHashtag" where "videoId" = p_video_id;

  if p_tags is null then
    return;
  end if;

  for v_tag in
    select distinct lower(trim(both '#' from u.tag))
    from unnest(p_tags) as u(tag)
    where trim(both '#' from u.tag) !~ '^\s*$'
  loop
    if length(v_tag) > 100 then
      continue; -- skip overly long tags
    end if;

    -- Upsert hashtag
    insert into public."Hashtag"("tag", "videoCount")
    values (v_tag, 1)
    on conflict (lower("tag"))
    do update set "videoCount" = "Hashtag"."videoCount" + 1
    returning "id" into v_hashtag_id;

    -- Insert join if not already present
    insert into public."VideoHashtag"("videoId", "hashtagId")
    values (p_video_id, v_hashtag_id)
    on conflict do nothing;
  end loop;
end;
$function$;

revoke all on function public.assign_tags_to_video(text, text[]) from public;
grant execute on function public.assign_tags_to_video(text, text[]) to authenticated, service_role;

-- =============================================================================
-- 3. videos_by_hashtag RPC
-- =============================================================================

create or replace function public.videos_by_hashtag(
  p_tag text,
  p_limit integer default 20,
  p_cursor timestamp with time zone default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tag text := lower(trim(both '#' from coalesce(p_tag, '')));
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_viewer_id text;
  v_hashtag_id uuid;
  v_result jsonb;
begin
  begin
    v_viewer_id := auth.uid()::text;
  exception when others then
    v_viewer_id := null;
  end;

  if v_tag = '' then
    return jsonb_build_object('videos', '[]'::jsonb, 'nextCursor', null, 'viewerId', v_viewer_id);
  end if;

  select h."id" into v_hashtag_id
  from public."Hashtag" h
  where lower(h."tag") = v_tag
  limit 1;

  if v_hashtag_id is null then
    return jsonb_build_object('videos', '[]'::jsonb, 'nextCursor', null, 'viewerId', v_viewer_id);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v."id",
    'title', v."title",
    'description', v."description",
    'videoUrl', v."videoUrl",
    'thumbnailUrl', v."thumbnailUrl",
    'duration', v."duration",
    'status', v."status",
    'contentType', v."contentType",
    'categoryId', v."categoryId",
    'skinTypes', coalesce(v."skinTypes", '{}'),
    'concerns', coalesce(v."concerns", '{}'),
    'priceBand', v."priceBand",
    'viewCount', v."viewCount",
    'likeCount', coalesce(v."likeCount", 0),
    'commentCount', coalesce(v."commentCount", 0),
    'saveCount', coalesce(v."saveCount", 0),
    'isLiked', exists (
      select 1 from public."Like" l where l."videoId" = v."id" and l."userId" = v_viewer_id
    ),
    'isSaved', exists (
      select 1 from public."Save" s where s."videoId" = v."id" and s."userId" = v_viewer_id
    ),
    'createdAt', v."createdAt",
    'creator', jsonb_build_object(
      'id', u."id",
      'username', u."username",
      'name', u."name",
      'image', u."image",
      'isVerified', u."isVerified",
      'displayName', cp."displayName"
    ),
    'category', case when c."id" is null then null
      else jsonb_build_object('slug', c."slug", 'name', c."name") end
  ) order by v."createdAt" desc), '[]'::jsonb)
  into v_result
  from public."Video" v
  join public."VideoHashtag" vh on vh."videoId" = v."id" and vh."hashtagId" = v_hashtag_id
  join public."User" u on u."id" = v."creatorId"
  left join public."CreatorProfile" cp on cp."userId" = u."id"
  left join public."Category" c on c."id" = v."categoryId"
  where v."status" = 'PUBLISHED'
    and v."deletedAt" is null
    and (v_viewer_id is null or not exists (
      select 1 from public."Block" b
      where (b."blockerId" = v_viewer_id and b."blockedId" = u."id")
         or (b."blockerId" = u."id" and b."blockedId" = v_viewer_id)
    ))
    and (p_cursor is null or v."createdAt" < p_cursor)
  limit v_limit + 1;

  if v_result is null then
    v_result := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'videos', coalesce((select jsonb_agg(j) from jsonb_array_elements(v_result) j limit v_limit), '[]'::jsonb),
    'nextCursor', case when jsonb_array_length(v_result) > v_limit
      then (
        select concat(j->>'createdAt', '|', j->>'id')
        from jsonb_array_elements(v_result) j
        order by (j->>'createdAt') desc, (j->>'id') desc
        limit 1 offset v_limit - 1
      )
      else null end,
    'viewerId', v_viewer_id
  );
end;
$function$;

revoke all on function public.videos_by_hashtag(text, integer, timestamp with time zone) from public;
grant execute on function public.videos_by_hashtag(text, integer, timestamp with time zone) to anon, authenticated, service_role;

-- =============================================================================
-- 3b. check_username_available RPC
-- =============================================================================

create or replace function public.check_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select not exists (
    select 1 from public."User"
    where lower("username") = lower(trim(both '#' from p_username))
    and "username" is not null and "username" != ''
    -- A user's own username is available to them (existing users are reset
    -- through onboarding and must be able to keep the handle they already have).
    and "id" <> coalesce(auth.uid()::text, '')
  );
$function$;

revoke all on function public.check_username_available(text) from public;
grant execute on function public.check_username_available(text) to authenticated, anon, service_role;

-- =============================================================================
-- 4. Username unique constraint (after dedup)
-- =============================================================================

-- Clean up duplicate usernames: keep the first by createdAt, null out the rest.
with dups as (
  select "id",
         row_number() over (partition by lower(coalesce("username", '')) order by "createdAt" asc) as rn
  from public."User"
  where "username" is not null and "username" != ''
)
update public."User" u
set "username" = null
from dups
where dups."id" = u."id" and dups.rn > 1;

-- Partial unique index: NULLs are allowed (multiple users with no username).
create unique index if not exists "User_username_unique" on public."User"(lower("username"))
where "username" is not null;

-- =============================================================================
-- 5. contentPreferences column
-- =============================================================================

alter table public."User"
  add column if not exists "contentPreferences" jsonb;

comment on column public."User"."contentPreferences" is
  'Content-type preferences collected during onboarding (e.g. ["REVIEW","GRWM","HAUL"]). Used for feed ranking.';

-- =============================================================================
-- 6. Drop every existing overload by name so return-type / arg changes are safe
-- =============================================================================

do $$
declare
  r record;
begin
  -- get_my_flow_state() gains a column -> return type changes -> must drop.
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'get_my_flow_state'
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;

  -- complete_my_onboarding() changes arity -> drop all old overloads.
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'complete_my_onboarding'
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;
end $$;

-- =============================================================================
-- 7. Recreate get_my_flow_state (with contentPreferences)
-- =============================================================================

create function public.get_my_flow_state()
returns table(
  "userId" text,
  email text,
  username text,
  name text,
  image text,
  role text,
  "isAdmin" boolean,
  "isVerified" boolean,
  "onboardingCompletedAt" timestamp with time zone,
  "onboardingStep" text,
  "beautyProfile" jsonb,
  "contentPreferences" jsonb,
  plan text,
  "planStatus" text,
  "planRenewsAt" timestamp with time zone,
  "applicationStatus" text,
  "creatorProfileComplete" boolean
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    u."id",
    u."email",
    u."username",
    u."name",
    u."image",
    u."role",
    u."isAdmin",
    u."isVerified",
    u."onboardingCompletedAt",
    u."onboardingStep",
    u."beautyProfile",
    u."contentPreferences",
    u."plan",
    u."planStatus",
    u."planRenewsAt",
    ca."status",
    (cp."id" is not null
      and coalesce(btrim(cp."displayName"), '') <> ''
      and cp."categoryId" is not null)
  from public."User" u
  left join lateral (
    select c."status"
      from public."CreatorApplication" c
     where c."userId" = u."id"
     order by c."createdAt" desc
     limit 1
  ) ca on true
  left join public."CreatorProfile" cp on cp."userId" = u."id"
  where u."id" = auth.uid()::text
$function$;

revoke all on function public.get_my_flow_state() from public;
grant execute on function public.get_my_flow_state() to authenticated, service_role;

-- =============================================================================
-- 8. Recreate complete_my_onboarding (username + content preferences)
-- =============================================================================

create function public.complete_my_onboarding(
  p_profile jsonb default null,
  p_username text default null,
  p_content_preferences jsonb default null
)
returns timestamp with time zone
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_at timestamp with time zone := now();
  v_username text;
begin
  if v_uid is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  v_username := nullif(btrim(coalesce(p_username, '')), '');

  if v_username is not null then
    -- Format: lowercase letters, numbers, underscores, 3-30 chars
    if v_username !~ '^[a-z0-9_]{3,30}$' then
      raise exception 'Username must be 3-30 characters, lowercase letters/numbers/underscores only' using errcode = 'P0001';
    end if;

    -- Reserved list (mirror of src/lib/validate.ts)
    if lower(v_username) = any(ARRAY[
      'admin', 'administrator', 'support', 'help', 'moderator', 'mod',
      'getnayi', 'shristy', 'official', 'team', 'staff', 'system',
      'root', 'superuser', 'api', 'feed', 'upload', 'search', 'settings',
      'profile', 'discover', 'trending', 'login', 'register',
      'signup', 'signin', 'logout', 'about', 'terms', 'privacy', 'contact',
      'creator', 'brand', 'video', 'videos', 'user', 'users', 'report',
      'notifications', 'saved', 'messages', 'shop', 'store', 'cart'
    ]) then
      raise exception 'That username is reserved' using errcode = 'P0001';
    end if;

    if exists(select 1 from public."User" where lower("username") = v_username and "id" != v_uid) then
      raise exception 'Username already taken' using errcode = 'P0001';
    end if;

    update public."User"
       set "username" = v_username
     where "id" = v_uid;
  end if;

  update public."User"
     set "onboardingCompletedAt" = coalesce("onboardingCompletedAt", v_at),
         "onboardingStep" = 'DONE',
         "beautyProfile" = coalesce(p_profile, "beautyProfile"),
         "contentPreferences" = coalesce(p_content_preferences, "contentPreferences"),
         "updatedAt" = now()
   where "id" = v_uid;

  if not found then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  return v_at;
end;
$function$;

revoke all on function public.complete_my_onboarding(jsonb, text, jsonb) from public;
grant execute on function public.complete_my_onboarding(jsonb, text, jsonb) to authenticated, service_role;

-- =============================================================================
-- 9. Add 'username' to the set_my_onboarding_step whitelist
-- =============================================================================

create or replace function public.set_my_onboarding_step(p_step text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;
  if p_step is null or p_step not in ('welcome', 'interests', 'username', 'creator-intent', 'DONE') then
    raise exception 'Invalid onboarding step' using errcode = 'P0001';
  end if;

  -- Never downgrade a finished onboarding back to in-progress.
  update public."User"
     set "onboardingStep" = p_step,
         "updatedAt" = now()
   where "id" = v_uid
     and "onboardingCompletedAt" is null;
end;
$function$;

revoke all on function public.set_my_onboarding_step(text) from public;
grant execute on function public.set_my_onboarding_step(text) to authenticated, service_role;

-- =============================================================================
-- 10. Reset onboardingCompletedAt for every existing user
-- =============================================================================

-- Onboarding is mandatory for ALL users. The 2026-09-23 migration grandfathered
-- every pre-existing account (onboardingCompletedAt = createdAt), which let
-- them bypass the new required steps (content preferences + username). Reset
-- them so everyone goes through onboarding.
--
-- Exclusions:
--   * admins — must never be locked out of the panel by an unfinished flow
--   * soft-deleted accounts — purged, must not be resurrected into onboarding
--
-- Re-running is idempotent: already-reset rows have onboardingCompletedAt = null
-- and no longer match.

update public."User"
   set "onboardingCompletedAt" = null,
       "onboardingStep" = 'welcome'
 where "onboardingCompletedAt" is not null
   and coalesce("isAdmin", false) = false
   and coalesce("accountStatus", 'ACTIVE') <> 'DELETED';
