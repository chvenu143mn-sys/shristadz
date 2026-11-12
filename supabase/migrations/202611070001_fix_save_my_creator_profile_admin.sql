-- Fix save_my_creator_profile gate (2026-11-07): the capability branch omitted
-- the ADMIN role.
--
-- The canonical predicate (src/lib/entitlements.ts hasCreatorCapability) is:
--   role IN {CREATOR, ADMIN} OR (BRAND AND EXISTS approved CreatorApplication)
-- The RPC (202610060002) accepted only CREATOR or BRAND+approved, so an ADMIN
-- account that reached /creator/setup (admins skip the journey ladder, so the
-- route guard lets them through) always failed with 403 'Creator role required'.
-- Reproduced live: ('ADMIN' has 'CREATOR' OR ('ADMIN'='BRAND' AND ...)) = false.
--
-- Body identical to 202610060002 except the ADMIN branch; grants unchanged.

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

  -- capability: canonical SP1 rule — creator or admin role, OR converted brand
  -- holding ANY approved creator application (any-ever, never "latest" — spec §6).
  if not (v_role in ('CREATOR', 'ADMIN')
          or (v_role = 'BRAND'
              and exists (select 1 from public."CreatorApplication" ca
                          where ca."userId" = v_uid and ca.status = 'APPROVED'))) then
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
