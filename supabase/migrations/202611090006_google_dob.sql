-- 202611090006 — Google OAuth DOB collection (DPDP under-18 guard)
--
-- Email/password signup collects a date of birth and stores it via
-- sync_my_signup_birth_date (see 202611090003). Google OAuth bypassed that:
-- complete_google_profile only asked for name + username, so User.birthDate
-- stayed NULL and the minor guard in grant_consent never fired for Google
-- accounts. This migration closes the gap:
--   1. complete_google_profile now REQUIRES a birth date (validated 13–119)
--      and optional guardian consent for 13–17, and persists both.
--   2. needs_profile_setup now also returns true for any Google-identity user
--      whose User.birthDate is NULL (existing + new), so the /auth/profile-
--      setup gate collects DOB before the account is usable.
--
-- Apply via Supabase SQL editor. Rollback: restore previous signatures.

-- 1. complete_google_profile with DOB + guardian consent ----------------------
create or replace function public.complete_google_profile(
  p_name text,
  p_username text,
  p_birth_date date,
  p_guardian_consent boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_username text := lower(btrim(p_username));
  v_age interval;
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

  -- Birth date is required (same rule as email signup).
  if p_birth_date is null then
    return jsonb_build_object('ok', false, 'error', 'birth_required');
  end if;
  v_age := age(p_birth_date);
  if v_age < interval '13 years' or v_age >= interval '120 years' then
    return jsonb_build_object('ok', false, 'error', 'birth_under13');
  end if;
  if v_age < interval '18 years' and not coalesce(p_guardian_consent, false) then
    return jsonb_build_object('ok', false, 'error', 'guardian_required');
  end if;

  insert into public."User" (id, email, username, name, role, "isVerified", "isAdmin", "followerCount", "followingCount", "likeCount", "videoCount", "birthDate", "createdAt", "updatedAt", "profileSetupRequired")
  values (v_uid, (select email from auth.users where id = v_uid::uuid), v_username, btrim(p_name), 'USER', false, false, 0, 0, 0, 0, p_birth_date, now(), now(), false)
  on conflict (id) do update
    set username = excluded.username,
        name = excluded.name,
        "birthDate" = coalesce(excluded."birthDate", public."User"."birthDate"),
        "profileSetupRequired" = false,
        "updatedAt" = now();

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.complete_google_profile(text, text, date, boolean) from public;
grant execute on function public.complete_google_profile(text, text, date, boolean) to authenticated;

-- 2. needs_profile_setup: also gate Google users without a birth date ----------
create or replace function public.needs_profile_setup()
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce((
    select
      u."profileSetupRequired"
      or (
        exists (
          select 1 from auth.identities i
          where i.user_id = auth.uid()::uuid and i.provider = 'google'
        )
        and u."birthDate" is null
      )
    from public."User" u
    where u.id = auth.uid()::text
  ), false);
$function$;

revoke all on function public.needs_profile_setup() from public;
grant execute on function public.needs_profile_setup() to authenticated;
