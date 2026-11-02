-- Fix approve_creator_application, which has never succeeded: every call raised
-- 'column "bio" of relation "CreatorProfile" does not exist' and rolled the whole
-- transaction back, so no creator application could ever be approved.
--
-- Four defects against the live schema, all introduced by
-- 202609220001_creator_application.sql (FEATURE_GAP.md listed the RPC as dead):
--
--   1. CreatorProfile has no "bio" column. Profile bio lives on public."User"."bio"
--      (read by get_user_profile / get_user_profile_by_username / get_me_data,
--      written by update_profile) — same as save_my_creator_profile, which is the
--      only other writer and never mentions bio.
--   2. CreatorProfile's PK is "id" (text, NOT NULL, no default, no trigger). The
--      insert omitted it. save_my_creator_profile supplies id = userId.
--   3. on conflict ("userId") matches no unique constraint — the only constraints
--      are pkey(id), FK userId and FK categoryId. It must be on conflict ("id").
--   4. CreatorProfile."categoryId" is NOT NULL, but CreatorApplication."categoryId"
--      is nullable and submit_creator_application only validates it "if provided".
--      The profile insert is therefore guarded: approval still promotes the role
--      and the creator finishes the profile in /creator/setup. Feeds are safe with
--      no row — get_feed_videos LEFT JOINs CreatorProfile, and every capability gate
--      keys off User.role, not the profile.

create or replace function public.approve_creator_application(
  p_application_id uuid,
  p_admin_user_id text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_app public."CreatorApplication"%ROWTYPE;
  v_result jsonb;
begin
  if p_application_id is null then
    raise exception 'application id is required';
  end if;

  select * into v_app
  from public."CreatorApplication"
  where id = p_application_id
  for update;

  if not found then
    raise exception 'application not found';
  end if;

  if v_app.status not in ('PENDING', 'REVIEW') then
    raise exception 'application is already %', v_app.status;
  end if;

  -- Verify the admin is actually an admin.
  if not exists (
    select 1 from public."User"
    where id = p_admin_user_id and ("isAdmin" = true or role = 'ADMIN')
  ) then
    raise exception 'only an admin can approve creator applications';
  end if;

  -- All in one transaction: approve + set role + create profile.
  update public."CreatorApplication"
    set status = 'APPROVED',
        "reviewedById" = p_admin_user_id,
        "reviewedAt" = now(),
        "updatedAt" = now()
  where id = p_application_id;

  -- Seed the profile bio only when the account has none, so approval can never
  -- overwrite a bio the applicant already set in Settings.
  update public."User"
    set role = 'CREATOR',
        bio = coalesce("bio", v_app.bio),
        "updatedAt" = now()
  where id = v_app."userId";

  if v_app."categoryId" is not null then
    insert into public."CreatorProfile"
      ("id", "userId", "displayName", tagline, "categoryId", "createdAt", "updatedAt")
    values
      (v_app."userId", v_app."userId", v_app."displayName", v_app.tagline,
       v_app."categoryId", now(), now())
    on conflict ("id") do update set
      "displayName" = excluded."displayName",
      tagline = excluded.tagline,
      "categoryId" = excluded."categoryId",
      "updatedAt" = now();
  end if;

  v_result := jsonb_build_object(
    'applicationId', v_app.id,
    'userId', v_app."userId",
    'status', 'APPROVED',
    'approvedBy', p_admin_user_id,
    'approvedAt', now()
  );

  return v_result;
end;
$$;

revoke all on function public.approve_creator_application(uuid, text) from public;
revoke all on function public.approve_creator_application(uuid, text) from anon;
revoke all on function public.approve_creator_application(uuid, text) from authenticated;
grant execute on function public.approve_creator_application(uuid, text) to service_role;
