-- 202611090002_google_profile_setup.sql
-- Goal: new Google-authenticated users must choose their OWN Getnayi name &
-- username. handle_new_user currently auto-finalizes a profile (Google name +
-- email-derived username), which the product explicitly rejects.
--
-- Strategy (no data migration of existing accounts):
--   1. Add User.profileSetupRequired (default false — existing users unaffected).
--   2. handle_new_user: flag profileSetupRequired=true when the new auth user
--      was created via Google (auth.identities provider).
--   3. New RPCs:
--        needs_profile_setup() -> bool
--        complete_google_profile(p_name text, p_username text) -> jsonb
--      The web callback redirects NEW Google users to /auth/profile-setup until
--      they complete it; existing users (flag false) go straight through.
--
-- Apply via Supabase SQL editor / supabase MCP. Hand-applied; NOT for
-- prisma db push. Rollback: drop RPCs + column; re-apply 202609260001
-- handle_new_user.

alter table public."User"
  add column if not exists "profileSetupRequired" boolean not null default false;

create or replace function public.handle_new_user()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  base_username text;
  final_username text;
  attempt int;
  from_google boolean;
begin
  if exists (select 1 from public."User" where id = new.id::text) then
    return new;
  end if;

  -- Detect Google from USER METADATA, not auth.identities: the
  -- AFTER INSERT trigger on auth.users fires BEFORE the identity row exists
  -- (verified: identity.created_at > user.created_at), so a lookup there is
  -- always empty at trigger time and Google users would never be flagged.
  -- Google populates raw_user_meta_data.provider = 'google' / iss =
  -- accounts.google.com at user creation.
  from_google := coalesce(new.raw_user_meta_data->>'provider', '') = 'google'
    or coalesce(new.raw_user_meta_data->>'iss', '') like '%accounts.google.com%';

  base_username := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-z0-9_]', '', 'g'));
  if base_username = '' then
    base_username := 'user';
  end if;

  final_username := base_username;
  attempt := 0;
  while exists (select 1 from public."User" where username = final_username)
     or lower(final_username) in
        ('admin','administrator','support','staff','moderator','mod','official','getnayi','shristy',
         'system','bot','root','superuser','settings','login','signup','register','signin','logout',
         'upload','search','feed','discover','trending','saved','profile','edit','api','about','terms',
         'privacy','help','contact','brand','creators','creator','category','categories','video','videos',
         'user','users','account','verify','verified','team','security','report','notifications',
         'notification','messages','message','shop','store','cart','checkout','payment','billing',
         'premium','pro','enterprise','status','home','explore','following','followers','follow','like',
         'likes','share','sharing','download','downloads') loop
    attempt := attempt + 1;
    final_username := base_username || attempt::text;
    if attempt > 100 then
      exit;
    end if;
  end loop;

  begin
    insert into public."User"
      (id, email, username, name, image, role, "isVerified", "isAdmin", "followerCount", "followingCount", "likeCount", "videoCount", "createdAt", "updatedAt", "profileSetupRequired")
    values
      (new.id::text, new.email, final_username,
       coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', base_username),
       new.raw_user_meta_data->>'avatar_url',
       'USER',
       false, false, 0, 0, 0, 0, now(), now(), from_google);
  exception
    when others then null;
  end;

  return new;
end;
$function$;

create or replace function public.needs_profile_setup()
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(min("profileSetupRequired"), false)
  from public."User"
  where id = auth.uid()::text;
$function$;

create or replace function public.complete_google_profile(p_name text, p_username text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_username text := lower(btrim(p_username));
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;
  if btrim(p_name) = '' then
    return jsonb_build_object('ok', false, 'error', 'name_required');
  end if;
  if v_username !~ '^[a-z0-9_]{3,30}$' then
    return jsonb_build_object('ok', false, 'error', 'username_pattern');
  end if;
  if exists (
    select 1 from public."User" u
    where u.username = v_username and u.id <> v_uid
  ) then
    return jsonb_build_object('ok', false, 'error', 'username_taken');
  end if;

  insert into public."User" (id, email, username, name, role, "isVerified", "isAdmin", "followerCount", "followingCount", "likeCount", "videoCount", "createdAt", "updatedAt", "profileSetupRequired")
  values (v_uid, (select email from auth.users where id = v_uid::uuid), v_username, btrim(p_name), 'USER', false, false, 0, 0, 0, 0, now(), now(), false)
  on conflict (id) do update
    set username = excluded.username,
        name = excluded.name,
        "profileSetupRequired" = false,
        "updatedAt" = now();

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.needs_profile_setup() from public;
grant execute on function public.needs_profile_setup() to authenticated;

revoke all on function public.complete_google_profile(text, text) from public;
grant execute on function public.complete_google_profile(text, text) to authenticated;
