-- 202610290002_identity_verification.sql
-- Identity verification-request system (SP2).
-- Corrections applied:
--   (1) review RPC execution revoked from PUBLIC/anon/authenticated; granted to service_role only.
--   (2) submit RPC granted to authenticated only; admin id never trusted from request body.
--   (3) User.id is text; all FKs use text -- BrandProfile.id is text (verified 2026-10-30).
--   (4) Both 'IDENTITY' and 'BUSINESS' types are supported; check constraint allows both.
--   (5) no unique constraint on (userId)/(userId,type); soft dedup in submit RPC only.
--   (6) is_admin() re-checked in-body as defence-in-depth.
--   (7) protect_user_isverified() trigger preserved unchanged.
--   (8) SECURITY DEFINER does NOT change auth.role() inside; review RPC is INVOKER
--       and is called by service_role (admin app's createAdminClient), which is what
--       makes the User.isVerified write pass the trigger's auth.role()=service_role check.
--   (9) state transitions are explicit + idempotent; revocation reconciles.
--   (10) storage bucket DDL + RLS for private evidence (new bucket, no precedent).
--
-- Apply via Supabase SQL editor / MCP. NOT safe for `prisma db push`.

-- =====================================================================
-- Part 1: Brand-level verification flag on BrandProfile
-- =====================================================================
alter table public."BrandProfile"
 add column if not exists "isBrandVerified" boolean not null default false;
create index if not exists "BrandProfile_isBrandVerified_idx"
 on public."BrandProfile"("isBrandVerified") where "isBrandVerified";

-- =====================================================================
-- Part 2: The VerificationRequest table
-- =====================================================================
create table if not exists public."VerificationRequest" (
 id              uuid primary key default gen_random_uuid(),
 "userId"        text  not null references public."User"("id") on delete cascade,
 type            text  not null check (type in ('IDENTITY','BUSINESS')),
 status          text  not null default 'PENDING'
                 check (status in ('PENDING','APPROVED','REJECTED','REVOKED')),
 "brandProfileId" text references public."BrandProfile"("id") on delete set null,
 "evidenceRef"   text  not null,
 "documentType"  text,
 "adminNote"     text,
 feedback        text,
 "reviewedById"  text  references public."User"("id"),
 "reviewedAt"    timestamptz,
 "revokedAt"     timestamptz,
 "revokedById"   text  references public."User"("id"),
 "createdAt"     timestamptz not null default now(),
 "updatedAt"     timestamptz not null default now()
);
create index if not exists "VerificationRequest_user_idx" on public."VerificationRequest"("userId");
create index if not exists "VerificationRequest_status_idx" on public."VerificationRequest"("type","status","createdAt");

alter table public."VerificationRequest" enable row level security;
revoke all on public."VerificationRequest" from anon, authenticated;
grant select, insert, update, delete on public."VerificationRequest" to service_role;

drop policy if exists "VerificationRequest: users read own requests" on public."VerificationRequest";
create policy "VerificationRequest: users read own requests"
 on public."VerificationRequest" for select
 to authenticated
 using (auth.uid() is not null and auth.uid()::text = "userId");

-- =====================================================================
-- Part 3: Private evidence storage (new bucket, no precedent)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('verification-documents', 'verification-documents', false, 10485760)
on conflict (id) do nothing;

-- RLS policies on storage.objects for owner-only access to evidence.
-- Note: storage.objects is owned by supabase_storage_admin; these policies
-- are applied via the standard RLS grant mechanism.
-- DROP IF EXISTS first for idempotency (policies can't be CREATE IF NOT EXISTS).
drop policy if exists "verification-documents: owner reads own evidence" on storage.objects;
create policy "verification-documents: owner reads own evidence"
 on storage.objects for select
 to authenticated
 using (bucket_id = 'verification-documents'
        and auth.uid() is not null
        and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "verification-documents: owner inserts own evidence" on storage.objects;
create policy "verification-documents: owner inserts own evidence"
 on storage.objects for insert
 to authenticated
 with check (bucket_id = 'verification-documents'
         and auth.uid() is not null
         and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "verification-documents: owner deletes own evidence" on storage.objects;
create policy "verification-documents: owner deletes own evidence"
 on storage.objects for delete
 to authenticated
 using (bucket_id = 'verification-documents'
         and auth.uid()::text = (storage.foldername(name))[1]);

grant select, insert, update, delete on storage.objects to service_role;
grant select on storage.buckets to service_role;

-- Content-type guard: only allow image/PDF MIME types in this bucket.
-- Using a boolean expression instead of the `implies` operator (not supported in PG 17).
create or replace function public.storage_verification_mime_check()
returns trigger
language plpgsql
as $$
begin
  if NEW.bucket_id = 'verification-documents'
     and NEW.mime_type not in ('image/jpeg','image/png','application/pdf','image/jp2','image/heic') then
    raise exception 'Unsupported MIME type for verification documents: %', NEW.mime_type;
  end if;
  return NEW;
end;
$$;
-- Attach the trigger (CREATE TRIGGER IF NOT EXISTS for idempotency)
drop trigger if exists verification_document_mime on storage.objects;
create trigger verification_document_mime
 before insert on storage.objects
 for each row
 execute function public.storage_verification_mime_check();

-- =====================================================================
-- Part 4: Submit RPC (user side -- SECURITY DEFINER, derived identity)
-- =====================================================================
create or replace function public.submit_identity_verification(
 p_type text,
 p_document_type text,
 p_document_ref text,
 p_brand_profile_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
 v_uid text := auth.uid()::text;
 v_dup text;
 v_row public."VerificationRequest"%ROWTYPE;
 v_obj_owner text;
begin
 if v_uid is null then raise exception 'Unauthorized'; end if;
 if p_type is null then raise exception 'type is required'; end if;
 if p_type not in ('IDENTITY','BUSINESS') then
   raise exception 'unsupported verification type: %', p_type;
 end if;
 if coalesce(btrim(p_document_ref), '') = '' then
   raise exception 'evidence reference is required';
 end if;
 -- Business-ownership check (for BUSINESS type -- reserved for future use).
 if p_type = 'BUSINESS' and p_brand_profile_id is not null then
   perform 1 from public."BrandProfile" bp
   where bp."id" = p_brand_profile_id and bp."userId" = v_uid;
   if not found then raise exception 'No eligible brand profile for this user'; end if;
 end if;
 if p_type = 'IDENTITY' and p_brand_profile_id is not null then
   raise exception 'brandProfileId only valid for BUSINESS type';
 end if;
 -- Verify evidence object exists in private bucket and belongs to applicant.
 -- The storage.objects RLS SELECT runs under the caller's JWT (auth.uid() = applicant),
 -- so even though the function is SECURITY DEFINER, the ownership check is enforced.
 select (storage.foldername(name))[1]
 into v_obj_owner
 from storage.objects
 where bucket_id = 'verification-documents' and name = p_document_ref;
 if v_obj_owner is null then
   raise exception 'Evidence document not found or not accessible';
 end if;
 if v_obj_owner <> v_uid then
   raise exception 'Evidence does not belong to the requesting user';
 end if;
 -- Soft dedup -- reject a second PENDING request.
 select id into v_dup from public."VerificationRequest"
 where "userId" = v_uid and type = p_type and status = 'PENDING' limit 1;
 if v_dup is not null then
   raise exception 'A verification request is already pending for this type.';
 end if;
 insert into public."VerificationRequest"(
   "userId", type, "documentType", "evidenceRef", "brandProfileId"
 ) values (
   v_uid, p_type, p_document_type, p_document_ref, p_brand_profile_id
 )
 returning id, status, "createdAt" into v_row.id, v_row.status, v_row."createdAt";
 insert into public."AuditLog"(id, "userId", action, entity, "entityId", metadata)
 values (gen_random_uuid()::text, v_uid, 'VERIFICATION_REQUEST_SUBMITTED',
         'VerificationRequest', v_row.id::text,
         jsonb_build_object('type', p_type, 'documentType', coalesce(p_document_type,'')));
 return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'createdAt', v_row."createdAt");
exception
 when unique_violation then
   raise exception 'A verification request is already pending.';
end;
$$;

revoke all on function public.submit_identity_verification(text,text,text,text) from public, anon;
grant execute on function public.submit_identity_verification(text,text,text,text) to authenticated, service_role;

-- =====================================================================
-- Part 5: Review RPC (admin side -- SECURITY INVOKER, service_role only)
-- =====================================================================
create or replace function public.review_identity_verification(
 p_id uuid,
 p_decision text,
 p_feedback text,
 p_admin_user_id text
)
returns jsonb
language plpgsql
security invoker
set search_path to 'public', 'pg_temp'
as $$
declare
 v_req public."VerificationRequest"%ROWTYPE;
begin
 if p_id is null then raise exception 'id is required'; end if;
 if p_decision not in ('APPROVE','REJECT','REVOKE') then
   raise exception 'invalid decision: %', p_decision;
 end if;
 -- Defence-in-depth admin re-check (mirrors review_brand_application:261).
 if not exists (select 1 from public."User"
                where id = p_admin_user_id and ("isAdmin" = true or role = 'ADMIN')) then
   raise exception 'only an admin can review verification requests';
 end if;
 if p_decision = 'REJECT' and coalesce(btrim(p_feedback),'') = '' then
   raise exception 'feedback is required for rejection';
 end if;

 select * into v_req from public."VerificationRequest" where id = p_id for update nowait;
 if not found then raise exception 'request not found'; end if;

 if p_decision = 'APPROVE' then
   if v_req.status in ('REJECTED','REVOKED') then
     raise exception 'cannot re-%s a %s request', p_decision, v_req.status;
   end if;
   if v_req.status = 'APPROVED' then
     return jsonb_build_object('id', v_req.id, 'status', 'APPROVED');
   end if;
   update public."VerificationRequest"
   set status = 'APPROVED', "reviewedById" = p_admin_user_id, "reviewedAt" = now(),
       "adminNote" = left(coalesce(p_feedback,''), 1000), "updatedAt" = now()
   where id = p_id;
   if v_req.type = 'IDENTITY' then
     update public."User" set "isVerified" = true where id = v_req."userId";
   end if;
   if v_req.type = 'BUSINESS' and v_req."brandProfileId" is not null then
     update public."BrandProfile" set "isBrandVerified" = true where id = v_req."brandProfileId";
   end if;

 elsif p_decision = 'REJECT' then
   if v_req.status not in ('PENDING','APPROVED') then
     raise exception 'cannot reject a % request', v_req.status;
   end if;
   update public."VerificationRequest"
   set status = 'REJECTED', feedback = left(p_feedback, 500),
       "reviewedById" = p_admin_user_id, "reviewedAt" = now(), "updatedAt" = now()
   where id = p_id;
   -- REJECT never flips User/BrandProfile.

 elsif p_decision = 'REVOKE' then
   if v_req.status <> 'APPROVED' then
     raise exception 'cannot revoke a % request', v_req.status;
   end if;
   update public."VerificationRequest"
   set status = 'REVOKED', "revokedById" = p_admin_user_id, "revokedAt" = now(), "updatedAt" = now()
   where id = p_id;
   -- Reconciliation: only clear flag if no other APPROVED row supports it.
   if v_req.type = 'IDENTITY' then
     if not exists (select 1 from public."VerificationRequest"
                    where "userId" = v_req."userId" and type = 'IDENTITY' and status = 'APPROVED' limit 1) then
       update public."User" set "isVerified" = false where id = v_req."userId";
     end if;
   end if;
   if v_req.type = 'BUSINESS' and v_req."brandProfileId" is not null then
     if not exists (select 1 from public."VerificationRequest"
                    where "brandProfileId" = v_req."brandProfileId" and type = 'BUSINESS' and status = 'APPROVED' limit 1) then
       update public."BrandProfile" set "isBrandVerified" = false where id = v_req."brandProfileId";
     end if;
   end if;
 end if;

 insert into public."AuditLog"(id, "userId", action, entity, "entityId", metadata)
 values (gen_random_uuid()::text, p_admin_user_id, 'verification.request.review',
         'VerificationRequest', p_id::text,
         jsonb_build_object('decision', p_decision, 'feedback', coalesce(p_feedback,''),
                            'applicant', v_req."userId"));

 if v_req."userId" is not null then
   insert into public."Notification"(
     "id","userId",type,title,body,"isRead","createdAt",data
   ) values (
     gen_random_uuid()::text, v_req."userId", 'ACCOUNT_UPDATE',
     'Verification request ' || p_decision,
     'Your identity verification request was ' || lower(p_decision) ||
     case when p_decision = 'REJECT' then (': ' || left(p_feedback, 500)) else '.' end,
     false, now(),
     jsonb_build_object('kind','verification','requestId', v_req.id::text,
                        'decision', p_decision, 'feedback', coalesce(p_feedback,''))
   );
 end if;

 return jsonb_build_object('id', v_req.id, 'status',
   case when p_decision='APPROVE' then 'APPROVED'
        when p_decision='REJECT' then 'REJECTED'
        when p_decision='REVOKE' then 'REVOKED' end);
end;
$$;

-- Correction: revoke execution from PUBLIC/anon/authenticated; grant to service_role only.
revoke all on function public.review_identity_verification(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.review_identity_verification(uuid,text,text,text) to service_role;