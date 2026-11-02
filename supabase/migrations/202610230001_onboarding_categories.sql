-- 202610230001_onboarding_categories.sql
-- Interests screen: users pick up-to-3 live category slugs during onboarding.
-- 1) Add User.preferredCategories
-- 2) Recreate complete_my_onboarding with a 4th optional arg (p_categories text[])
--    that stores ONLY slugs which exist in Category right now (live categories, no
--    hardcoded allowlist), deduped preserving first-occurrence order, capped at 12.
-- 3) Drop the stale 3-arg overload so the 4-arg signature is the only one, re-grant.

alter table public."User"
  add column if not exists "preferredCategories" text[];

create or replace function public.complete_my_onboarding(
  p_profile jsonb default null,
  p_username text default null,
  p_content_preferences jsonb default null,
  p_categories text[] default null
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
begin
  if v_uid is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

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

  return v_at;
end;
$function$;

drop function if exists public.complete_my_onboarding(jsonb, text, jsonb);

revoke all on function public.complete_my_onboarding(jsonb, text, jsonb, text[]) from public;
grant execute on function public.complete_my_onboarding(jsonb, text, jsonb, text[]) to authenticated, service_role;
