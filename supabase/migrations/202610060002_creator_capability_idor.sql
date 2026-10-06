-- SP1 Task 2 (2026-10-06) — creator capability + IDOR guards.
--
-- (a) submit_creator_application (def from 202609220001) was SECURITY DEFINER
--     with no auth pin: any authenticated user could submit an application for
--     ANOTHER user id (IDOR). Now pinned to auth.uid(), same rule as
--     submit_brand_application.
-- (b) save_my_creator_profile (def from 202609230001) gated on role = 'CREATOR'
--     alone, rejecting BRAND users who hold an APPROVED creator application
--     (converted brand). Now a capability check: creator role OR converted brand
--     holding ANY approved application — never "latest" (spec §6 pinned rule).
--
-- Bodies of both functions are copied verbatim from their source migrations;
-- only the guards below are inserted. Grants re-declared identically.

-- ---------------------------------------------------------------------------
-- (a) IDOR fix: submit_creator_application must be auth-pinned.
-- ---------------------------------------------------------------------------
create or replace function public.submit_creator_application(
  p_user_id text,
  p_display_name text,
  p_tagline text default null,
  p_bio text default null,
  p_category_id text default null,
  p_instagram_handle text default null,
  p_youtube_handle text default null,
  p_website_url text default null,
  p_content_sample_url text default null,
  p_content_sample_type text default null,
  p_portfolio_urls text[] default '{}'::text[]
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_app_id uuid;
  v_existing uuid;
  v_category_valid boolean;
begin
  if v_uid is null or p_user_id is distinct from v_uid then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;
  if p_user_id is null then
    raise exception 'p_user_id is required';
  end if;
  if p_display_name is null or trim(p_display_name) = '' then
    raise exception 'display name is required';
  end if;

  -- Validate category exists if provided.
  if p_category_id is not null then
    select exists(select 1 from public."Category" where id = p_category_id) into v_category_valid;
    if not v_category_valid then
      raise exception 'invalid category';
    end if;
  end if;

  -- Find existing application in PENDING or REVIEW state.
  select id into v_existing
  from public."CreatorApplication"
  where "userId" = p_user_id
    and status in ('PENDING', 'REVIEW')
  order by "createdAt" desc
  limit 1;

  if v_existing is not null then
    -- Update the existing application with new info.
    update public."CreatorApplication"
      set "displayName" = p_display_name,
          tagline = p_tagline,
          bio = p_bio,
          "categoryId" = p_category_id,
          "instagramHandle" = p_instagram_handle,
          "youtubeHandle" = p_youtube_handle,
          "websiteUrl" = p_website_url,
          "contentSampleUrl" = p_content_sample_url,
          "contentSampleType" = p_content_sample_type,
          "updatedAt" = now()
    where id = v_existing;
    v_app_id := v_existing;
  else
    insert into public."CreatorApplication"
      ("userId", "displayName", tagline, bio, "categoryId",
       "instagramHandle", "youtubeHandle", "websiteUrl",
       "contentSampleUrl", "contentSampleType")
    values
      (p_user_id, p_display_name, p_tagline, p_bio, p_category_id,
       p_instagram_handle, p_youtube_handle, p_website_url,
       p_content_sample_url, p_content_sample_type)
    returning id into v_app_id;
  end if;

  return jsonb_build_object(
    'applicationId', v_app_id,
    'status', 'PENDING',
    'userId', p_user_id
  );
end;
$$;

-- grants unchanged (202609220001:149-152 — authenticated only); re-declared identically to be safe:
revoke all on function public.submit_creator_application(text,text,text,text,text,text,text,text,text,text,text[]) from public, anon;
grant execute on function public.submit_creator_application(text,text,text,text,text,text,text,text,text,text,text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- (b) save_my_creator_profile: capability, not role (spec §6, row 7).
-- ---------------------------------------------------------------------------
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

  -- capability: creator role, OR converted brand holding ANY approved creator
  -- application (any-ever, never "latest" — spec §6 pinned rule).
  if not (v_role = 'CREATOR'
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

-- grants unchanged (202609230001:205-206):
revoke all on function public.save_my_creator_profile(text, text, text, jsonb) from public;
grant execute on function public.save_my_creator_profile(text, text, text, jsonb) to authenticated, service_role;
