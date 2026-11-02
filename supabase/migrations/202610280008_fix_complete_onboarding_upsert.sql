-- Fix complete_my_onboarding to UPSERT (create) a User row when it doesn't
-- exist yet. The previous body raised "Unauthorized" on UPDATE ... WHERE id =
-- v_uid when no row existed, which silently blocked Google OAuth users whose
-- handle_new_user trigger hadn't fired (or failed). They authenticated fine but
-- had no profile row, so getCurrentUser() returned null -> redirect to /login.

-- This migration runs AFTER 202610230001 (which added p_categories as the 4th
-- arg). It appends p_auth_meta as the 5th arg and adds the INSERT-when-missing
-- path. The UPDATE path is unchanged for existing 4-arg callers.

-- Add the preferredCategories column (idempotent — 20261023 may have already added it).
alter table public."User"
  add column if not exists "preferredCategories" text[];

create or replace function public.complete_my_onboarding(
  p_profile jsonb default null,
  p_username text default null,
  p_content_preferences jsonb default null,
  p_categories text[] default null,
  p_auth_meta jsonb default null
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
  v_categories text[];
  v_email text;
  v_name text;
  v_avatar text;
  v_existing boolean;
  v_base_username text;
  v_final_username text;
  v_attempt int;
begin
  if v_uid is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  -- Validate and filter categories (same logic as the 4-arg version).
  if p_categories is not null then
    with kept as (
      select s, min(ord) as ord
      from unnest(p_categories) with ordinality as t(s, ord)
      where s is not null
        and s ~ '^[a-z0-9][a-z0-9-]{0,63}$'
        and exists (select 1 from public."Category" c where c."slug" = s)
      group by s
    )
    select coalesce(array_agg(s order by ord), '{}')
      into v_categories
      from (select s, ord from kept order by ord limit 12) capped;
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
  end if;

  -- Check if the row exists; if not, INSERT it using p_auth_meta.
  select true into v_existing from public."User" where "id" = v_uid;

  if not v_existing then
    -- Extract email/name/avatar from p_auth_meta jsonb (if provided).
    v_email := p_auth_meta->>'email';
    v_name := p_auth_meta->>'name';
    if v_name is null then
      v_name := p_auth_meta->>'full_name';
    end if;
    v_avatar := p_auth_meta->>'avatar_url';

    -- Generate a username if none provided (mirror of handle_new_user logic).
    if v_username is null then
      v_base_username := lower(regexp_replace(coalesce(v_email, ''), '@.*$', ''));
      v_base_username := lower(regexp_replace(v_base_username, '[^a-z0-9_]', '', 'g'));
      if v_base_username = '' or lower(v_base_username) = any(ARRAY[
        'admin', 'administrator', 'support', 'help', 'moderator', 'mod',
        'getnayi', 'shristy', 'official', 'team', 'staff', 'system',
        'root', 'superuser', 'api', 'feed', 'upload', 'search', 'settings',
        'profile', 'discover', 'trending', 'login', 'register',
        'signup', 'signin', 'logout', 'about', 'terms', 'privacy', 'contact',
        'creator', 'brand', 'video', 'videos', 'user', 'users', 'report',
        'notifications', 'saved', 'messages', 'shop', 'store', 'cart'
      ]) then
        v_base_username := 'user';
      end if;
      v_final_username := v_base_username;
      v_attempt := 0;
      while exists(select 1 from public."User" where lower("username") = lower(v_final_username)) loop
        v_attempt := v_attempt + 1;
        v_final_username := v_base_username || v_attempt::text;
        exit when v_attempt > 100;
      end loop;
      v_username := v_final_username;
    end if;

    insert into public."User" (
      "id",
      "email",
      "username",
      "name",
      "image",
      "role",
      "isVerified",
      "isAdmin",
      "followerCount",
      "followingCount",
      "likeCount",
      "videoCount",
      "onboardingCompletedAt",
      "onboardingStep",
      "createdAt",
      "updatedAt"
    ) values (
      v_uid,
      v_email,
      v_username,
      v_name,
      v_avatar,
      'USER',
      false,
      false,
      0,
      0,
      0,
      0,
      v_at,
      'DONE',
      v_at,
      v_at
    );
  else
    -- Row exists -- UPDATE as before.
    if v_username is not null then
      update public."User"
         set "username" = v_username
       where "id" = v_uid;
    end if;

    update public."User"
       set "onboardingCompletedAt" = coalesce("onboardingCompletedAt", v_at),
           "onboardingStep" = 'DONE',
           "beautyProfile" = coalesce(p_profile, "beautyProfile"),
           "contentPreferences" = coalesce(p_content_preferences, "contentPreferences"),
           "preferredCategories" = coalesce(v_categories, "preferredCategories"),
           "updatedAt" = now()
     where "id" = v_uid;

    if not found then
      raise exception 'Unauthorized' using errcode = 'P0001';
    end if;
  end if;

  return v_at;
end;
$function$;

-- Drop the stale 4-arg overload, grant the new 5-arg version.
drop function if exists public.complete_my_onboarding(jsonb, text, jsonb, text[]);
revoke all on function public.complete_my_onboarding(jsonb, text, jsonb, text[], jsonb) from public;
grant execute on function public.complete_my_onboarding(jsonb, text, jsonb, text[], jsonb) to authenticated, service_role;
