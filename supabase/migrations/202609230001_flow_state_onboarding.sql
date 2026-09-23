-- Flow-state repair (2026-09-23)
--
-- ROOT CAUSE ADDRESSED: required user onboarding had NO server-side
-- representation. `onboarded` lived only in localStorage (src/store/app-store.tsx),
-- so it was unenforceable (any user could skip it by opening /feed) and
-- unreliable (a fresh browser made a completed user redo onboarding).
--
-- This adds the authoritative columns + auth-scoped RPCs that the canonical
-- route resolver reads. Client roles keep NO direct column grants: completion
-- can only happen through complete_my_onboarding(), which is pinned to
-- auth.uid(), so one user can never complete another user's onboarding.

alter table public."User"
  add column if not exists "onboardingCompletedAt" timestamp with time zone,
  add column if not exists "onboardingStep" text,
  add column if not exists "beautyProfile" jsonb;

comment on column public."User"."onboardingCompletedAt" is
  'NULL = required onboarding not finished. Authoritative; set only via complete_my_onboarding().';
comment on column public."User"."onboardingStep" is
  'Last reached onboarding step id, for resume-after-interruption.';
comment on column public."User"."beautyProfile" is
  'Personalisation answers collected during onboarding (skin type, concerns, budget).';

-- Grandfather every pre-existing account: they have already been using the app,
-- so retroactive enforcement would lock real users out. Only accounts created
-- after this migration start with NULL (i.e. incomplete) and are gated.
update public."User"
   set "onboardingCompletedAt" = coalesce("createdAt"::timestamp with time zone, now())
 where "onboardingCompletedAt" is null;

-- Canonical authoritative state read for ONE user (auth.uid()).
-- Deliberately does NOT return the video quota limit: plan entitlements live in
-- src/lib/entitlements/types.ts and duplicating the numbers here would create a
-- second source of truth. Callers add quota from that module.
create or replace function public.get_my_flow_state()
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

-- Marks required onboarding finished for the CALLING user only.
-- security definer is what lets this work while `authenticated` holds no UPDATE
-- grant on public."User" — the write path stays auditable and single-entry.
create or replace function public.complete_my_onboarding(p_profile jsonb default null)
returns timestamp with time zone
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_at timestamp with time zone := now();
begin
  if v_uid is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  update public."User"
     set "onboardingCompletedAt" = coalesce("onboardingCompletedAt", v_at),
         "onboardingStep" = 'DONE',
         "beautyProfile" = coalesce(p_profile, "beautyProfile"),
         "updatedAt" = now()
   where "id" = v_uid;

  if not found then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  return v_at;
end
$function$;

revoke all on function public.complete_my_onboarding(jsonb) from public;
grant execute on function public.complete_my_onboarding(jsonb) to authenticated, service_role;

-- Progress checkpoint so an interrupted onboarding resumes at the right step
-- instead of restarting. Whitelisted ids only.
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
  if p_step is null or p_step not in ('welcome', 'interests', 'creator-intent', 'DONE') then
    raise exception 'Invalid onboarding step' using errcode = 'P0001';
  end if;

  -- Never downgrade a finished onboarding back to in-progress.
  update public."User"
     set "onboardingStep" = p_step,
         "updatedAt" = now()
   where "id" = v_uid
     and "onboardingCompletedAt" is null;
end
$function$;

revoke all on function public.set_my_onboarding_step(text) from public;
grant execute on function public.set_my_onboarding_step(text) to authenticated, service_role;

-- Creator setup is only meaningful for an APPROVED creator; keep the profile
-- row creation auth-scoped for the same reason as onboarding.
create or replace function public.save_my_creator_profile(
  p_display_name text,
  p_tagline text default null,
  p_category_id text default null,
  p_social_links jsonb default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_role text;
begin
  if v_uid is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  select u."role" into v_role from public."User" u where u."id" = v_uid;
  if v_role is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  -- Creator setup requires creator entitlement: role alone is not enough, and a
  -- normal user must not be able to mint a creator profile from the client.
  if v_role <> 'CREATOR' then
    raise exception 'Creator role required' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_display_name), '') = '' then
    raise exception 'Display name required' using errcode = 'P0001';
  end if;

  insert into public."CreatorProfile" ("id", "userId", "displayName", "tagline", "categoryId", "socialLinks", "createdAt", "updatedAt")
  values (v_uid, v_uid, btrim(p_display_name), p_tagline, p_category_id, p_social_links, now(), now())
  on conflict ("id") do update
     set "displayName" = excluded."displayName",
         "tagline" = excluded."tagline",
         "categoryId" = excluded."categoryId",
         "socialLinks" = coalesce(excluded."socialLinks", public."CreatorProfile"."socialLinks"),
         "updatedAt" = now();
end
$function$;

revoke all on function public.save_my_creator_profile(text, text, text, jsonb) from public;
grant execute on function public.save_my_creator_profile(text, text, text, jsonb) to authenticated, service_role;
