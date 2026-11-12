-- 2026-11-07 — Creator application RPC hardening + resubmission semantics
--
-- P0 (root cause): the old submit_creator_application (11 params) was
-- auth-pinned by 202610060002 (SP1 IDOR fix): `if v_uid is null or
-- p_user_id is distinct from v_uid then raise exception 'Unauthorized'`.
-- That guard is correct — the "P0001 Unauthorized" observed on staging is
-- that pin firing for any non-self caller (service role, cross-user). The
-- old RPC is healthy for its legitimate caller (verified live on staging).
-- The real gaps are:
--   1. submit_creator_application_v2 has NO pin — any authenticated user can
--      write an application for another user (reproduced live on staging).
--   2. v2 resubmission requires every parameter, so omitted fields are
--      overwritten with NULL — the contract should be presence-aware:
--      omitted = preserve, explicit null/blank = clear, supplied = update.
--   3. No repo call site uses the old RPC (the route calls v2; the e2e
--      IDOR test is the only other reference). With v2 pinned, the old RPC
--      is superseded — it is removed here (controlled removal; evidence in
--      docs/testing/STAGING_VALIDATION_2026-11-06.md).
--   4. get_my_creator_application did not return the screening fields, so a
--      resubmission could not prefill them.
--   5. portfolioUrls was accepted by the RPCs but never persisted.
--
-- Rollback:
--   create or replace function public.submit_creator_application(...) —
--     restore the 11-param pinned definition from 202610060002.
--   create or replace function public.submit_creator_application_v2(...) —
--     restore the 18-param signature (202611060002) if ever needed.
--   alter table public."CreatorApplication" drop column if exists "portfolioUrls";

-- 1) Persist portfolioUrls (was accepted, never stored).
alter table public."CreatorApplication"
  add column if not exists "portfolioUrls" text[];

-- 2) v2: single JSONB payload, auth-pinned, presence-aware merge.
drop function if exists public.submit_creator_application_v2(
  text, text, text, text, text, text, text, text, text, text, text[],
  text, text[], text[], text, text, text, text
);

create or replace function public.submit_creator_application_v2(p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  v_user_id text;
  v_display_name text;
  v_tagline text;
  v_bio text;
  v_category_id text;
  v_instagram_handle text;
  v_youtube_handle text;
  v_website_url text;
  v_content_sample_url text;
  v_content_sample_type text;
  v_portfolio_urls text[] := '{}';
  v_audience_size text;
  v_content_languages text[] := '{}';
  v_content_formats text[] := '{}';
  v_publish_frequency text;
  v_product_experience text;
  v_motivation text;
  v_equipment text;
  v_app_id uuid;
  v_existing uuid;
  v_category_valid boolean;
begin
  -- Auth pin (same rule as submit_brand_application and the old
  -- submit_creator_application): only the authenticated caller may submit for
  -- themselves.
  if v_uid is null or p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  v_user_id := p_data->>'p_user_id';
  if v_uid is distinct from v_user_id then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  v_display_name := p_data->>'p_display_name';
  if v_display_name is null or trim(v_display_name) = '' then
    raise exception 'display name is required';
  end if;

  -- Presence-aware optional fields: a present key with a non-null value
  -- updates; JSON null or an empty string clears; a missing key preserves the
  -- existing row (resubmission) or stays default (first submission).
  if p_data ? 'p_tagline' then v_tagline := nullif(p_data->>'p_tagline', ''); end if;
  if p_data ? 'p_bio' then v_bio := nullif(p_data->>'p_bio', ''); end if;
  if p_data ? 'p_category_id' then v_category_id := nullif(p_data->>'p_category_id', ''); end if;
  if p_data ? 'p_instagram_handle' then v_instagram_handle := nullif(p_data->>'p_instagram_handle', ''); end if;
  if p_data ? 'p_youtube_handle' then v_youtube_handle := nullif(p_data->>'p_youtube_handle', ''); end if;
  if p_data ? 'p_website_url' then v_website_url := nullif(p_data->>'p_website_url', ''); end if;
  if p_data ? 'p_content_sample_url' then v_content_sample_url := nullif(p_data->>'p_content_sample_url', ''); end if;
  if p_data ? 'p_content_sample_type' then v_content_sample_type := nullif(p_data->>'p_content_sample_type', ''); end if;
  if p_data ? 'p_audience_size' then v_audience_size := nullif(p_data->>'p_audience_size', ''); end if;
  if p_data ? 'p_publish_frequency' then v_publish_frequency := nullif(p_data->>'p_publish_frequency', ''); end if;
  if p_data ? 'p_product_experience' then v_product_experience := nullif(p_data->>'p_product_experience', ''); end if;
  if p_data ? 'p_motivation' then v_motivation := nullif(p_data->>'p_motivation', ''); end if;
  if p_data ? 'p_equipment' then v_equipment := nullif(p_data->>'p_equipment', ''); end if;

  if p_data ? 'p_portfolio_urls' then
    if jsonb_typeof(p_data->'p_portfolio_urls') = 'null' then
      v_portfolio_urls := null;
    elsif jsonb_typeof(p_data->'p_portfolio_urls') = 'array' then
      v_portfolio_urls := (
        select coalesce(array_agg(x), '{}')
        from jsonb_array_elements_text(p_data->'p_portfolio_urls') x
      );
    else
      raise exception 'invalid portfolio urls';
    end if;
  end if;

  if p_data ? 'p_content_languages' then
    if jsonb_typeof(p_data->'p_content_languages') = 'null' then
      v_content_languages := null;
    elsif jsonb_typeof(p_data->'p_content_languages') = 'array' then
      v_content_languages := (
        select coalesce(array_agg(x), '{}')
        from jsonb_array_elements_text(p_data->'p_content_languages') x
      );
    else
      raise exception 'invalid content language';
    end if;
  end if;

  if p_data ? 'p_content_formats' then
    if jsonb_typeof(p_data->'p_content_formats') = 'null' then
      v_content_formats := null;
    elsif jsonb_typeof(p_data->'p_content_formats') = 'array' then
      v_content_formats := (
        select coalesce(array_agg(x), '{}')
        from jsonb_array_elements_text(p_data->'p_content_formats') x
      );
    else
      raise exception 'invalid content format';
    end if;
  end if;

  -- Controlled values (mirror of src/lib/applications.ts allowlists).
  if v_audience_size is not null and v_audience_size not in
     ('0-10k', '10k-50k', '50k-100k', '100k-500k', '500k+') then
    raise exception 'invalid audience size';
  end if;
  if v_publish_frequency is not null and v_publish_frequency not in
     ('daily', 'weekly', 'biweekly', 'monthly', 'occasional') then
    raise exception 'invalid publish frequency';
  end if;
  if v_content_formats is not null and exists (
    select 1 from unnest(v_content_formats) as f
    where f not in ('short_video', 'long_video', 'photo_carousel', 'text_post', 'live_stream', 'other')
  ) then
    raise exception 'invalid content format';
  end if;
  if v_content_languages is not null and exists (
    select 1 from unnest(v_content_languages) as l
    where l not in ('english', 'hindi', 'tamil', 'telugu', 'kannada', 'malayalam', 'marathi', 'gujarati', 'bengali', 'punjabi', 'other')
  ) then
    raise exception 'invalid content language';
  end if;

  -- Validate category exists if provided.
  if v_category_id is not null then
    select exists(select 1 from public."Category" where id = v_category_id) into v_category_valid;
    if not v_category_valid then
      raise exception 'invalid category';
    end if;
  end if;

  -- Find existing application in PENDING or REVIEW state.
  select id into v_existing
  from public."CreatorApplication"
  where "userId" = v_user_id
    and status in ('PENDING', 'REVIEW')
  order by "createdAt" desc
  limit 1;

  if v_existing is not null then
    -- Resubmission: only present keys touch the row; missing keys preserve.
    update public."CreatorApplication" set
      "displayName" = v_display_name,
      tagline = case when p_data ? 'p_tagline' then v_tagline else tagline end,
      bio = case when p_data ? 'p_bio' then v_bio else bio end,
      "categoryId" = case when p_data ? 'p_category_id' then v_category_id else "categoryId" end,
      "instagramHandle" = case when p_data ? 'p_instagram_handle' then v_instagram_handle else "instagramHandle" end,
      "youtubeHandle" = case when p_data ? 'p_youtube_handle' then v_youtube_handle else "youtubeHandle" end,
      "websiteUrl" = case when p_data ? 'p_website_url' then v_website_url else "websiteUrl" end,
      "contentSampleUrl" = case when p_data ? 'p_content_sample_url' then v_content_sample_url else "contentSampleUrl" end,
      "contentSampleType" = case when p_data ? 'p_content_sample_type' then v_content_sample_type else "contentSampleType" end,
      "portfolioUrls" = case when p_data ? 'p_portfolio_urls' then v_portfolio_urls else "portfolioUrls" end,
      "audienceSize" = case when p_data ? 'p_audience_size' then v_audience_size else "audienceSize" end,
      "contentLanguages" = case when p_data ? 'p_content_languages' then v_content_languages else "contentLanguages" end,
      "contentFormats" = case when p_data ? 'p_content_formats' then v_content_formats else "contentFormats" end,
      "publishFrequency" = case when p_data ? 'p_publish_frequency' then v_publish_frequency else "publishFrequency" end,
      "productExperience" = case when p_data ? 'p_product_experience' then v_product_experience else "productExperience" end,
      "motivation" = case when p_data ? 'p_motivation' then v_motivation else motivation end,
      "equipment" = case when p_data ? 'p_equipment' then v_equipment else equipment end,
      "updatedAt" = now()
    where id = v_existing;
    v_app_id := v_existing;
  else
    insert into public."CreatorApplication"
      ("userId", "displayName", tagline, bio, "categoryId",
       "instagramHandle", "youtubeHandle", "websiteUrl",
       "contentSampleUrl", "contentSampleType",
       "portfolioUrls", "audienceSize", "contentLanguages", "contentFormats",
       "publishFrequency", "productExperience", "motivation", "equipment")
    values
      (v_user_id, v_display_name, v_tagline, v_bio, v_category_id,
       v_instagram_handle, v_youtube_handle, v_website_url,
       v_content_sample_url, v_content_sample_type,
       v_portfolio_urls, v_audience_size, v_content_languages, v_content_formats,
       v_publish_frequency, v_product_experience, v_motivation, v_equipment)
    returning id into v_app_id;
  end if;

  return jsonb_build_object(
    'applicationId', v_app_id,
    'status', 'PENDING',
    'userId', v_user_id
  );
end;
$$;

revoke all on function public.submit_creator_application_v2(jsonb) from public;
revoke all on function public.submit_creator_application_v2(jsonb) from anon;
revoke all on function public.submit_creator_application_v2(jsonb) from authenticated;
grant execute on function public.submit_creator_application_v2(jsonb) to authenticated;

-- 3) Remove the superseded 11-param RPC (no repo call site remains; the
--     e2e IDOR test moves to v2, which now carries the same pin).
drop function if exists public.submit_creator_application(
  text, text, text, text, text, text, text, text, text, text, text[]
);

-- 4) get_my_creator_application returns the screening fields so the
--     resubmission form can prefill them. The OUT-parameter row type changed,
--     so DROP first (create or replace rejects changed return types).
drop function if exists public.get_my_creator_application();
create function public.get_my_creator_application()
returns table(
  id uuid,
  "displayName" text,
  tagline text,
  bio text,
  "categoryId" text,
  "categoryName" text,
  "instagramHandle" text,
  "youtubeHandle" text,
  "websiteUrl" text,
  "contentSampleUrl" text,
  "contentSampleType" text,
  "portfolioUrls" text[],
  "audienceSize" text,
  "contentLanguages" text[],
  "contentFormats" text[],
  "publishFrequency" text,
  "productExperience" text,
  "motivation" text,
  "equipment" text,
  status text,
  "reviewedAt" timestamptz,
  "rejectionReason" text,
  "createdAt" timestamptz,
  "updatedAt" timestamptz
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select ca.id, ca."displayName", ca.tagline, ca.bio, ca."categoryId",
         c."name" as "categoryName", ca."instagramHandle", ca."youtubeHandle",
         ca."websiteUrl", ca."contentSampleUrl", ca."contentSampleType",
         ca."portfolioUrls", ca."audienceSize", ca."contentLanguages", ca."contentFormats",
         ca."publishFrequency", ca."productExperience", ca."motivation", ca."equipment",
         ca.status, ca."reviewedAt", ca."rejectionReason", ca."createdAt", ca."updatedAt"
  from public."CreatorApplication" ca
  left join public."Category" c on c.id = ca."categoryId"
  where ca."userId" = auth.uid()::text
  order by ca."createdAt" desc
  limit 1;
$$;

revoke all on function public.get_my_creator_application() from public;
revoke all on function public.get_my_creator_application() from anon;
grant execute on function public.get_my_creator_application() to authenticated, service_role;
