-- 202611090003 — India (DPDP Act, 2023) age gate + right surfaces.
--
-- DPDP Act s.9 defines a "child" as anyone under 18 and requires verifiable
-- parental consent for processing their data. Getnayi collects a date of
-- birth at signup: under-13 is blocked entirely, 13–17 must confirm a
-- guardian has reviewed the policies and consents, and analytics/session
-- replay are hard-disabled for anyone under 18 (isMinor).
--
-- This migration only adds the storage and RPC layer. The UI/signup rules
-- live in the app (src/app/(auth)/signup, consent provider, settings).

-- 1. Birth date column on User.
alter table public."User"
  add column if not exists "birthDate" date;

-- 2. Best-effort RPC that copies the birth date out of the auth JWT's
-- user_metadata (set by the signup server action) into the User row. It is
-- called after signup (immediate-session path) and from the auth callback
-- after email confirmation, so both paths persist the same value. It only
-- writes when the row has none (idempotent) and refuses dates that would
-- make the user under 13 or implausibly old (>120).
create or replace function public.sync_my_signup_birth_date()
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_birth date;
  v_age interval;
begin
  if v_uid is null then
    return false;
  end if;

  v_birth := nullif(btrim(coalesce(
    auth.jwt() -> 'user_metadata' ->> 'birthDate', ''
  )), '')::date;

  if v_birth is null then
    return false;
  end if;

  v_age := age(v_birth);
  -- Reject <13 (DPDP child guard + COPPA floor) and impossible ages.
  if v_age < interval '13 years' or v_age >= interval '120 years' then
    return false;
  end if;

  update public."User"
     set "birthDate" = v_birth,
         "updatedAt" = now()
   where "id" = v_uid
     and "birthDate" is null;

  return found;
end;
$function$;

revoke all on function public.sync_my_signup_birth_date() from public;
revoke all on function public.sync_my_signup_birth_date() from anon;
grant execute on function public.sync_my_signup_birth_date() to authenticated, service_role;

-- 3. get_me_data now exposes the birth date and the isMinor flag (used by
-- /api/me, the consent provider, and the settings consent page).
create or replace function public.get_me_data(p_user_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_result jsonb;
  v_code text;
begin
  if (auth.uid())::text is distinct from p_user_id then
    return null;
  end if;

  select "referralCode" into v_code from public."User" where "id" = p_user_id;
  if v_code is null then
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    update public."User" set "referralCode" = v_code where "id" = p_user_id and "referralCode" is null;
    select "referralCode" into v_code from public."User" where "id" = p_user_id;
  end if;

  select jsonb_build_object(
    'id', u."id", 'username', u."username", 'name', u."name",
    'image', u."image", 'isVerified', u."isVerified", 'bio', u."bio",
    'email', u."email",
    'birthDate', u."birthDate",
    'isMinor', (u."birthDate" is not null and age(u."birthDate") < interval '18 years'),
    'referralCode', u."referralCode",
    'referralCount', coalesce(u."referralCount", 0),
    'followerCount', (select count(*) from public."Follow" f where f."followingId" = u."id"))
  into v_result
  from public."User" u
  where u."id" = p_user_id;
  return v_result;
end;
$function$;

revoke all on function public.get_me_data(text) from public;
revoke all on function public.get_me_data(text) from anon;
grant execute on function public.get_me_data(text) to authenticated, service_role;
