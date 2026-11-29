-- 202611290003_security_hardening.sql
-- Remediation for GN-01 .. GN-19 (pentest-reports/GETNAYI-PENTEST-2026-11-29.md).
-- Live-state drift is the reason this exists: several earlier migrations describe
-- the intended posture but are NOT what production actually runs.
--
-- Grant model note: anon/authenticated hold TABLE-level UPDATE on User, Video,
-- BrandProfile and CreatorProfile, so a column-level REVOKE alone is a no-op.
-- Every column restriction below therefore revokes the table-level UPDATE first
-- and re-grants an explicit column allowlist (to authenticated only).

-- ===========================================================================
-- GN-01 + GN-08  User update surface
-- ===========================================================================

-- GN-01: the lifecycle guard's first branch was `current_user in
-- ('postgres','supabase_admin')`, which is ALWAYS true inside a SECURITY DEFINER
-- trigger, so the guard never ran. Replace the discriminant with "no PostgREST
-- request context" so direct SQL / migrations / cron still pass while every
-- PostgREST call (anon or authenticated) is guarded.
create or replace function public.protect_user_lifecycle()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if current_setting('request.jwt.claims', true) is null then
    return new;
  end if;

  if coalesce(current_setting('appctx.lifecycle', true), 'off') = 'on' then
    return new;
  end if;

  if new."accountStatus" is distinct from old."accountStatus"
     or new."purgeAt" is distinct from old."purgeAt"
     or new."restoreSnapshot" is distinct from old."restoreSnapshot"
     or new."deletedAt" is distinct from old."deletedAt" then
    raise exception 'account lifecycle fields are protected';
  end if;

  return new;
end;
$function$;

revoke all on function public.protect_user_lifecycle() from public, anon, authenticated;
grant execute on function public.protect_user_lifecycle() to service_role;

-- GN-01/GN-08: revoke table-level UPDATE, then grant only the columns an
-- account owner legitimately writes. Lifecycle (accountStatus, deletedAt,
-- purgeAt, restoreSnapshot), privilege (role, isAdmin, admin_role, isVerified),
-- counters, plan/billing state, auth/email/login metadata, MFA secrets, referral
-- credit and created_at are all excluded. `updatedAt` stays because
-- update_profile() is NOT SECURITY DEFINER and sets it as the caller.
-- `autoPublishOverride` is excluded: nothing writes it, and
-- protect_user_autopublish_override() exists precisely to stop it.
revoke update on table public."User" from anon, authenticated;

grant update (
  "username",
  "name",
  "bio",
  "image",
  "isPrivateAccount",
  "videoVisibility",
  "showActivityStatus",
  "showLikedVideos",
  "allowComments",
  "saveWatchHistory",
  "beautyProfile",
  "contentPreferences",
  "birthDate",
  "onboardingStep",
  "onboardingIntent",
  "onboardingCompletedAt",
  "interestTags",
  "profileSetupRequired",
  "preferredCategories",
  "updatedAt",
  "mfaEmailEnabled"
) on table public."User" to authenticated;

-- GN-08: sync_video_count() was the only non-SECDEF trigger writing User, so an
-- authenticated user hard-deleting their own Video via PostgREST (videos_delete)
-- would have its counter update rejected by the column revokes. Make it match
-- its siblings (sync_follow_counts / sync_like_count) and run as the owner.
-- The trigger is AFTER (tgtype 13), so RETURN NULL is correct.
create or replace function public.sync_video_count()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    UPDATE public."User" SET "videoCount" = coalesce("videoCount",0) + 1 
    WHERE "id" = NEW."creatorId";
  ELSIF (TG_OP = 'DELETE') THEN
    UPDATE public."User" SET "videoCount" = greatest(coalesce("videoCount",0) - 1, 0) 
    WHERE "id" = OLD."creatorId";
  END IF;
  RETURN NULL;
END;
$function$;

revoke all on function public.sync_video_count() from public, anon, authenticated;
grant execute on function public.sync_video_count() to service_role;

-- ===========================================================================
-- GN-02  Video update surface
-- ===========================================================================

revoke update on table public."Video" from anon, authenticated;

grant update (
  "title",
  "description",
  "categoryId",
  "skinTypes",
  "concerns",
  "priceBand",
  "audience",
  "disclosure",
  "duration",
  "updatedAt"
) on table public."Video" to authenticated;

-- ===========================================================================
-- GN-03  Brand / creator profile self-insert role gate
-- ===========================================================================

drop policy if exists "brand_profiles_insert_own" on public."BrandProfile";
create policy "brand_profiles_insert_own" on public."BrandProfile"
  for insert to authenticated
  with check (
    (select public.is_admin())
    or (
      "userId" = (select auth.uid())::text
      and (select u."role" from public."User" u where u."id" = (select auth.uid())::text) = 'BRAND'
    )
  );

drop policy if exists "creator_profiles_insert_own" on public."CreatorProfile";
create policy "creator_profiles_insert_own" on public."CreatorProfile"
  for insert to authenticated
  with check (
    (select public.is_admin())
    or (
      "userId" = (select auth.uid())::text
      and (select u."role" from public."User" u where u."id" = (select auth.uid())::text)
          in ('CREATOR', 'BRAND', 'ADMIN')
    )
  );

-- BrandProfile: the app's own upsert (src/app/api/brand/profile/route.ts) uses
-- the user client with resolution=merge-duplicates, so PostgREST emits
-- DO UPDATE SET for every payload column - id and userId must therefore remain
-- updatable. RLS (brand_profiles_update_own) pins userId to auth.uid() on both
-- qual and check, so neither can be reassigned to another account.
revoke update on table public."BrandProfile" from anon, authenticated;

grant update (
  "id",
  "userId",
  "brandName",
  "description",
  "website",
  "categoryId",
  "updatedAt"
) on table public."BrandProfile" to authenticated;

-- CreatorProfile is written only by the SECURITY DEFINER
-- save_my_creator_profile() and by admin purge (service_role), so a plain
-- account has no legitimate column-level UPDATE at all.
revoke update on table public."CreatorProfile" from anon, authenticated;

-- ===========================================================================
-- GN-04  Admin-only SECURITY DEFINER content/campaign RPCs reachable by anon
-- ===========================================================================
-- Bodies unchanged. These are called exclusively from apps/admin through the
-- service-role client, where auth.uid() is NULL, so the actor-identity
-- assertions inside them never had anything to check against.

revoke all on function public.publish_cms_content(uuid, text, text) from public, anon, authenticated;
revoke all on function public.rollback_cms_content(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.campaign_require_admin(text) from public, anon, authenticated;

grant execute on function public.publish_cms_content(uuid, text, text) to service_role;
grant execute on function public.rollback_cms_content(uuid, uuid, text) to service_role;
grant execute on function public.campaign_require_admin(text) to service_role;

-- ===========================================================================
-- GN-05  toggle_follow: private-account gate (repo migration 202610100002 never
-- reached the live function)
-- ===========================================================================

create or replace function public.toggle_follow(p_target_user_id text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_deleted boolean;
  v_actor_name text;
  v_actor_username text;
  v_target_username text;
  v_is_private boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF v_uid = p_target_user_id THEN
    RAISE EXCEPTION 'Cannot follow yourself';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('follow:' || v_uid || ':' || p_target_user_id));

  SELECT u."isPrivateAccount" INTO v_is_private FROM public."User" u WHERE u."id" = p_target_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_is_private THEN
    IF NOT EXISTS (
      SELECT 1 FROM public."Follow"
      WHERE "followerId" = v_uid AND "followingId" = p_target_user_id
    ) THEN
      RAISE EXCEPTION 'Cannot follow a private account without approval';
    END IF;
  END IF;

  DELETE FROM public."Follow"
  WHERE "followerId" = v_uid AND "followingId" = p_target_user_id
  RETURNING TRUE INTO v_deleted;

  IF v_deleted THEN
    RETURN jsonb_build_object('following', false);
  END IF;

  INSERT INTO public."Follow" ("id","followerId","followingId","createdAt")
  VALUES (gen_random_uuid()::text, v_uid, p_target_user_id, now())
  ON CONFLICT ("followerId","followingId") DO NOTHING;

  IF FOUND THEN
    SELECT coalesce(nullif(u."name", ''), u."username"), u."username"
      INTO v_actor_name, v_actor_username
      FROM public."User" u WHERE u."id" = v_uid;
    SELECT username INTO v_target_username FROM public."User" WHERE "id" = p_target_user_id;
    BEGIN
      INSERT INTO public."Notification" ("id","userId","type","title","body","isRead","createdAt","data")
      VALUES (
        gen_random_uuid()::text, p_target_user_id, 'FOLLOW',
        coalesce(v_actor_name, 'Someone') || ' started following you',
        coalesce(v_actor_name, 'Someone'), false, now(),
        jsonb_build_object(
          'userId', p_target_user_id,
          'actorId', v_uid,
          'actorName', v_actor_name,
          'actorUsername', v_actor_username,
          'targetUsername', v_target_username
        )
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM public.log_platform_event('engagement-notify', 'warn',
          'toggle_follow notify failed: ' || left(coalesce(sqlerrm, 'unknown'), 200),
          jsonb_build_object('targetUserId', p_target_user_id, 'actorId', v_uid));
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END;

    RETURN jsonb_build_object('following', true);
  END IF;

  RETURN jsonb_build_object('following', true);
END;
$function$;

revoke all on function public.toggle_follow(text) from public, anon;
grant execute on function public.toggle_follow(text) to authenticated, service_role;

-- ===========================================================================
-- GN-06  Follower/following enumeration of private accounts
-- ===========================================================================
-- Returns an empty page rather than raising: the routes map `items` straight
-- into `{users}`, so an exception would surface as a 500 instead of a 403.

create or replace function public.get_followers(p_user_id text, p_limit integer default 50, p_cursor timestamp with time zone default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_result jsonb;
  v_uid text := auth.uid()::text;
  v_is_private boolean;
begin
  select u."isPrivateAccount" into v_is_private from public."User" u where u."id" = p_user_id;

  if coalesce(v_is_private, false)
     and v_uid is distinct from p_user_id
     and not exists (
       select 1 from public."Follow"
       where "followerId" = v_uid and "followingId" = p_user_id
     ) then
    return jsonb_build_object('items', '[]'::jsonb, 'nextCursor', null);
  end if;

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'createdAt', f."createdAt"
    ) as j,
    f."createdAt" as k0
    from public."Follow" f
    join public."User" u on u."id" = f."followerId"
    where f."followingId" = p_user_id
      and (p_cursor is null or f."createdAt" < p_cursor)
    order by f."createdAt" desc
    limit v_limit + 1
  ) sl;

  if jsonb_array_length(v_result) > v_limit then
    v_result := jsonb_build_object(
      'items', (select jsonb_agg(j) from (select j from jsonb_array_elements(v_result) j limit v_limit) sx),
      'nextCursor', v_result#>>(('{' || ((v_limit - 1)::text) || ',createdAt}')::text[])
    );
  else
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  end if;

  return v_result;
end;
$function$;

create or replace function public.get_following(p_user_id text, p_limit integer default 50, p_cursor timestamp with time zone default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_limit int := greatest(least(coalesce(p_limit, 50), 100), 1);
  v_result jsonb;
  v_uid text := auth.uid()::text;
  v_is_private boolean;
begin
  select u."isPrivateAccount" into v_is_private from public."User" u where u."id" = p_user_id;

  if coalesce(v_is_private, false)
     and v_uid is distinct from p_user_id
     and not exists (
       select 1 from public."Follow"
       where "followerId" = v_uid and "followingId" = p_user_id
     ) then
    return jsonb_build_object('items', '[]'::jsonb, 'nextCursor', null);
  end if;

  select coalesce(jsonb_agg(sl.j order by sl.k0 desc), '[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'id', u."id", 'username', u."username", 'name', u."name",
      'image', u."image", 'isVerified', u."isVerified",
      'followerCount', u."followerCount",
      'createdAt', f."createdAt"
    ) as j,
    f."createdAt" as k0
    from public."Follow" f
    join public."User" u on u."id" = f."followingId"
    where f."followerId" = p_user_id
      and (p_cursor is null or f."createdAt" < p_cursor)
    order by f."createdAt" desc
    limit v_limit + 1
  ) sl;

  if jsonb_array_length(v_result) > v_limit then
    v_result := jsonb_build_object(
      'items', (select jsonb_agg(j) from (select j from jsonb_array_elements(v_result) j limit v_limit) sx),
      'nextCursor', v_result#>>(('{' || ((v_limit - 1)::text) || ',createdAt}')::text[])
    );
  else
    v_result := jsonb_build_object('items', v_result, 'nextCursor', NULL);
  end if;

  return v_result;
end;
$function$;

revoke all on function public.get_followers(text, integer, timestamp with time zone) from public, anon;
revoke all on function public.get_following(text, integer, timestamp with time zone) from public, anon;
grant execute on function public.get_followers(text, integer, timestamp with time zone) to authenticated, service_role;
grant execute on function public.get_following(text, integer, timestamp with time zone) to authenticated, service_role;

-- ===========================================================================
-- GN-07 + GN-13  Anonymous EXECUTE on internal maintenance RPCs
-- ===========================================================================
-- park_orphaned_profiles / run_video_retention are cron-only (service_role).
-- The idempotency + warm helpers stay callable by authenticated users because
-- their routes call them through a user session.
-- GN-13: media_cleanup_queue_kind_check allows ('stream_video','storage_file',
-- 'auth_identity'); 'bunny_video' is rejected, so run_video_retention() threw on
-- every run and retention never executed.

create or replace function public.run_video_retention()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_video_ids text[];
  v_count integer;
begin
  select array_agg("id") into v_video_ids
  from public."Video"
  where "deletedAt" is not null
    and "deletedAt" < now() - interval '12 months';

  if v_video_ids is null or array_length(v_video_ids, 1) is null then
    return jsonb_build_object('deleted', 0);
  end if;

  -- Queue CDN deletion for every eligible row first. The existing worker
  -- deletes objects and marks the queue done; this function only removes rows.
  insert into public.media_cleanup_queue (kind, ref, user_id, status, next_attempt_at, attempts, max_attempts)
  select 'stream_video', v."bunny_guid", coalesce(v."creatorId", 'system'), 'pending', now(), 0, 5
  from public."Video" v
  where v."id" = any(v_video_ids)
    and v."bunny_guid" is not null
  on conflict do nothing;

  delete from public."Save" where "videoId" = any(v_video_ids);
  delete from public."Report" where "videoId" = any(v_video_ids);
  delete from public."Comment" where "videoId" = any(v_video_ids);
  delete from public."ProductLink" where "videoId" = any(v_video_ids);
  delete from public."Like" where "videoId" = any(v_video_ids);
  delete from public."Video" where "id" = any(v_video_ids);
  get diagnostics v_count = row_count;

  return jsonb_build_object('deleted', v_count);
end;
$function$;

revoke all on function public.run_video_retention() from public, anon, authenticated;
grant execute on function public.run_video_retention() to service_role;

revoke all on function public.park_orphaned_profiles() from public, anon, authenticated;
grant execute on function public.park_orphaned_profiles() to service_role;

revoke all on function public.record_service_warm(text) from public, anon;
grant execute on function public.record_service_warm(text) to authenticated, service_role;

-- ===========================================================================
-- GN-10  Caller-supplied actor identity in idempotency RPCs
-- ===========================================================================
-- The p_user_id parameter was trusted outright: any caller could consume
-- another account's idempotency key (or finalise their stored response).
-- Service-role calls have auth.uid() = NULL and must keep working.

create or replace function public.claim_feedback_request(p_key text, p_user_id text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_key is null or length(p_key) < 16 or length(p_key) > 128 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;
  if auth.uid() is not null and auth.uid()::text <> p_user_id then
    raise exception 'forbidden idempotency owner' using errcode = '42501';
  end if;
  insert into public.feedback_requests (key, user_id)
  values (p_key, p_user_id)
  on conflict (key) do nothing;
  return found;
end;
$function$;

create or replace function public.claim_comment_idempotency(p_key text, p_user_id text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_response jsonb;
begin
  if p_key is null or length(p_key) < 16 or length(p_key) > 128 then
    raise exception 'invalid idempotency key' using errcode = '22023';
  end if;
  if auth.uid() is not null and auth.uid()::text <> p_user_id then
    raise exception 'forbidden idempotency owner' using errcode = '42501';
  end if;
  insert into public.comment_idempotency (key, user_id)
  values (p_key, p_user_id)
  on conflict (key) do nothing;
  select response into v_response
  from public.comment_idempotency
  where key = p_key and user_id = p_user_id;
  return v_response;
end;
$function$;

create or replace function public.finalize_comment_idempotency(p_key text, p_response jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  update public.comment_idempotency
     set response = p_response
   where key = p_key
     and (auth.uid() is null or user_id = auth.uid()::text);
end;
$function$;

revoke all on function public.claim_feedback_request(text, text) from public, anon;
revoke all on function public.claim_comment_idempotency(text, text) from public, anon;
revoke all on function public.finalize_comment_idempotency(text, jsonb) from public, anon;
grant execute on function public.claim_feedback_request(text, text) to authenticated, service_role;
grant execute on function public.claim_comment_idempotency(text, text) to authenticated, service_role;
grant execute on function public.finalize_comment_idempotency(text, jsonb) to authenticated, service_role;

-- ===========================================================================
-- GN-09  Username CHECK still allowed 1 char and reserved names
-- ===========================================================================
-- The application enforces 3-30 + the reserved list (src/lib/validate.ts);
-- the DB only enforced 1-30. No backfill needed: 0 of 166 usernames violate
-- the new rule, and handle_new_user() already avoids a superset of the
-- reserved names.

alter table public."User" drop constraint if exists "User_username_check";

alter table public."User" add constraint "User_username_check" check (
  length("username") >= 3
  and length("username") <= 30
  and "username" ~ '^[a-z0-9_]+$'
  and lower("username") <> all (array[
    'admin','administrator','support','help','moderator','mod',
    'getnayi','shristy','official','team','staff','system',
    'root','superuser','api','feed','upload','search','settings',
    'profile','discover','trending','login','register',
    'signup','signin','logout','about','terms','privacy','contact',
    'creator','brand','video','videos','user','users','report',
    'notifications','saved','messages','shop','store','cart'
  ]::text[])
);

-- update_profile() is NOT SECURITY DEFINER, so it runs as the caller. Its
-- pre-check still used the old 1-char rule, which meant a reserved-but-valid
-- name bypassed the friendly error and hit the raw constraint instead.
create or replace function public.update_profile(p_username text, p_bio text, p_avatar text)
 returns jsonb
 language plpgsql
 set search_path to 'public'
as $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_row public."User";
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_username IS NOT NULL AND (
       length(p_username) < 3
       OR length(p_username) > 30
       OR p_username !~ '^[a-z0-9_]+$'
       OR lower(p_username) = ANY (ARRAY[
         'admin','administrator','support','help','moderator','mod',
         'getnayi','shristy','official','team','staff','system',
         'root','superuser','api','feed','upload','search','settings',
         'profile','discover','trending','login','register',
         'signup','signin','logout','about','terms','privacy','contact',
         'creator','brand','video','videos','user','users','report',
         'notifications','saved','messages','shop','store','cart'
       ]::text[])
     ) THEN
    RAISE EXCEPTION 'Invalid username';
  END IF;
  IF p_bio IS NOT NULL AND length(p_bio) > 300 THEN
    RAISE EXCEPTION 'Bio too long';
  END IF;
  IF p_avatar IS NOT NULL AND length(p_avatar) > 500 THEN
    RAISE EXCEPTION 'Avatar too long';
  END IF;

  UPDATE public."User"
     SET "username"  = coalesce(p_username, "username"),
         "bio"       = coalesce(p_bio, "bio"),
         "image"     = coalesce(p_avatar, "image"),
         "updatedAt" = now()
   WHERE "id" = v_uid;

  SELECT "id", "username", "name", "bio", "image", "isVerified", "updatedAt"
    INTO v_row
    FROM public."User"
   WHERE "id" = v_uid;

  IF v_row."id" IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  RETURN jsonb_build_object(
    'id', v_row."id",
    'username', v_row."username",
    'name', v_row."name",
    'bio', v_row."bio",
    'image', v_row."image",
    'isVerified', v_row."isVerified",
    'updatedAt', v_row."updatedAt"
  );
END;
$function$;

revoke all on function public.update_profile(text, text, text) from public, anon;
grant execute on function public.update_profile(text, text, text) to authenticated, service_role;

-- ===========================================================================
-- GN-14  Raw request.headers blob stored as ip_address / user_agent
-- ===========================================================================
-- Only the 5-arg overloads carried the blob; the live 4-arg
-- accept_legal_version() already parses cf-connecting-ip / x-forwarded-for /
-- user-agent and is left untouched.

create or replace function public.accept_legal_version(p_document_id uuid, p_version_id uuid, p_source text default 'OTHER'::text, p_acceptance_method text default 'BUTTON'::text, p_request_id text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text; v_doc record; v_version record; v_result boolean; v_changed boolean := false;
  v_headers text; v_ip text; v_ua text;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'decision:' || p_version_id::text || ':ACCEPTED'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id,
      'decision', 'ACCEPTED', 'replayed', true);
  END IF;

  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  SELECT * INTO v_version FROM public.legal_document_versions WHERE id = p_version_id;
  IF v_version.id IS NULL OR v_version.document_id IS DISTINCT FROM p_document_id THEN
    RAISE EXCEPTION 'invalid version';
  END IF;
  IF v_version.status <> 'PUBLISHED' OR (v_version.effective_at IS NOT NULL AND v_version.effective_at > now()) THEN
    RAISE EXCEPTION 'version is not in effect';
  END IF;
  SELECT * INTO v_doc FROM public.legal_documents WHERE id = p_document_id;
  IF v_doc.id IS NULL OR NOT v_doc.is_active OR NOT v_doc.requires_acceptance THEN
    RAISE EXCEPTION 'document is not accepting agreements';
  END IF;
  IF v_doc.category = 'NOTICE' THEN RAISE EXCEPTION 'document is a notice; use acknowledge_notice'; END IF;
  IF NOT public.legal_audience_matches(v_doc.audience, v_role) THEN
    RAISE EXCEPTION 'document does not apply to this account';
  END IF;

  BEGIN
    v_headers := NULLIF(current_setting('request.headers', true), '');
    v_ip := coalesce(nullif(v_headers::jsonb->>'cf-connecting-ip', ''),
                     nullif(split_part(v_headers::jsonb->>'x-forwarded-for', ',', 1), ''));
    v_ua := nullif(v_headers::jsonb->>'user-agent', '');
  EXCEPTION WHEN others THEN
    v_ip := NULL;
    v_ua := NULL;
  END;

  INSERT INTO user_agreement_acceptances
    (user_id, document_id, document_version_id, source, acceptance_method, ip_address, user_agent, decision, decided_at)
  VALUES (v_uid, p_document_id, p_version_id,
    CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','CHECKOUT','OTHER']) THEN p_source ELSE 'OTHER' END,
    CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END,
    v_ip,
    v_ua,
    'ACCEPTED', now())
  ON CONFLICT (user_id, document_version_id) DO UPDATE
    SET decision = 'ACCEPTED', source = excluded.source, acceptance_method = excluded.acceptance_method,
        ip_address = excluded.ip_address, user_agent = excluded.user_agent, decided_at = excluded.decided_at
    WHERE user_agreement_acceptances.decision IS DISTINCT FROM 'ACCEPTED'
  RETURNING true INTO v_result;
  v_changed := found;

  IF v_changed THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, document_id, document_version_id, content_hash,
       decision, category, source, acceptance_method, ip_address, user_agent)
    VALUES (v_uid, 'DECISION', p_request_id, p_document_id, p_version_id, v_version.content_hash,
      'ACCEPTED', v_doc.category, p_source, p_acceptance_method,
      v_ip, v_ua)
    ON CONFLICT (user_id, request_key, event_scope) WHERE request_key IS NOT NULL DO NOTHING;
  END IF;

  UPDATE public.legal_reacceptance_requirements
  SET status = 'COMPLETED', completed_at = now()
  WHERE user_id = v_uid AND required_version_id = p_version_id AND status = 'PENDING';
  UPDATE public.legal_update_notifications
  SET status = 'OPENED', opened_at = now()
  WHERE user_id = v_uid AND document_version_id = p_version_id
    AND channel = 'IN_APP' AND status IN ('PENDING','SENT','DELIVERED');

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'ACCEPT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version,
      'source', p_source, 'requestId', p_request_id), CURRENT_TIMESTAMP);
  RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'decision', 'ACCEPTED');
END;
$function$;

create or replace function public.reject_legal_policy(p_document_id uuid, p_version_id uuid, p_source text default 'OTHER'::text, p_acceptance_method text default 'BUTTON'::text, p_request_id text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text; v_doc record; v_version record; v_changed boolean := false;
  v_headers text; v_ip text; v_ua text;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'decision:' || p_version_id::text || ':DECLINED'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id,
      'decision', 'REJECTED', 'replayed', true);
  END IF;
  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  SELECT * INTO v_version FROM public.legal_document_versions WHERE id = p_version_id;
  IF v_version.id IS NULL OR v_version.document_id IS DISTINCT FROM p_document_id THEN
    RAISE EXCEPTION 'invalid version';
  END IF;
  IF v_version.status <> 'PUBLISHED' OR (v_version.effective_at IS NOT NULL AND v_version.effective_at > now()) THEN
    RAISE EXCEPTION 'version is not in effect';
  END IF;
  SELECT * INTO v_doc FROM public.legal_documents WHERE id = p_document_id;
  IF v_doc.id IS NULL OR NOT v_doc.is_active OR NOT v_doc.requires_acceptance THEN
    RAISE EXCEPTION 'document is not accepting agreements';
  END IF;
  IF v_doc.category = 'NOTICE' THEN RAISE EXCEPTION 'document is a notice; notices cannot be rejected'; END IF;
  IF NOT public.legal_audience_matches(v_doc.audience, v_role) THEN
    RAISE EXCEPTION 'document does not apply to this account';
  END IF;

  BEGIN
    v_headers := NULLIF(current_setting('request.headers', true), '');
    v_ip := coalesce(nullif(v_headers::jsonb->>'cf-connecting-ip', ''),
                     nullif(split_part(v_headers::jsonb->>'x-forwarded-for', ',', 1), ''));
    v_ua := nullif(v_headers::jsonb->>'user-agent', '');
  EXCEPTION WHEN others THEN
    v_ip := NULL;
    v_ua := NULL;
  END;

  INSERT INTO user_agreement_acceptances
    (user_id, document_id, document_version_id, source, acceptance_method, ip_address, user_agent, decision, decided_at)
  VALUES (v_uid, p_document_id, p_version_id,
    CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','CHECKOUT','OTHER']) THEN p_source ELSE 'OTHER' END,
    CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END,
    v_ip,
    v_ua,
    'REJECTED', now())
  ON CONFLICT (user_id, document_version_id) DO UPDATE
    SET decision = 'REJECTED', source = excluded.source, acceptance_method = excluded.acceptance_method,
        ip_address = excluded.ip_address, user_agent = excluded.user_agent, decided_at = excluded.decided_at
    WHERE user_agreement_acceptances.decision IS DISTINCT FROM 'REJECTED';
  v_changed := found;

  IF v_changed THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, document_id, document_version_id, content_hash,
       decision, category, source, acceptance_method, ip_address, user_agent)
    VALUES (v_uid, 'DECISION', p_request_id, p_document_id, p_version_id, v_version.content_hash,
      'DECLINED', v_doc.category, p_source, p_acceptance_method,
      v_ip, v_ua)
    ON CONFLICT (user_id, request_key, event_scope) WHERE request_key IS NOT NULL DO NOTHING;
  END IF;

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'REJECT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version,
      'source', p_source, 'requestId', p_request_id), CURRENT_TIMESTAMP);
  RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'decision', 'REJECTED');
END;
$function$;

revoke all on function public.accept_legal_version(uuid, uuid, text, text, text) from public, anon;
revoke all on function public.reject_legal_policy(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.accept_legal_version(uuid, uuid, text, text, text) to authenticated, service_role;
grant execute on function public.reject_legal_policy(uuid, uuid, text, text, text) to authenticated, service_role;

-- Scrub the historical blobs. 202610080002 scrubbed only
-- user_agreement_acceptances; user_legal_history was never cleaned, so its
-- ip_address still holds the whole header JSON for 23 rows.
alter table public.user_agreement_acceptances disable trigger tr_legal_acceptance_guard;

update public.user_agreement_acceptances a
   set ip_address = case
         when a.ip_address::jsonb->>'cf-connecting-ip' is not null then a.ip_address::jsonb->>'cf-connecting-ip'
         when a.ip_address::jsonb->>'x-forwarded-for' is not null then split_part(a.ip_address::jsonb->>'x-forwarded-for', ',', 1)
         else null
       end,
       user_agent = coalesce(a.user_agent, a.ip_address::jsonb->>'user-agent')
 where a.ip_address like '{%';

alter table public.user_agreement_acceptances enable trigger tr_legal_acceptance_guard;

alter table public.user_legal_history disable trigger tr_user_legal_history_guard;

update public.user_legal_history h
   set ip_address = case
         when h.ip_address::jsonb->>'cf-connecting-ip' is not null then h.ip_address::jsonb->>'cf-connecting-ip'
         when h.ip_address::jsonb->>'x-forwarded-for' is not null then split_part(h.ip_address::jsonb->>'x-forwarded-for', ',', 1)
         else null
       end,
       user_agent = coalesce(h.user_agent, h.ip_address::jsonb->>'user-agent')
 where h.ip_address like '{%';

alter table public.user_legal_history enable trigger tr_user_legal_history_guard;

-- Shape guard so a future writer cannot re-introduce the header blob.
alter table public.user_agreement_acceptances drop constraint if exists user_agreement_acceptances_ip_shape;
alter table public.user_agreement_acceptances add constraint user_agreement_acceptances_ip_shape
  check (ip_address is null or (length(ip_address) <= 45 and ip_address !~ '^\{'));

alter table public.user_legal_history drop constraint if exists user_legal_history_ip_shape;
alter table public.user_legal_history add constraint user_legal_history_ip_shape
  check (ip_address is null or (length(ip_address) <= 45 and ip_address !~ '^\{'));
