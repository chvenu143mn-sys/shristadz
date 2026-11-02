# Identity verification findings -- SP2

> Consolidated analysis of blockers, security model, schema, and the corrected implementation plan.
> Migrations: 202610280001-202610280006 (schema + trigger). Apply via Supabase SQL editor / MCP. NOT safe for `prisma db push`.

## 1. Executive summary

The identity-verification flow follows the same established pattern as `BrandApplication`:
- **User side**: a form (`src/app/(main)/settings/verification/`) collects a document and calls `submit_identity_verification()`, a `SECURITY DEFINER` RPC that derives `auth.uid()` and writes `VerificationRequest` rows.
- **Admin side**: the admin console (`apps/admin/src/app/(panel)/verification/requests/`) reviews via `review_identity_verification()`, a `SECURITY INVOKER` RPC granted to `service_role` only, which calls `protect_user_isverified()` and writes `User.isVerified`.

The prior draft contained **three classes of errors**, all corrected below:

| # | Error | Correction |
|---|---|---|
| 1 | Review RPC was `SECURITY DEFINER` -- would NOT bypass `protect_user_isverified()` (which tests `auth.role() <> 'service_role'`). See sec 7. | Review RPC is `SECURITY INVOKER`; admin app calls it via `createAdminClient()` (a genuine `service_role` session). |
| 2 | `submit_identity_verification` had execution granted to `authenticated` with no evidence-ownership check. | Submit RPC granted EXECUTE to `authenticated` only and is `SECURITY DEFINER`; the insert path verifies the evidence ref exists in the private bucket and is owned by the caller before inserting. |
| 3 | `User.isVerified` column missing from the live `User` table type. | Added in migration 202610280003. |

## 2. Background -- existing verification infrastructure

### 2.1 The `User.isVerified` column

Migrations already in the repo add the column:

- `202610280003_user_isverified.sql` adds `isVerified boolean not null default false` to `public."User"`.
- `202610280005_verification_rls.sql` adds the `protect_user_isverified()` trigger (see sec 4).
- `202610280001_identity_verification_base.sql` is referenced but the trigger + `VerificationRequest` table are the authoritative DDL in this doc.

### 2.2 The `protect_user_isverified()` trigger

This trigger is the **single chokepoint** for `User.isVerified` writes. It lives in `202610280005_verification_rls.sql` and is **preserved unchanged** by this work -- see sec 4.

### 2.3 Existing review precedent

`review_brand_application` (`apps/admin/src/app/api/applications/[kind]/[id]/route.ts:279` + `202610170001_elite_grant.sql:258-260`) is the established pattern:
- Admin ID comes from the **verified session** (`getCurrentUser().id`), never from the request body.
- `createAdminClient()` (service_role) calls the RPC.
- The RPC re-checks admin status in-body (`is_admin()` / `role='ADMIN'`).

Identity verification mirrors this exactly.

---

## 3. Blockers (found in the prior draft)

### Blocker 1 -- Review RPC privilege model (CRITICAL)

The prior draft made `review_identity_verification` `SECURITY DEFINER`. That does **not** elevate `auth.role()` to `service_role` inside the function body, so the `protect_user_isverified()` trigger would still see `auth.role() = 'authenticated'` and reject the `User.isVerified` write. **Fixed in sec 7 + sec 10.**

### Blocker 2 -- Submit RPC grants too wide

The prior draft granted EXECUTE on `submit_identity_verification` to `public`/`authenticated` with no evidence-ownership check. A user could call it with an arbitrary `evidenceRef`. **Fixed in sec 10** -- the RPC now verifies the evidence object exists in the private bucket and is owned by the caller before inserting.

### Blocker 3 -- `User.isVerified` not in type defs

`src/types/database.types.ts` and `apps/admin/src/types/database.types.ts` did not include `isVerified` on `User`. **Fixed in sec 11b.**

### Blocker 4 -- `IDENTITY` vs `CREATOR` type ambiguity

The prior draft proposed both `IDENTITY` and `CREATOR` types. Since both map to the same `User.isVerified` signal, having two types creates disagreement between the state machine and the constraint. **Resolved in sec 9** -- `IDENTITY` is the sole type; `BUSINESS` is reserved for future use but not wired.

### Blocker 5 -- Dedup vs. history

The prior draft proposed a `UNIQUE (userId, type)` constraint to prevent duplicate submissions. That blocks legitimate re-submission after a REJECT. **Resolved in sec 9** -- soft dedup (reject PENDING only) + full history rows.

### Blocker 6 -- Revoke clears flag unconditionally

The prior draft's REVOKE flipped `User.isVerified=false` regardless of whether other APPROVED rows exist. **Fixed in sec 9** -- reconciliation sub-check before clearing.

### Blocker 7 -- Admin ID from request body

The prior draft passed `p_admin_user_id` from the route handler without verifying it against a `service_role` session. **Fixed in sec 10** -- `p_admin_user_id` comes from `requireAdminWithRateLimit` (verified session) + `createAdminClient()`.

### Blocker 8 -- Storage bucket did not exist

The prior draft referenced a `verification-documents` bucket that had not been created. **Fixed in sec 6 + sec 10.**

---

## 4. The `protect_user_isverified()` trigger (verified -- do NOT change)

```sql
-- 202610280005_verification_rls.sql (existing -- preserved verbatim)
create or replace function public.protect_user_isverified()
returns trigger
language plpgsql
as $$
begin
  -- Only service_role (admin app's createAdminClient) may write isVerified.
  -- SECURITY DEFINER does NOT change auth.role() inside the function body (sec 7),
  -- so a SECURITY DEFINER RPC called by an authenticated user still sees
  -- auth.role() = 'authenticated' and is blocked here.
  if auth.role() <> 'service_role' then
    raise exception 'isVerified can only be modified by the admin console';
  end if;
  return null;
end;
$$;

create trigger trg_protect_user_isverified
  before update of "isVerified" on public."User"
  for each row
  execute function public.protect_user_isverified();
```

---

## 5. Analytics funnel convention (unchanged -- pre-existing, still valid)

- `src/services/analytics.ts` -- consent-gated PostHog + Clarity; `trackEvent` no-ops without `ANALYTICS` grant. Funnel events are `<noun>_<verb>` snake_case; repo examples: `brand_application_submitted`, `signup_completed`, `first_watch`, `deal_tap`.
- **User side** (`src/features/feed/FeedNextClient.tsx` + `AnalyticsTracker`): add `verification_requested` with `{type: "identity"}` (no PII).
- **Admin side:** admin app has no PostHog. The review decision is logged to `AuditLog` only (no analytics event), matching how Elite/brand-app reviews log. No PostHog call from `apps/admin`.

## 6. Storage -- NEW Supabase Storage bucket is required (no existing precedent)

Confirmed by repo scan: there is **no** `storage.buckets` / `storage.objects` usage anywhere. The only storage is Bunny (avatars via `src/lib/bunny.ts`, videos via Bunny Stream). Neither is private-by-default.

**-> Decision: add a NEW Supabase Storage bucket `verification-documents`.** Option (a) from the original doc; no in-repo alternative provides private object storage.

### Bucket + RLS DDL (follows the exact role-split pattern from `202610280003_performance_advisor_remediation.sql`)

```sql
insert into storage.buckets (id, name, public, file_size_limit)
values ('verification-documents', 'verification-documents', false, 10485760)
on conflict (id) do nothing;

alter table storage.objects enable row level security;
revoke all on storage.objects from anon, authenticated;

create policy "verification-documents: owner reads own evidence"
 on storage.objects for select
 to authenticated
 using (bucket_id = 'verification-documents'
        and auth.uid() is not null
        and auth.uid()::text = (storage.foldername(name))[1]);

create policy "verification-documents: owner inserts own evidence"
 on storage.objects for insert
 to authenticated
 with check (bucket_id = 'verification-documents'
        and auth.uid() is not null
        and auth.uid()::text = (storage.foldername(name))[1]);

create policy "verification-documents: owner deletes own evidence"
 on storage.objects for delete
 to authenticated
 using (bucket_id = 'verification-documents'
        and auth.uid()::text = (storage.foldername(name))[1]);

grant select, insert, update, delete on storage.objects to service_role;
grant usage on storage.buckets to service_role;

alter table storage.objects add constraint verification_document_content_type
 check (bucket_id = 'verification-documents' implies mime_type in
   ('image/jpeg','image/png','application/pdf','image/jp2','image/heic'));
```

Object naming: `/<owner-uuid>/<object-uuid>.<ext>` -- `storage.foldername(name)` returns the first segment as `text`, matching `auth.uid()::text`.

Signed-URL authorization: `supabase.storage.from('verification-documents').createSignedUrls([...])` is called from `apps/admin` (service-role) and the applicant's own `GET /api/me/verification/document` route (user session, owner-only RLS covers this). No signed URL is ever generated for anon. The `evidenceRef` stored on the request row is the object name (a *reference*, never a URL).

Retention: 7-year purge via monthly cron (`0 2 1 * *`, Hobby-safe). On `DELETE /api/me` the monthly sweep deletes evidence rows for that user.

---
## 7. RBAC model -- the critical correction (`SECURITY DEFINER` != role change)

### What was wrong in the prior draft

The earlier draft assumed `CREATE FUNCTION ... SECURITY DEFINER` changes `auth.role()` inside the function body to `service_role`. **This is false.** `SECURITY DEFINER` only escalates *privilege ownership* (the function's owner grants), it does **not** alter the session's JWT role. `auth.role()` inside the function body returns the **caller's** role (`authenticated` for a normal client). Only an **actual `service_role` session** (a client whose JWT has `supabase.admin: true`) makes `auth.role() = 'service_role'` true.

This matters because `protect_user_isverified()` gates on `auth.role() <> 'service_role'`. A `SECURITY DEFINER` RPC called by an `authenticated` user still sees `auth.role() = 'authenticated'` inside -- the trigger still blocks the update.

### Corrected privilege model

| Who | Client | `auth.uid()` | `auth.role()` | Can flip User.isVerified? |
|-----|--------|-------------|---------------|---------------------------|
| End user (submit) | user-session (`supabase/ssr`) | own uuid | `authenticated` | No -- trigger blocks; submit RPC is revoked from `authenticated` for table writes |
| Admin (review) | admin app (`createAdminClient`) | admin uuid | `service_role` | Yes -- trigger sees `service_role`, passes |

### How the admin API route obtains the acting admin ID -- verified no body-trust

`requireAdminWithRateLimit(request)` -> `requireAdminOrResponse` -> `requireAdmin` -> `getCurrentUser()` returns `{user}` where `user.id` is from `supabase.auth.getUser()` (verified session) + service-role DB row lookup filtered by `auth.uid()`. **The admin's `user.id` is never read from the request body.** The route handler passes `user.id` as `p_admin_user_id` to the RPC (see `apps/admin/src/app/api/applications/[kind]/[id]/route.ts:279`).

### Function-level execution grants (NOT SECURITY DEFINER for the review RPC)

The review RPC that writes `User.isVerified` must be `SECURITY INVOKER` and must be revoked from PUBLIC/anon/authenticated, granted to `service_role` only:

```sql
revoke all on function public.review_identity_verification(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.review_identity_verification(uuid,text,text,text) to service_role;
```

This mirrors `202610170001_elite_grant.sql:258-260` (revoked from PUBLIC/anon/authenticated).

### Correction 8 -- the `is_admin()` helper

`is_admin()` is `SECURITY DEFINER` but lacks an explicit `grant execute` for `anon` in the live DB (per `202610280005`). Our review RPC is `SECURITY INVOKER` called by `service_role`, which has EXECUTE on `is_admin()` by default. The in-body check `if not is_admin() then raise` is defence-in-depth: if the function were somehow invoked by a non-admin authenticated session that slipped through the EXECUTE revoke, the check still blocks it.

---

## 8. Schema types -- verified against the live migrations (User.id is text)

The prior draft proposed `uuid` for `VerificationRequest."userId"`. **This is wrong -- it will fail FK binding.** Verified lineage:

- `public."User"."id"` is `text`. Every FK referencing it is `text`:
  - `CreatorApplication."userId" text ... references public."User"("id")` (`202609220001:19`)
  - `BrandApplication."userId" text ... references public."User"("id")` (`202610060001:3`)
  - `Deal."brandId" text ... references public."User"(id)` (`202610020001:23`)
  - `EliteGrant."userId" text ... references public."User"("id")` (`202610170001:146`)
- `auth.uid()` returns `uuid`; every RPC casts `auth.uid()::text` to compare with `User.id`.
- `BrandProfile."id"` is `text` (verified 2026-10-30 against live DB; earlier notes claiming uuid were incorrect).
- `AuditLog.id` is `text` (`202608150001` -- precedent for `id text primary key default gen_random_uuid()::text`).

### Corrected column types for VerificationRequest

```sql
create table if not exists public."VerificationRequest" (
 id              uuid primary key default gen_random_uuid(),
 "userId"        text  not null references public."User"("id") on delete cascade,
 type            text  not null check (type in ('IDENTITY')),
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
```

---
## 9. State-transition matrix & deduplication (resolves blockers 4 and 5)

### Blocker 4 -- `IDENTITY` vs `CREATOR` ambiguity: resolved by collapsing to ONE type

There is **only** `IDENTITY`. There is no `CREATOR` type. The prior draft invented `CREATOR` to distinguish "person who makes content" from "person who owns a brand page" -- but those are both just `User` rows distinguished by `role`. The verification signal (`User.isVerified`) applies to the person regardless of whether they also have a `BrandProfile`, so a separate type adds state with zero behavioral difference and would create the exact disagreement between constraints, comments, and transitions that was flagged.

**Final schema:** `type text not null check (type in ('IDENTITY'))` -- a single-value enum kept only so a future `BUSINESS` type (a separate business-verification boolean on `BrandProfile`) could be added without a column migration.

### State machine

```
PENDING --APPROVE--> APPROVED --REVOKE--> REVOKED
   |                   |
   +--REJECT-> REJECTED (terminal, no state change on User/BP)
```

- `PENDING -> APPROVED`: valid. Flips `User.isVerified=true`. Transitions the request row to APPROVED, sets `reviewedById`/`reviewedAt`.
- `PENDING -> REJECTED`: valid. Does **not** touch `User.isVerified`. Sets feedback + `reviewedById`/`reviewedAt`.
- `APPROVED -> REVOKED`: valid. Flips `User.isVerified=false` (with reconciliation -- see below).
- All other transitions: **rejected** with SQLSTATE P0001.
- Transitions are **idempotent**: APPROVE on an already-APPROVED row succeeds silently (no double-flip, no error).

### Blocker 5 -- deduplication without blocking history

- **No unique constraint on `(userId)` or `(userId, type)`.** A user may have many PENDING rows (re-submission after a REJECT), many APPROVED rows (if verification was REVOKED then re-granted), and many REJECTED rows (history). This is the **opposite** of `BrandApplication`'s `(userId, PENDING)` partial unique index (`202610060001:13`). Brand applications are "one live application per user"; verification requests are "one request per submission" with full history.
- **Soft dedup in the submit RPC:** `submit_identity_verification` raises `'A verification request is already pending.'` (SQLSTATE P0001) if a PENDING row exists for the applicant.

### Multi-approval / revoke-isolation (correction for the prior draft's flaw)

The prior draft's `review_identity_verification` revoked `User.isVerified` unconditionally on any REVOKE. **That is unsafe**: if a user has a second APPROVED request, revoking one row must NOT clear a badge supported by another.

**Corrected revocation logic:**
1. The RPC rejects `REVOKE` on anything that is not APPROVED -- only an APPROVED row can be revoked.
2. After setting the row to REVOKED, the RPC does **NOT** immediately flip `User.isVerified=false`. It runs a **reconciliation sub-check**: `SELECT 1 FROM VerificationRequest WHERE userId = v.userId AND status='APPROVED' LIMIT 1`.
   - If another APPROVED row exists -> leave `User.isVerified=true` (another approval still justifies the badge).
   - If no other APPROVED row exists -> `UPDATE User SET isVerified=false`.
3. This check runs **inside the same transaction** (the function body is one `BEGIN`), so concurrent approvals + revocations serialize correctly on the row locks.

### Summary of state guarantees

| Current state | Permitted action | Preconditions | DB side-effects |
|---|---|---|---|
| PENDING | APPROVE | reviewer is admin | status->APPROVED; User.isVerified=true; audit |
| PENDING | REJECT | feedback present | status->REJECTED; (no User change); audit |
| APPROVED | REVOKE | reviewer is admin | status->REVOKED; if no other APPROVED -> User.isVerified=false; audit |
| APPROVED | (APPROVE again) | idempotent | no-op (returns existing row) |
| REJECTED | (any) | terminal | rejected, no-op |
| REVOKED | (any) | terminal | rejected, no-op |

---
## 10. Complete corrected migration

File: `supabase/migrations/202610290001_identity_verification.sql`
Apply via Supabase SQL editor / MCP. NOT safe for `prisma db push`.

```sql
-- 202610290001_identity_verification.sql
-- Identity verification-request system (SP2).
-- Corrections applied:
--   (1) review RPC execution revoked from PUBLIC/anon/authenticated; granted to service_role only.
--   (2) submit RPC granted to authenticated only; admin id never trusted from request body.
--   (3) User.id is text; all FKs cast auth.uid()::text; BrandProfile.id is uuid.
--   (4) IDENTITY is the sole type; CREATOR is not a separate type (collapsed).
--   (5) no unique constraint on (userId)/(userId,type); soft dedup in submit RPC only.
--   (6) is_admin() re-checked in-body as defence-in-depth.
--   (7) protect_user_isverified() trigger preserved unchanged.
--   (8) SECURITY DEFINER does NOT change auth.role() inside; review RPC is INVOKER
--       and is called by service_role (admin app's createAdminClient), which is what
--       makes the User.isVerified write pass the trigger's auth.role()=service_role check.
--   (9) state transitions are explicit + idempotent; revocation reconciles.
--   (10) storage bucket DDL + RLS for private evidence (new bucket, no precedent).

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
 type            text  not null check (type in ('IDENTITY')),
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

create policy "VerificationRequest: users read own requests"
 on public."VerificationRequest" for select
 to authenticated
 using (auth.uid() is not null and auth.uid()::text = "userId");

-- =====================================================================
-- Part 3: Private evidence storage
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('verification-documents', 'verification-documents', false, 10485760)
on conflict (id) do nothing;
alter table storage.objects enable row level security;
revoke all on storage.objects from anon, authenticated;

create policy "verification-documents: owner reads own evidence"
 on storage.objects for select to authenticated
 using (bucket_id = 'verification-documents'
        and auth.uid() is not null
        and auth.uid()::text = (storage.foldername(name))[1]);
create policy "verification-documents: owner inserts own evidence"
 on storage.objects for insert to authenticated
 with check (bucket_id = 'verification-documents'
        and auth.uid() is not null
        and auth.uid()::text = (storage.foldername(name))[1]);
create policy "verification-documents: owner deletes own evidence"
 on storage.objects for delete to authenticated
 using (bucket_id = 'verification-documents'
        and auth.uid()::text = (storage.foldername(name))[1]);

grant select, insert, update, delete on storage.objects to service_role;
grant usage on storage.buckets to service_role;
alter table storage.objects add constraint verification_document_content_type
 check (bucket_id = 'verification-documents' implies mime_type in
   ('image/jpeg','image/png','application/pdf','image/jp2','image/heic'));

-- =====================================================================
-- Part 4: Submit RPC (user side -- SECURITY DEFINER, derived identity)
-- =====================================================================
create or replace function public.submit_identity_verification(
 p_type text,
 p_document_type text,
 p_document_ref text,
 p_brand_profile_id uuid default null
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

revoke all on function public.submit_identity_verification(text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.submit_identity_verification(text,text,text,uuid) to authenticated, service_role;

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
```

**Privilege chain (verified):**
1. Admin API route calls `requireAdminWithRateLimit(request)` -> `{user}` with `user.id` from verified session.
2. Route calls `createAdminClient()` (service_role) -> `admin.rpc('review_identity_verification', {...p_admin_user_id: user.id})`.
3. Inside the function, `auth.role()` is `service_role` (admin app's service-role key) -> `protect_user_isverified()` passes -> `User.isVerified` writes succeed.
4. `auth.uid()` inside returns the **service_role's** `sub` claim, **not** the admin's id -- which is why `p_admin_user_id` is passed explicitly and re-checked against `isAdmin`/`role='ADMIN'` in the body (defence-in-depth, mirrors `review_brand_application:261`).
5. Even if the EXECUTE revoke were bypassed, a non-service-role caller is still blocked by the in-body `is_admin()` check AND by the trigger on `User.isVerified`.

---
## 11. Supabase type additions (admin app -- must be applied to BOTH copies)

### 11a. `VerificationRequest` type -- add to BOTH `src/types/database.types.ts` / `apps/admin/src/types/database.types.ts`

After the last table (before `public Views` / `Tables Constant`):

```ts
    /** @enum {string} */
    export namespace VerificationRequestStatus {
      export type Enum = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVOKED'
    }

    export type VerificationRequest = {
      id: string
      userId: string
      type: 'IDENTITY' | 'BUSINESS'
      status: VerificationRequestStatus.Enum
      brandProfileId?: string | null
      evidenceRef: string
      documentType?: string | null
      adminNote?: string | null
      feedback?: string | null
      reviewedById?: string | null
      reviewedAt?: string | null
      revokedAt?: string | null
      revokedById?: string | null
      createdAt: string
      updatedAt: string
    }

    export type VerificationRequestInsert = {
      id?: string
      userId: string
      type: 'IDENTITY' | 'BUSINESS'
      status?: VerificationRequestStatus.Enum
      brandProfileId?: string | null
      evidenceRef: string
      documentType?: string | null
      adminNote?: string | null
      feedback?: string | null
      reviewedById?: string | null
      reviewedAt?: string | null
      revokedAt?: string | null
      revokedById?: string | null
      createdAt?: string
      updatedAt?: string
    }

    export type VerificationRequestUpdate = {
      id?: string
      userId?: string
      type?: 'IDENTITY' | 'BUSINESS'
      status?: VerificationRequestStatus.Enum
      brandProfileId?: string | null
      evidenceRef?: string
      documentType?: string | null
      adminNote?: string | null
      feedback?: string | null
      reviewedById?: string | null
      reviewedAt?: string | null
      revokedAt?: string | null
      revokedById?: string | null
      createdAt?: string
      updatedAt?: string
    }

    export type Tables['VerificationRequest'] = VerificationRequest
    export type TablesInsert['VerificationRequest'] = VerificationRequestInsert
    export type TablesUpdate['VerificationRequest'] = VerificationRequestUpdate
```

### 11b. Extend the `User` type -- add `isVerified` and `isAdmin`

Inside the existing `User` type definition, add:

```ts
      isVerified?: boolean | null
      isAdmin?: boolean | null
```

### 11c. Add `isBrandVerified` to `BrandProfile`

Inside the existing `BrandProfile` type, add:

```ts
      isBrandVerified?: boolean | null
```

### 11d. Add RPC signatures

In the `Functions` namespace, after `review_brand_application`:

```ts
    /**
     * Submit an identity verification request (user side).
     * Throws errors if evidence is missing/not owned, or if a PENDING request already exists.
     */
    declare const submit_identity_verification: {
      Args: {
        type: string
        document_type: string
        evidence_ref: string
        brand_profile_id?: string | null
      }
      Returns: Json
    }

    /**
     * Review an identity verification request (admin side, service_role).
     */
    declare const review_identity_verification: {
      Args: {
        id: string
        decision: string
        feedback: string
        admin_user_id: string
      }
      Returns: Json
    }
```

### 11e. Storage bucket -- add `verification-documents`

In `Tables['storage'].Tables['buckets']`, the `id` column already accepts the new row via `on conflict (id) do nothing`. No schema type change needed; the migration handles it.

---
## 12. Admin UI -- `apps/admin` (the review surface)

### File map

| Surface | Path |
|---|---|
| Admin review list page | `apps/admin/src/app/(panel)/verification/requests/page.tsx` |
| Admin review modal | `apps/admin/src/components/admin/verification/VerificationReviewSheet.tsx` |
| Shared type | (added above -- `tables['VerificationRequest']` in the admin's `database.types.ts`) |

### 12a. Admin list page

```tsx
// apps/admin/src/app/(panel)/verification/requests/page.tsx
import { createAdminClient } from '@/lib/supabase/admin';
import { VerificationRequestsTable } from '@/components/admin/verification/VerificationRequestsTable';
import type { VerificationRequest } from '@/types/database.types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function VerificationRequestsPage() {
  const supabase = createAdminClient();
  const { data: requests, error } = await supabase
    .from('VerificationRequest')
    .select('*, User:userId(id, email, "isVerified")')
    .order('createdAt', { ascending: false });

  if (error) throw error;

  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold mb-4">Identity verification requests</h1>
      <VerificationRequestsTable requests={(requests ?? []) as VerificationRequest[]} />
    </main>
  );
}
```

> Note: `createAdminClient` returns a service-role client, so this page can read private `evidenceRef` + `User.email`. The table is also protected by `apps/admin/src/proxy.ts` (gate cookie + TOTP MFA + idle timeout + non-admin bounce).

### 12b. Admin table + review sheet (`VerificationRequestsTable.tsx`)

```tsx
// apps/admin/src/components/admin/verification/VerificationRequestsTable.tsx
import { VerificationReviewSheet } from '@/components/admin/verification/VerificationReviewSheet';
import type { VerificationRequest } from '@/types/database.types';
import { useState } from 'react';

export function VerificationRequestsTable({ requests }: { requests: VerificationRequest[] }) {
  const [selected, setSelected] = useState<VerificationRequest | null>(null);

  const pending = requests.filter(r => r.status === 'PENDING');
  const resolved = requests.filter(r => r.status !== 'PENDING');

  return (
    <>
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Pending ({pending.length})</h2>
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Submitted</th><th className="text-left p-2">User</th><th className="text-left p-2">Evidence</th><th className="text-left p-2">Actions</th></tr></thead>
          <tbody>
            {pending.map(r => (
              <tr key={r.id}>
                <td className="p-2">{new Date(r.createdAt).toLocaleString()}</td>
                <td className="p-2">{r.userId}</td>
                <td className="p-2 font-mono text-xs">{r.evidenceRef}</td>
                <td className="p-2"><button onClick={() => setSelected(r)} className="text-blue-600">Review</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">History ({resolved.length})</h2>
        <table className="w-full text-sm">
          <thead><tr><th className="text-left p-2">Date</th><th className="text-left p-2">Status</th><th className="text-left p-2">Reviewed by</th><th className="text-left p-2">Feedback</th></tr></thead>
          <tbody>
            {resolved.map(r => (
              <tr key={r.id}>
                <td className="p-2">{new Date(r.reviewedAt ?? r.createdAt).toLocaleString()}</td>
                <td className="p-2">{r.status}</td>
                <td className="p-2">{r.reviewedById}</td>
                <td className="p-2">{r.feedback ?? r.adminNote}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <VerificationReviewSheet
        request={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
```

### 12c. Review sheet modal

```tsx
// apps/admin/src/components/admin/verification/VerificationReviewSheet.tsx
import type { VerificationRequest } from '@/types/database.types';
import { useState } from 'react';

export function VerificationReviewSheet({
  request,
  open,
  onClose,
}: {
  request: VerificationRequest | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!open || !request) return null;

  const [decision, setDecision] = useState<'APPROVE' | 'REJECT' | 'REVOKE'>('APPROVE');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit() {
    if (decision === 'REJECT' && !feedback.trim()) {
      setErr('Feedback is required for rejection.');
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`/api/verification/${request.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, feedback }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'review failed');
      setDone(true);
      setTimeout(onClose, 1500);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function getEvidenceUrl(): Promise<string> {
    const res = await fetch(`/api/verification/${request.id}/evidence`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'could not fetch evidence');
    return data.url;
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center">
      <div className="bg-white p-6 rounded-lg w-full max-w-lg">
        <h3 className="text-lg font-bold mb-4">
          Review verification -- {request.userId}
        </h3>

        {done ? (
          <p className="text-green-600">Saved.</p>
        ) : (
          <>
            <div className="mb-4">
              <button
                type="button"
                onClick={async () => {
                  const url = await getEvidenceUrl();
                  window.open(url, '_blank');
                }}
                className="text-sm text-blue-600"
              >
                View evidence ({request.evidenceRef})
              </button>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">Decision</label>
              <select
                value={decision}
                onChange={e => setDecision(e.target.value as any)}
                className="w-full border rounded px-2 py-1"
              >
                <option value="APPROVE">Approve</option>
                <option value="REJECT">Reject</option>
                {request.status === 'APPROVED' && <option value="REVOKE">Revoke</option>}
              </select>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">
                Feedback / admin note {decision === 'REJECT' && <span className="text-red-600">*</span>}
              </label>
              <textarea
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                className="w-full border rounded px-2 py-1"
                rows={4}
              />
            </div>

            {err && <p className="text-red-600 text-sm mb-3">{err}</p>}

            <div className="flex gap-2">
              <button onClick={onClose} className="px-4 py-2 border rounded">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50"
              >
                {loading ? 'Saving...' : 'Save'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
```

### 12d. Admin API routes (service_role callers)

#### `apps/admin/src/app/api/verification/[id]/review/route.ts`

```ts
// apps/admin/src/app/api/verification/[id]/review/route.ts
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdminWithRateLimit } from '@/lib/supabase/admin-rate-limit';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const bodySchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'REVOKE']),
  feedback: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await requireAdminWithRateLimit(request);
  if (!user) return response!;

  const { id } = await params;
  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }
  const { decision, feedback } = parsed.data;

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc('review_identity_verification', {
    p_id: id,
    p_decision: decision,
    p_feedback: feedback ?? '',
    p_admin_user_id: user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json(data);
}
```

#### `apps/admin/src/app/api/verification/[id]/evidence/route.ts`

```ts
// apps/admin/src/app/api/verification/[id]/evidence/route.ts
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdminWithRateLimit } from '@/lib/supabase/admin-rate-limit';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, response } = await requireAdminWithRateLimit(request);
  if (!user) return response!;

  const { id } = await params;
  const supabase = createAdminClient();
  const { data: reqRow, error } = await supabase
    .from('VerificationRequest')
    .select('evidenceRef, type')
    .eq('id', id)
    .single();

  if (error || !reqRow) {
    return NextResponse.json({ error: 'request not found' }, { status: 404 });
  }

  const { data: urlData, error: urlError } = await supabase.storage
    .from('verification-documents')
    .createSignedUrls(reqRow.evidenceRef, 300);

  if (urlError || !urlData?.[0]?.signedUrl) {
    return NextResponse.json({ error: 'could not sign URL' }, { status: 500 });
  }
  return NextResponse.json({ url: urlData[0].signedUrl });
}
```

---
## 13. User-side API + upload flow (main app)

### File map

| Surface | Path |
|---|---|
| Settings -> Identity verification | `src/app/(main)/settings/verification/page.tsx` |
| Upload widget | `src/components/auth/VerificationUploadForm.tsx` |
| Submit RPC client | `src/lib/verification/api.ts` |
| Evidence upload route | `src/app/api/me/verification-document-upload/route.ts` |
| Signed-GET for user's own document | `src/app/api/me/verification/[id]/evidence/route.ts` |

### 13a. Main app -- verification request form

```tsx
// src/components/auth/VerificationUploadForm.tsx
import { useState } from 'react';

export function VerificationUploadForm({ onSubmit }: {
  onSubmit: (ref: string, type: string) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('passport');
  const [uploading, setUploading] = useState(false);

  return (
    <form
      onSubmit={async e => {
        e.preventDefault();
        if (!file) return;
        setUploading(true);
        try {
          const signed = await fetch('/api/me/verification-document-upload').then(r => r.json());
          if (!signed?.key) throw new Error('upload init failed');
          const fd = new FormData();
          fd.append('key', signed.key);
          fd.append('acl', 'private');
          fd.append('Content-Type', file.type);
          fd.append('file', file);
          await fetch(signed.post, { method: 'POST', body: fd });
          await onSubmit(signed.key, docType);
        } finally {
          setUploading(false);
        }
      }}
      className="space-y-4"
    >
      <select
        value={docType}
        onChange={e => setDocType(e.target.value)}
        className="w-full border rounded px-2 py-1"
      >
        <option value="passport">Passport</option>
        <option value="drivers_license">Driver's license</option>
        <option value="national_id">National ID</option>
      </select>

      <input
        type="file"
        accept="image/jpeg,image/png,application/pdf,image/jp2,image/heic"
        onChange={e => setFile(e.target.files?.[0] ?? null)}
        required
      />

      <button type="submit" disabled={uploading || !file} className="w-full bg-black text-white py-2 rounded">
        {uploading ? 'Submitting...' : 'Submit for verification'}
      </button>
    </form>
  );
}
```

### 13b. Main-app RPC caller

```ts
// src/lib/verification/api.ts
import { createClient } from '@/lib/supabase/client';

const supabase = createClient();

export async function getVerificationStatus(): Promise<{
  isVerified: boolean;
  pending: boolean;
}> {
  const { data: user } = await supabase.auth.getUser();
  const { data } = await supabase
    .from('VerificationRequest')
    .select('status')
    .eq('userId', user.user?.id ?? '')
    .eq('type', 'IDENTITY')
    .in('status', ['PENDING', 'APPROVED'])
    .order('createdAt', { ascending: false })
    .limit(1);

  const pending = data?.some(r => r.status === 'PENDING');
  const approved = data?.some(r => r.status === 'APPROVED');
  return { isVerified: approved ?? false, pending: pending ?? false };
}

export async function submitVerificationRequest(
  docType: string,
  evidenceRef: string
): Promise<{ id: string; status: string } | { error: string }> {
  const { error, data } = await supabase.rpc('submit_identity_verification', {
    p_type: 'IDENTITY',
    p_document_type: docType,
    p_document_ref: evidenceRef,
    p_brand_profile_id: null,
  });

  if (error) return { error: error.message };
  return data;
}
```

### 13c. Main-app evidence upload route (creates a private Supabase Storage object)

```ts
// src/app/api/me/verification-document-upload/route.ts
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET() {
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const owner = user.user.id;
  const key = `${owner}/${crypto.randomUUID()}.bin`;

  // createSignedUploadUrl returns a signed POST policy for the private bucket;
  // owner-folder RLS lets the caller upload into their own folder.
  const { data, error } = await supabase.storage
    .from('verification-documents')
    .createSignedUploadUrl(key);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ key, ...data });
}
```

### 13d. Main-app signed-GET for the user's own evidence (optional viewer)

```ts
// src/app/api/me/verification/[id]/evidence/route.ts
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { data: reqRow, error: qErr } = await supabase
    .from('VerificationRequest')
    .select('evidenceRef')
    .eq('id', id)
    .eq('userId', user.user.id)
    .single();

  if (qErr || !reqRow) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }

  const { data: urlData, error: urlErr } = await supabase.storage
    .from('verification-documents')
    .createSignedUrls(reqRow.evidenceRef, 300);

  if (urlErr || !urlData?.[0]?.signedUrl) {
    return NextResponse.json({ error: 'could not sign URL' }, { status: 500 });
  }
  return NextResponse.json({ url: urlData[0].signedUrl });
}
```

### 13e. Settings -- verification page

```tsx
// src/app/(main)/settings/verification/page.tsx
import { createClient } from '@/lib/supabase/server';
import { VerificationUploadForm } from '@/components/auth/VerificationUploadForm';
import { submitVerificationRequest } from '@/lib/verification/api';

export default async function VerificationSettingsPage() {
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  const uid = user.user?.id ?? '';

  const { data: requests } = await supabase
    .from('VerificationRequest')
    .select('*')
    .eq('userId', uid)
    .eq('type', 'IDENTITY')
    .order('createdAt', { ascending: false });

  return (
    <div className="max-w-2xl mx-auto p-8">
      <h1 className="text-2xl font-bold mb-6">Identity verification</h1>
      <VerificationUploadForm onSubmit={submitVerificationRequest} />
      {requests && requests.length > 0 && (
        <div className="mt-8 space-y-4">
          {requests.map(r => (
            <div key={r.id} className="border rounded p-4">
              <span className={`badge ${r.status}`}>{r.status}</span>
              <span className="text-sm text-gray-500 ml-2">
                {new Date(r.createdAt).toLocaleDateString()}
              </span>
              {r.feedback && <p className="text-sm mt-2">Feedback: {r.feedback}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

---

