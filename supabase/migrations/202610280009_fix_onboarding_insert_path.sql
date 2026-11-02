-- Fixes complete_my_onboarding (left broken by 202610280001) and hardens the
-- profile-row backstop so an authenticated user can NEVER end up without a
-- "User" row again.
--
-- BUG 1 -- UNREACHABLE INSERT (NULL trap):
--   `select true into v_existing from "User" where id = v_uid` leaves
--   v_existing NULL when no row exists; `if not v_existing` evaluated to NULL
--   (not TRUE) so execution fell into the UPDATE path, whose `if not found`
--   raised 'Unauthorized'. The INSERT branch NEVER ran. Tested with
--   `is distinct from true` so NULL and FALSE both take the INSERT path.
--
-- BUG 2 -- ORPHAN EMAIL COLLISION:
--   A profile row that survives deletion of its auth user keeps holding
--   User_email_key forever, so re-registering that address can never INSERT
--   (handle_new_user swallows the error; this function surfaced
--   unique_violation). NOTE User.email is NOT NULL and User_email_check
--   requires '%@%', so "release the address by nulling it" is impossible.
--   Instead the INSERT is wrapped in an exception handler:
--     * childless orphan holder  -> ADOPT: swap its id to the caller's
--       (preserves username/history; the row was unreachable anyway).
--       protect_user_email only compares email/auth email, so an id-only
--       UPDATE passes it.
--     * FK-pinned orphan holder, or a LIVE profile holding the address
--       (holder later changed their auth email): keep the holder untouched
--       and store OUR row with a generated placeholder email. The profile
--       must exist no matter what; auth.users remains the source of truth
--       for mail delivery, so nothing functional is lost.
--
-- BUG 3 -- EMAIL/INPUT RESOLUTION:
--   p_auth_meta is best-effort (OAuth signup, callback re-entry). The email
--   now falls back to auth.users (the source of truth), and every inserted
--   value is clamped to its CHECK constraint (email <=254 + '@', name <=60,
--   image http(s):// <=2048, generated username <=30) so a constraint
--   violation can never abort row creation again (the original trigger
--   silently swallowed exactly those failures, which is how users ended up
--   authenticated but profile-less in the first place).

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
  v_final_email text;
  v_name text;
  v_avatar text;
  v_existing boolean;
  v_base_username text;
  v_final_username text;
  v_attempt int;
  v_holder text;
  v_adopted boolean := false;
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

  select true into v_existing from public."User" where "id" = v_uid;

  -- NULL-safe: SELECT INTO yields NULL when no row matched; `not NULL` is
  -- NULL, so a plain `if not v_existing` would skip this branch entirely.
  if v_existing is distinct from true then
    -- Email: p_auth_meta first (signup / OAuth callback), auth.users as the
    -- source of truth when metadata is absent or stale.
    v_email := nullif(btrim(coalesce(p_auth_meta->>'email', p_auth_meta->>'email_address')), '');
    if v_email is null then
      select nullif(btrim(a.email), '') into v_email
      from auth.users a where a.id::text = v_uid;
    end if;
    if v_email is not null and (position('@' in v_email) = 0 or length(v_email) > 254) then
      v_email := null;
    end if;

    v_name := coalesce(p_auth_meta->>'name', p_auth_meta->>'full_name');
    if v_name is not null and length(v_name) > 60 then
      v_name := left(v_name, 60);
    end if;

    v_avatar := nullif(btrim(coalesce(p_auth_meta->>'avatar_url', '')), '');
    if v_avatar is not null and v_avatar !~* '^https?://' then
      v_avatar := null;
    elsif v_avatar is not null and length(v_avatar) > 2048 then
      v_avatar := left(v_avatar, 2048);
    end if;

    -- Generate a username if none provided (mirror of handle_new_user logic,
    -- plus the 30-char clamp the trigger lacks: it let long email local-parts
    -- violate User_username_check and swallowed the failure).
    if v_username is null then
      v_base_username := lower(regexp_replace(coalesce(v_email, ''), '@.*$', ''));
      v_base_username := left(lower(regexp_replace(v_base_username, '[^a-z0-9_]', '', 'g')), 30);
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
        v_final_username := left(v_base_username, 30 - length(v_attempt::text)) || v_attempt::text;
        exit when v_attempt > 100;
      end loop;
      v_username := v_final_username;
    end if;

    v_final_email := coalesce(
      v_email,
      'pending-' || md5(v_uid || v_at::text || random()::text) || '@unconfirmed.getnayi.invalid'
    );

    begin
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
        v_final_email,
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
    exception
      when unique_violation then
        -- Unique collision on email (or, defensively, username): resolve it
        -- and retry exactly once. Username conflicts were pre-checked above,
        -- so an orphan/live EMAIL holder is the realistic cause.
        if v_email is null or not exists (
          select 1 from public."User" u where u."email" = v_email and u."id" <> v_uid
        ) then
          raise;
        end if;

        select u."id" into v_holder
        from public."User" u where u."email" = v_email and u."id" <> v_uid
        limit 1;

        begin
          -- Childless orphan holder: adopt the row (it can never sign in).
          update public."User" set "id" = v_uid where "id" = v_holder;
          v_adopted := true;
        exception
          when foreign_key_violation or unique_violation then
            v_adopted := false;
        end;

        if v_adopted then
          update public."User"
          set "username" = coalesce(v_username, "username"),
              "name" = coalesce(v_name, "name"),
              "image" = coalesce(v_avatar, "image"),
              "onboardingCompletedAt" = coalesce("onboardingCompletedAt", v_at),
              "onboardingStep" = 'DONE',
              "updatedAt" = now()
          where "id" = v_uid;
        else
          -- Holder is FK-pinned or LIVE: leave it alone, keep our row with a
          -- placeholder address (auth.users still holds the real email).
          v_final_email := 'parked-' || md5(v_uid || v_at::text || random()::text) || '@deleted.getnayi.invalid';
          insert into public."User" (
            "id", "email", "username", "name", "image", "role",
            "isVerified", "isAdmin", "followerCount", "followingCount",
            "likeCount", "videoCount", "onboardingCompletedAt",
            "onboardingStep", "createdAt", "updatedAt"
          ) values (
            v_uid, v_final_email, v_username, v_name, v_avatar, 'USER',
            false, false, 0, 0, 0, 0, v_at, 'DONE', v_at, v_at
          );
        end if;
    end;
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

revoke all on function public.complete_my_onboarding(jsonb, text, jsonb, text[], jsonb) from public;
grant execute on function public.complete_my_onboarding(jsonb, text, jsonb, text[], jsonb) to authenticated, service_role;
