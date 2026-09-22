-- Creator application system.
--
-- Adds a CreatorApplication table so users can apply to become creators
-- without the admin panel needing to manually set role='CREATOR'.
-- The application is created by the user (INSERT on their own row),
-- and reviewed by an admin (UPDATE by service_role only).
--
-- When approved, the application sets role='CREATOR' atomically.
--
-- Rollback:
--   drop table if exists public."CreatorApplication";
--   drop function if exists public.submit_creator_application(text, text, text, text, text, text, text, text, text, text, text[], text);

-- ---------------------------------------------------------------------------
-- 1. CreatorApplication table.
-- ---------------------------------------------------------------------------
create table if not exists public."CreatorApplication" (
  id uuid primary key default gen_random_uuid(),
  "userId" text not null references public."User"("id") on delete cascade,
  "displayName" text not null,
  tagline text,
  bio text,
  "categoryId" text references public."Category"("id"),
  "instagramHandle" text,
  "youtubeHandle" text,
  "websiteUrl" text,
  "contentSampleUrl" text,
  "contentSampleType" text,
  status text not null default 'PENDING'
    check (status = any (array['PENDING','REVIEW','APPROVED','REJECTED'])),
  "reviewedById" text references public."User"("id"),
  "reviewedAt" timestamptz,
  "rejectionReason" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists "CreatorApplication_user_idx" on public."CreatorApplication"("userId");
create index if not exists "CreatorApplication_status_idx" on public."CreatorApplication"(status, "createdAt");

alter table public."CreatorApplication" enable row level security;

-- Users can read their own application; service_role can do everything.
-- No anon/authenticated policies: default-deny.
revoke all on public."CreatorApplication" from anon, authenticated;
grant select, insert on public."CreatorApplication" to authenticated;
grant select, insert, update, delete on public."CreatorApplication" to service_role;

-- Users can only insert their own application.
create policy "CreatorApplication: users create own application"
  on public."CreatorApplication"
  for insert
  to authenticated
  with check (auth.uid()::text = "userId");

-- Users can only read their own application.
create policy "CreatorApplication: users read own application"
  on public."CreatorApplication"
  for select
  to authenticated
  using (auth.uid()::text = "userId");

-- ---------------------------------------------------------------------------
-- 2. submit_creator_application — idempotent application submit.
--    If the user already has a PENDING/REVIEW application, returns its id
--    without creating a duplicate. Otherwise creates (or recreates) one.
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

revoke all on function public.submit_creator_application from public;
revoke all on function public.submit_creator_application from anon;
revoke all on function public.submit_creator_application from authenticated;
grant execute on function public.submit_creator_application to authenticated;

-- ---------------------------------------------------------------------------
-- 3. approve_creator_application — only admins can call this.
--    Sets the user's role to 'CREATOR' and writes a CreatorProfile row
--    from the application data, all in one transaction.
-- ---------------------------------------------------------------------------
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

  update public."User"
    set role = 'CREATOR'
  where id = v_app."userId";

  -- Create or update CreatorProfile from application data.
  insert into public."CreatorProfile"
    ("userId", "displayName", tagline, bio, "categoryId")
  values
    (v_app."userId", v_app."displayName", v_app.tagline, v_app.bio, v_app."categoryId")
  on conflict ("userId") do update set
    "displayName" = excluded."displayName",
    tagline = excluded.tagline,
    bio = excluded.bio,
    "categoryId" = excluded."categoryId";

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

revoke all on function public.approve_creator_application from public;
revoke all on function public.approve_creator_application from anon;
revoke all on function public.approve_creator_application from authenticated;
grant execute on function public.approve_creator_application to service_role;

-- ---------------------------------------------------------------------------
-- 4. reject_creator_application — admins only.
-- ---------------------------------------------------------------------------
create or replace function public.reject_creator_application(
  p_application_id uuid,
  p_admin_user_id text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_app public."CreatorApplication"%ROWTYPE;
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

  -- Verify the admin.
  if not exists (
    select 1 from public."User"
    where id = p_admin_user_id and ("isAdmin" = true or role = 'ADMIN')
  ) then
    raise exception 'only an admin can reject creator applications';
  end if;

  update public."CreatorApplication"
    set status = 'REJECTED',
        "reviewedById" = p_admin_user_id,
        "reviewedAt" = now(),
        "rejectionReason" = p_reason,
        "updatedAt" = now()
  where id = p_application_id;

  return jsonb_build_object(
    'applicationId', v_app.id,
    'userId', v_app."userId",
    'status', 'REJECTED',
    'reason', p_reason,
    'reviewedAt', now()
  );
end;
$$;

revoke all on function public.reject_creator_application from public;
revoke all on function public.reject_creator_application from anon;
revoke all on function public.reject_creator_application from authenticated;
grant execute on function public.reject_creator_application to service_role;

-- ---------------------------------------------------------------------------
-- 5. get_my_creator_application — auth-scoped read for the current user.
--    Returns the user's application (if any) as a single JSON object.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_creator_application()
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
         ca."websiteUrl", ca."contentSampleUrl", ca.status, ca."reviewedAt",
         ca."rejectionReason", ca."createdAt", ca."updatedAt"
  from public."CreatorApplication" ca
  left join public."Category" c on c.id = ca."categoryId"
  where ca."userId" = auth.uid()::text
  order by ca."createdAt" desc
  limit 1;
$$;

revoke all on function public.get_my_creator_application() from public;
revoke all on function public.get_my_creator_application() from anon;
grant execute on function public.get_my_creator_application() to authenticated, service_role;
