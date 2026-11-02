create table if not exists public."BrandApplication" (
  id uuid primary key default gen_random_uuid(),
  "userId" text not null references public."User"("id") on delete cascade,
  status text not null default 'PENDING'
    check (status in ('PENDING','APPROVED','REJECTED')),
  "brandName" text not null check (char_length(btrim("brandName")) between 3 and 80),
  website text check (website is null or char_length(btrim(website)) between 3 and 200),
  category text check (category is null or char_length(btrim(category)) > 0),
  "contactEmail" text not null
    check ("contactEmail" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  pitch text check (pitch is null or char_length(btrim(pitch)) <= 240),
  "rejectionReason" text check ("rejectionReason" is null or char_length(btrim("rejectionReason")) > 0),
  "reviewedById" text references public."User"("id"),
  "reviewedAt" timestamptz,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  constraint "BrandApplication_rejected_needs_reason"
    check (status <> 'REJECTED' or "rejectionReason" is not null)
);
create index if not exists "BrandApplication_user_idx" on public."BrandApplication"("userId");
create index if not exists "BrandApplication_status_idx" on public."BrandApplication"(status, "createdAt");
-- THE invariant: at most one pending row per user, enforced by the DB itself.
create unique index if not exists "BrandApplication_pending_uniq"
  on public."BrandApplication"("userId") where status = 'PENDING';

alter table public."BrandApplication" enable row level security;
revoke all on public."BrandApplication" from anon, authenticated;
grant select on public."BrandApplication" to authenticated;
grant select, insert, update, delete on public."BrandApplication" to service_role;
create policy "BrandApplication: users read own application"
  on public."BrandApplication" for select to authenticated
  using (auth.uid()::text = "userId");

alter table public."User"
  add column if not exists "onboardingIntent" text
  check ("onboardingIntent" is null or "onboardingIntent" in ('CREATOR','BRAND'));

create or replace function public.set_my_onboarding_intent(p_intent text)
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
  if p_intent is not null and p_intent not in ('CREATOR','BRAND') then
    raise exception 'Unknown intent';
  end if;
  update public."User"
     set "onboardingIntent" = p_intent
   where id = v_uid;
  if not found then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;
end
$function$;

revoke all on function public.set_my_onboarding_intent(text) from public, anon;
grant execute on function public.set_my_onboarding_intent(text) to authenticated, service_role;

create or replace function public.brand_profile_complete(p_user_id text)
returns boolean
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  -- self-or-service only: an authenticated caller may not probe other users.
  if auth.uid() is not null and p_user_id is distinct from auth.uid()::text then
    return false;
  end if;
  return exists (
    select 1 from public."BrandProfile" bp
    where bp."userId" = p_user_id
      and btrim(coalesce(bp."brandName", '')) <> ''
  );
end;
$$;
revoke all on function public.brand_profile_complete(text) from public, anon;
grant execute on function public.brand_profile_complete(text) to authenticated, service_role;

create or replace function public.submit_brand_application(
  p_user_id text,
  p_brand_name text,
  p_website text,
  p_category text,
  p_contact_email text,
  p_pitch text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_role text;
  v_recent bigint;
  v_earliest timestamptz;
  v_dup integer;
  v_id uuid;
begin
  -- (a) THE IDOR pin — the exact check the creator twin is missing.
  if auth.uid() is null or p_user_id is distinct from auth.uid()::text then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;
  -- (b) eligibility: ADMIN/SUSPENDED rejected (role must be USER|CREATOR)
  select u."role" into v_role from public."User" u where u."id" = p_user_id;
  if v_role is null or v_role not in ('USER','CREATOR') then
    raise exception 'Your account is not eligible to apply.';
  end if;
  -- (c) validate + trim all five fields (same bounds as the column checks;
  --     contactEmail regex identical to the DDL check) — raise with the field name:
  --     'Brand name must be 3–80 characters.' / 'Enter a valid website (e.g. yourbrand.com).'
  --     / 'Choose a category.' / 'Enter a valid contact email.' / 'Pitch must be 10–240 characters.'
  if char_length(btrim(coalesce(p_brand_name, ''))) not between 3 and 80 then
    raise exception 'Brand name must be 3–80 characters.';
  end if;
  if char_length(btrim(coalesce(p_website, ''))) not between 3 and 200 then
    raise exception 'Enter a valid website (e.g. yourbrand.com).';
  end if;
  if btrim(coalesce(p_category, '')) = '' then
    raise exception 'Choose a category.';
  end if;
  if btrim(coalesce(p_contact_email, '')) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Enter a valid contact email.';
  end if;
  if char_length(btrim(coalesce(p_pitch, ''))) not between 10 and 240 then
    raise exception 'Pitch must be 10–240 characters.';
  end if;
  -- (d) rolling rate cap, spec D5: <= 3 submissions / 30 days
  select count(*) into v_recent from public."BrandApplication"
   where "userId" = p_user_id and "createdAt" >= now() - interval '30 days';
  if v_recent >= 3 then
    select min("createdAt") into v_earliest from public."BrandApplication"
     where "userId" = p_user_id and "createdAt" >= now() - interval '30 days';
    raise exception 'Application limit reached — you can apply again after %.',
      to_char(v_earliest + interval '30 days', 'YYYY-MM-DD');
  end if;
  -- (e) duplicate pending (friendly pre-check)
  select 1 into v_dup from public."BrandApplication"
   where "userId" = p_user_id and status = 'PENDING';
  if found then raise exception 'A review is already in progress for your application.'; end if;
  -- (f) duplicate brand name against existing profiles
  v_dup := (
    select 1 from public."BrandProfile" bp
    where lower(btrim(bp."brandName")) = lower(btrim(p_brand_name))
    and bp."userId" <> p_user_id
    limit 1
  );
  if v_dup is not null then raise exception 'A brand with that name already exists. Please choose a different one.'; end if;
  -- (g) insert, with the partial-unique race mapped to the same friendly message
  begin
    insert into public."BrandApplication" ("userId","brandName",website,category,"contactEmail",pitch)
    values (p_user_id, btrim(p_brand_name), btrim(p_website), btrim(p_category),
            btrim(p_contact_email), btrim(p_pitch))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'A review is already in progress for your application.';
  end;
  -- (g) in-app notifications, one transaction (spec §12)
  insert into public."Notification" ("id","userId",type,title,body,"isRead","createdAt",data)
  values (gen_random_uuid()::text, p_user_id, 'ACCOUNT_UPDATE',
          'Brand application submitted',
          'We received your application. Our team reviews every submission and will email you the decision.',
          false, now(), jsonb_build_object('kind','brand_application','applicationId', v_id));
  insert into public."Notification" ("id","userId",type,title,body,"isRead","createdAt",data)
  select gen_random_uuid()::text, a."id", 'ACCOUNT_UPDATE', 'New brand application',
         left(btrim(p_brand_name),80) || ' applied to sell on Getnayi.', false, now(),
         jsonb_build_object('kind','brand_application','applicationId', v_id)
  from public."User" a where a."role" = 'ADMIN' or a."isAdmin" = true;
  -- (h) audit (spec §5)
  insert into public."AuditLog" (id, "userId", action, entity, "entityId", metadata)
  values (gen_random_uuid()::text, p_user_id, 'BRAND_APPLICATION_SUBMITTED',
          'BrandApplication', v_id::text, jsonb_build_object('brandName', btrim(p_brand_name)));
  return jsonb_build_object('applicationId', v_id, 'status', 'PENDING', 'userId', p_user_id);
end;
$$;

revoke all on function public.submit_brand_application(text, text, text, text, text, text) from public, anon;
grant execute on function public.submit_brand_application(text, text, text, text, text, text) to authenticated, service_role;

create or replace function public.get_my_brand_application()
returns table(
  id uuid,
  "brandName" text,
  website text,
  category text,
  "contactEmail" text,
  pitch text,
  status text,
  "rejectionReason" text,
  "reviewedAt" timestamptz,
  "createdAt" timestamptz,
  "updatedAt" timestamptz
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select ba.id, ba."brandName", ba.website, ba.category, ba."contactEmail", ba.pitch,
         ba.status, ba."rejectionReason", ba."reviewedAt", ba."createdAt", ba."updatedAt"
  from public."BrandApplication" ba
  where ba."userId" = auth.uid()::text
  order by ba."createdAt" desc
  limit 1;
$$;

revoke all on function public.get_my_brand_application() from public;
revoke all on function public.get_my_brand_application() from anon;
grant execute on function public.get_my_brand_application() to authenticated, service_role;

create or replace function public.get_my_account_paths()
returns jsonb language sql stable security definer set search_path to 'public'
as $$
  select jsonb_build_object(
    'intent', u."onboardingIntent",
    'role', u."role",
    'brandApplication', (
      select jsonb_build_object('status', ba.status, 'rejectionReason', ba."rejectionReason",
                                'createdAt', ba."createdAt")
      from public."BrandApplication" ba where ba."userId" = u."id"
      order by ba."createdAt" desc limit 1),
    'creatorApplication', (
      select jsonb_build_object('status', ca.status, 'createdAt', ca."createdAt")
      from public."CreatorApplication" ca where ca."userId" = u."id"
      order by ca."createdAt" desc limit 1)
  )
  from public."User" u where u."id" = auth.uid()::text;
$$;
revoke all on function public.get_my_account_paths() from public, anon;
grant execute on function public.get_my_account_paths() to authenticated, service_role;

create or replace function public.review_brand_application(
  p_id uuid,
  p_decision text,
  p_feedback text,
  p_admin_user_id text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_app public."BrandApplication"%ROWTYPE;
  v_role text;
begin
  if p_id is null then raise exception 'application id is required'; end if;
  if p_decision is null or p_decision not in ('APPROVE','REJECT') then raise exception 'invalid decision'; end if;
  if p_decision = 'REJECT' and coalesce(btrim(p_feedback), '') = '' then
    raise exception 'Feedback is required to reject an application';
  end if;
  select * into v_app from public."BrandApplication" where id = p_id for update;   -- row lock
  if not found then raise exception 'application not found'; end if;
  if v_app.status <> 'PENDING' then
    raise exception 'Application is already %', v_app.status;                      -- 2nd concurrent reviewer
  end if;
  if not exists (select 1 from public."User" u
                 where u."id" = p_admin_user_id and (u."isAdmin" = true or u."role" = 'ADMIN')) then
    raise exception 'only an admin can review brand applications';                 -- defense-in-depth
  end if;
  select u."role" into v_role from public."User" u where u."id" = v_app."userId";
  if v_role not in ('USER','CREATOR') then
    raise exception 'Applicant no longer eligible';                                -- SUSPENDED/ADMIN applicants
  end if;
  if p_decision = 'APPROVE' then
    update public."BrandApplication"
       set status = 'APPROVED', "reviewedById" = p_admin_user_id, "reviewedAt" = now(), "updatedAt" = now()
     where id = p_id;
    update public."User" set role = 'BRAND'
     where id = v_app."userId" and role in ('USER','CREATOR');                     -- CREATOR -> BRAND conversion
    if not found then raise exception 'Applicant no longer eligible'; end if;      -- 0 rows => whole txn aborts
  else
    update public."BrandApplication"
       set status = 'REJECTED', "rejectionReason" = btrim(p_feedback),
           "reviewedById" = p_admin_user_id, "reviewedAt" = now(), "updatedAt" = now()
     where id = p_id;
  end if;
  insert into public."AuditLog" (id, "userId", action, entity, "entityId", metadata)
  values (gen_random_uuid()::text, v_app."userId", 'BRAND_APPLICATION_REVIEWED', 'BrandApplication',
          p_id::text, jsonb_build_object('decision', p_decision, 'reviewedBy', p_admin_user_id,
                                         'feedback', left(coalesce(p_feedback, ''), 500)));
  insert into public."Notification" ("id","userId",type,title,body,"isRead","createdAt",data)
  values (gen_random_uuid()::text, v_app."userId", 'ACCOUNT_UPDATE',
          case when p_decision = 'APPROVE' then 'Brand application approved'
               else 'Brand application needs changes' end,
          case when p_decision = 'APPROVE'
               then 'Your brand account is ready. Complete your brand profile to start posting deals.'
               else left(btrim(p_feedback), 400) end,
          false, now(),
          jsonb_build_object('kind','brand_application','applicationId', p_id, 'decision', p_decision));
  return jsonb_build_object('applicationId', p_id, 'userId', v_app."userId",
         'status', case when p_decision = 'APPROVE' then 'APPROVED' else 'REJECTED' end,
         'applicantEmail', (select u.email from public."User" u where u."id" = v_app."userId"));
end;
$$;

revoke all on function public.review_brand_application(uuid, text, text, text) from public;
revoke all on function public.review_brand_application(uuid, text, text, text) from anon;
revoke all on function public.review_brand_application(uuid, text, text, text) from authenticated;
grant execute on function public.review_brand_application(uuid, text, text, text) to service_role;
