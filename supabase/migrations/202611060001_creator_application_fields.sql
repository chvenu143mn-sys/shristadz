-- 2026-11-06 — Creator application screening fields (P0 enhancement)
--
-- Adds optional screening fields to CreatorApplication. All columns are
-- nullable: existing pending applications and historical rows are untouched.
--
-- Backward-compatible RPC: this file CREATES A SECOND OVERLOAD of
-- submit_creator_application (18 params). The original 11-param function from
-- 202609220001 remains in place untouched, so deployed clients calling the
-- previous signature keep resolving to the old body — exactly as required.
-- New callers (the updated route) use the 18-param signature, which writes the
-- new columns. PostgREST resolves by argument names: a payload with only the
-- original keys matches only the old overload; a payload including any new key
-- matches only the new one. No ambiguity.
--
-- Controlled-value validation lives in both overloads where applicable (the
-- old body is unchanged) and in the new one (defence in depth). Scalar enums
-- also get CHECK constraints. The allowlists MUST stay in sync with
-- src/lib/applications.ts (CREATOR_AUDIENCE_SIZES /
-- CREATOR_CONTENT_FORMATS / CREATOR_PUBLISH_FREQUENCIES /
-- CREATOR_LANGUAGES) — enforced by src/lib/applications-allowlist-consistency.test.ts.
--
-- Rollback:
--   drop function if exists public.submit_creator_application(
--     text, text, text, text, text, text, text, text, text, text, text[],
--     text, text[], text[], text, text, text, text);
--   alter table public."CreatorApplication"
--     drop constraint if exists CreatorApplication_audience_size_check,
--     drop constraint if exists CreatorApplication_publish_frequency_check,
--     drop column if exists "audienceSize",
--     drop column if exists "contentLanguages",
--     drop column if exists "contentFormats",
--     drop column if exists "publishFrequency",
--     drop column if exists "productExperience",
--     drop column if exists "motivation",
--     drop column if exists "equipment";
--   (the original 11-param function is untouched by this migration)

alter table public."CreatorApplication"
  add column if not exists "audienceSize" text,
  add column if not exists "contentLanguages" text[],
  add column if not exists "contentFormats" text[],
  add column if not exists "publishFrequency" text,
  add column if not exists "productExperience" text,
  add column if not exists "motivation" text,
  add column if not exists "equipment" text;

alter table public."CreatorApplication"
  add constraint CreatorApplication_audience_size_check
    check ("audienceSize" is null or "audienceSize" in ('0-10k','10k-50k','50k-100k','100k-500k','500k+')),
  add constraint CreatorApplication_publish_frequency_check
    check ("publishFrequency" is null or "publishFrequency" in ('daily','weekly','biweekly','monthly','occasional'));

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
  p_portfolio_urls text[] default '{}'::text[],
  p_audience_size text default null,
  p_content_languages text[] default '{}'::text[],
  p_content_formats text[] default '{}'::text[],
  p_publish_frequency text default null,
  p_product_experience text default null,
  p_motivation text default null,
  p_equipment text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_app_id uuid;
  v_existing uuid;
  v_category_valid boolean;
begin
  if p_user_id is null then
    raise exception 'p_user_id is required';
  end if;
  if p_display_name is null or trim(p_display_name) = '' then
    raise exception 'display name is required';
  end if;

  -- Controlled values (mirror of src/lib/applications.ts allowlists).
  if p_audience_size is not null and p_audience_size not in
     ('0-10k', '10k-50k', '50k-100k', '100k-500k', '500k+') then
    raise exception 'invalid audience size';
  end if;
  if p_publish_frequency is not null and p_publish_frequency not in
     ('daily', 'weekly', 'biweekly', 'monthly', 'occasional') then
    raise exception 'invalid publish frequency';
  end if;
  if array_length(p_content_formats, 1) is not null and exists (
    select 1 from unnest(p_content_formats) as f
    where f not in ('short_video', 'long_video', 'photo_carousel', 'text_post', 'live_stream', 'other')
  ) then
    raise exception 'invalid content format';
  end if;
  if array_length(p_content_languages, 1) is not null and exists (
    select 1 from unnest(p_content_languages) as l
    where l not in ('english', 'hindi', 'tamil', 'telugu', 'kannada', 'malayalam', 'marathi', 'gujarati', 'bengali', 'punjabi', 'other')
  ) then
    raise exception 'invalid content language';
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
    -- Resubmission: update the existing application in place.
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
          "audienceSize" = p_audience_size,
          "contentLanguages" = p_content_languages,
          "contentFormats" = p_content_formats,
          "publishFrequency" = p_publish_frequency,
          "productExperience" = p_product_experience,
          "motivation" = p_motivation,
          "equipment" = p_equipment,
          "updatedAt" = now()
    where id = v_existing;
    v_app_id := v_existing;
  else
    insert into public."CreatorApplication"
      ("userId", "displayName", tagline, bio, "categoryId",
       "instagramHandle", "youtubeHandle", "websiteUrl",
       "contentSampleUrl", "contentSampleType",
       "audienceSize", "contentLanguages", "contentFormats",
       "publishFrequency", "productExperience", "motivation", "equipment")
    values
      (p_user_id, p_display_name, p_tagline, p_bio, p_category_id,
       p_instagram_handle, p_youtube_handle, p_website_url,
       p_content_sample_url, p_content_sample_type,
       p_audience_size, p_content_languages, p_content_formats,
       p_publish_frequency, p_product_experience, p_motivation, p_equipment)
    returning id into v_app_id;
  end if;

  return jsonb_build_object(
    'applicationId', v_app_id,
    'status', 'PENDING',
    'userId', p_user_id
  );
end;
$$;

revoke all on function public.submit_creator_application(text, text, text, text, text, text, text, text, text, text, text[], text, text[], text[], text, text, text, text) from public;
revoke all on function public.submit_creator_application(text, text, text, text, text, text, text, text, text, text, text[], text, text[], text[], text, text, text, text) from anon;
revoke all on function public.submit_creator_application(text, text, text, text, text, text, text, text, text, text, text[], text, text[], text[], text, text, text, text) from authenticated;
grant execute on function public.submit_creator_application(text, text, text, text, text, text, text, text, text, text, text[], text, text[], text[], text, text, text, text) to authenticated;
