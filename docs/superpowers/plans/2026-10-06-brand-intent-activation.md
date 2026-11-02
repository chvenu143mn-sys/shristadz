# SP1 — Brand Intent & Activation — Implementation Plan

**Spec:** `docs/superpowers/specs/2026-10-06-brand-intent-activation-design.md` (approved with 7 conditions, f8c0d89)
**Date:** 2026-10-06 · **Status:** DRAFT for user review — implementation blocked until this plan is approved.
**Runner:** TDD (failing test first), one commit per task, no secrets ever staged.

## 0. Ground rules (from spec §0 + user conditions — non-negotiable)

1. **Selecting Creator or Brand records intent only; role changes ONLY via the review RPC** — pinned by e2e tests T12.
2. Diversion: new users divert after required onboarding; existing users never diverted (Settings entry only).
3. No invented capability booleans. Canonical mechanisms only: capability predicate, `BrandProfile` completeness, application state.
4. `hasCreatorCapability` application branch = **EXISTS any-ever `APPROVED` CreatorApplication row, never "latest"** (spec §6 pinned rule). `brandState` keeps latest-row semantics — the two differ on purpose.
5. Review RPC is service-role-only; admin id always derives from `requireAdminOrResponse().user.id` — never from a request body.
6. Pre-existing §18 findings stay follow-ups; in-scope security fixes only: creator-submit IDOR, capability gate edits, denial copy, §14 Deal RLS hardening.
7. Stage explicit paths only. Never `git add -A`. Untracked `docs/superpowers/{specs,plans}/2026-10-06-consent-preferences*` and commits `1d8f53b` / `c421d94` (parallel consent work) are NOT ours — do not touch.

## 1. Environment prerequisites (executor must confirm before T1)

- Supabase SQL access (SQL editor or MCP) to APPLY migrations — repo rule: hand-authored files, applied manually, never schema-push.
- Dev server `npm run dev` on :3000 with `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ZEPTOMAIL_API_KEY`) for e2e.
- OneDrive note: never build/serve in the repo; if `.next` corrupts (EINVAL/ENOENT), robocopy to `C:\Users\venug\AppData\Local\Temp\opencode\dev`, junction `node_modules`, run there (AGENTS).
- `test:visual` runs against a pristine copy: `$env:VISUAL_APP_DIR='C:\Users\venug\AppData\Local\Temp\opencode\visual'`.

## 2. §19 planning verifications — run these SQL checks FIRST (each pinned to the task that depends on it)

Run in the Supabase SQL editor; paste results into the Findings appendix (bottom) as you go.

| # | SQL | Used by | If the finding differs from expectation |
|---|---|---|---|
| V1 | `select grantee, privilege_type from information_schema.role_table_grants where table_name='Deal' order by grantee, privilege_type;` | T10 (live grant must include `authenticated` for the REST e2e + route insert to work; repo file only declares service_role — do NOT "fix" grants, SP1 hardens policies only) | If `authenticated` has NO insert grant, the existing e2e 201 would already fail → stop and report; the §14 audit premise is wrong |
| V2 | `select column_name, data_type, is_nullable from information_schema.columns where table_name='BrandProfile' order by ordinal_position;` + `select tablename, policyname, cmd, qual, with_check from pg_policies where tablename='BrandProfile';` | T1 (predicate needs exact `userId`/`brandName` names) + T10 `seedBrandProfile` | Adjust column names in the predicate/seed to reality; design unchanged |
| V3 | `select pg_get_functiondef(oid) from pg_proc where proname='get_my_flow_state';` (look for `applicationStatus`) | T6 flow gate edit | Populated → feed it as declared; NOT populated → the capability call below already covers `flow/server.ts:279`; the `FlowRow.applicationStatus` field stays informational (note in Findings) |
| V4 | `select key, value from "AppSetting" where key='creator_approval_required';` | informational (T6) | Missing/false → upload gate open (status quo); code fails closed on read error. No code change either way |
| V5 | Admin session helper | **resolved during planning:** `apps/admin/src/lib/session.ts:101` `requireAdminOrResponse(request?) → {user}` (session-derived, DB-backed role). Reviewer id = `auth.user.id`. | — |

Admin email confirmed: `apps/admin/src/lib/email.ts:34` `sendEmail({to, subject, html})` (ZeptoMail, same as main app). Main email: `src/lib/email.ts:42` same signature.

## 3. File structure (create / modify map)

**New files**

| File | Responsibility |
|---|---|
| `supabase/migrations/202610060001_brand_application.sql` | BrandApplication DDL + partial-unique index + RLS/grants + `User.onboardingIntent` + RPCs (`set_my_onboarding_intent`, `brand_profile_complete`, `submit_brand_application`, `get_my_brand_application`, `get_my_account_paths`, `review_brand_application`) |
| `supabase/migrations/202610060002_creator_capability_idor.sql` | IDOR fix in `submit_creator_application` + capability guard in `save_my_creator_profile` |
| `supabase/migrations/202610060003_deal_post_profile_gate.sql` | `Deal_insert_own` / `Deal_update_own` gain the BrandProfile predicate |
| `src/lib/applications.ts` | Pure validation + error mapping shared by form and API |
| `src/lib/applications.test.ts` | Its tests |
| `src/lib/account-paths.ts` | Pure `brandState` / `creatorPathState` + `getAccountPaths(userId)` fetch (server-only) |
| `src/lib/account-paths.test.ts` | Derivation tests (8 brand cases + creator states + fetch contract) |
| `src/app/api/brand/application/route.ts` | GET my application / POST submit (user-session client, rate-capped, confirmation email) |
| `src/app/api/brand/application/route.test.ts` | Route tests |
| `src/app/api/me/account-paths/route.ts` | GET the §10 status contract (SP3 reuses) |
| `src/app/(main)/brand/application/page.tsx` | Server shell (auth check — required, see T7 — + state resolve) |
| `src/app/(main)/brand/application/BrandApplicationClient.tsx` | Five-state UI (intro/form/pending/needs-changes/approved) |
| `src/app/(main)/brand/application/BrandApplicationClient.test.tsx` | Component tests |
| `src/app/(auth)/onboarding/OnboardingClient.test.tsx` | Path-screen tests |
| `apps/admin/src/app/api/applications/route.ts` | GET merged brand+creator queue (service-role) |
| `apps/admin/src/app/api/applications/route.test.ts` | Queue tests |
| `apps/admin/src/app/api/applications/[kind]/[id]/route.ts` | POST review dispatch (session-derived admin id) |
| `apps/admin/src/app/api/applications/[kind]/[id]/route.test.ts` | Review tests |
| `apps/admin/src/app/(panel)/applications/page.tsx` | Console UI (mirrors deals page components) |
| `tests/e2e/path-screen.spec.ts` | Spec §17 tests 1–3 + never-diverts |
| `tests/e2e/brand-application.spec.ts` | Spec §17 tests 4–11 (+ creator IDOR pin, starts in T2) |
| `tests/e2e/creator-capability.spec.ts` | Spec §17 test 7 capability pins |

**Modified files:** `src/lib/entitlements.ts` (+test) · `src/lib/flow/server.ts` · `src/lib/supabase/flow-actions.ts` · `src/app/(main)/upload/layout.tsx` · `src/app/(main)/creator/workspace/page.tsx` · `src/app/(main)/settings/page.tsx` + `SettingsClient.tsx` (+test) · `src/app/(main)/settings/billing/page.tsx` · `src/app/api/deals/new/route.ts` · `apps/admin/src/components/admin/AdminSidebar.tsx` · `tests/e2e/helpers.ts` · `tests/e2e/deals.spec.ts` · `AGENTS.md`

---

# Tasks

> Every task: RED test first (where the layer is testable), implement, GREEN, run the task's gate, commit with **explicit paths only**.
> Gates abbreviated: **RG** = `npm run typecheck && npm run lint` (root) · **AG** = `cd apps/admin && npm run typecheck && npm run lint` · **U** = `npm test` (root vitest + admin config) · **E** = e2e (tasks run their own spec with dev server up; T12 runs the full suite) · **G** = full completion gate (T13).

## Task 1 — Migration `202610060001`: BrandApplication + intent + RPCs

**First:** run V2 (BrandProfile DDL) — `brand_profile_complete` needs the real column names.

**File:** `supabase/migrations/202610060001_brand_application.sql` (new). DDL has no unit test surface; its pins are the smoke SQL below + e2e in T2/T12.

**1. Table**

```sql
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
```

*Constraint notes:* spec §5 marks NOT NULL on `brandName` + `contactEmail` only; `website`/`category`/`pitch` are DB-nullable per spec, but the `submit_brand_application` RPC validates ALL five non-blank — the DB only ever stores validated rows. Length caps: name 3–80, website ≤200, pitch ≤240 (spec §5 + D5).

**2. RLS** (spec §5 — deliberately stricter than the creator twin: reads only, all writes via RPC)

```sql
alter table public."BrandApplication" enable row level security;
revoke all on public."BrandApplication" from anon, authenticated;
grant select on public."BrandApplication" to authenticated;
grant select, insert, update, delete on public."BrandApplication" to service_role;
create policy "BrandApplication: users read own application"
  on public."BrandApplication" for select to authenticated
  using (auth.uid()::text = "userId");
```

**3. Intent column** (D3/D15 — funnel state only, never status or privilege)

```sql
alter table public."User"
  add column if not exists "onboardingIntent" text
  check ("onboardingIntent" is null or "onboardingIntent" in ('CREATOR','BRAND'));
```

**4. `set_my_onboarding_intent(p_intent text)`** — SECURITY DEFINER, `set search_path to 'public'`; body: `v_uid := auth.uid()::text`; null-guard → raise `Unauthorized` (errcode P0001); `if p_intent is not null and p_intent not in ('CREATOR','BRAND') then raise 'Unknown intent'`; `update "User" set "onboardingIntent" = p_intent where id = v_uid`; `if not found then raise 'Unauthorized'`; grants: `revoke all ... from public, anon; grant execute ... to authenticated, service_role;`

**5. `brand_profile_complete(p_user_id text) returns boolean`** — the ONE readiness predicate (spec §14: a `BrandProfile` row with non-blank `brandName`), SECURITY DEFINER so it works regardless of BrandProfile's (unknown, V2) RLS:

```sql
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
```

**Verify `userId`/`brandName` column names against V2 before applying.** This single function feeds: `getAccountPaths`, `POST /api/deals/new`, and both Deal RLS policies (T10).

**6. `submit_brand_application(p_user_id, p_brand_name, p_website, p_category, p_contact_email, p_pitch) returns jsonb`** — SECURITY DEFINER; grants: revoke public/anon, grant `authenticated` + `service_role`. Body order:

```sql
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
  -- (f) insert, with the partial-unique race mapped to the same friendly message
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
```

**Two probes before finalizing (paste to Findings):**
- `select distinct type from "Notification" limit 20;` → use an observed valid `type` if `ACCOUNT` is not one.
- `select column_default from information_schema.columns where table_name='AuditLog' and column_name='id';` → if no default, keep the explicit `gen_random_uuid()::text`; if `id` does not exist as a column, drop it from the insert and use the columns `src/lib/account-purge.ts:74` proves: `userId, action, entity, entityId, metadata`.

**7. `get_my_brand_application()`** — `returns table(id uuid, "brandName" text, website text, category text, "contactEmail" text, pitch text, status text, "rejectionReason" text, "reviewedAt" timestamptz, "createdAt" timestamptz, "updatedAt" timestamptz)`; `language sql stable security definer`; `where "userId" = auth.uid()::text order by "createdAt" desc limit 1`; grants authenticated + service_role (mirror `202609220001:339-341`).

**8. `get_my_account_paths() returns jsonb`** (spec §10 status source — latest-row semantics for both applications, deliberately different from §6's any-ever rule):

```sql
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
```

**9. `review_brand_application(p_id uuid, p_decision text, p_feedback text, p_admin_user_id text) returns jsonb`** — **the only role mutator** (spec §7). Grants exactly mirroring `202609220001:232-235`: `revoke all on function ... from public, anon, authenticated;` + `grant execute ... to service_role;`

```sql
declare
  v_app public."BrandApplication"%ROWTYPE;
  v_role text;
begin
  if p_id is null then raise exception 'application id is required'; end if;
  if p_decision not in ('APPROVE','REJECT') then raise exception 'invalid decision'; end if;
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
```

`protect_user_roles` (`202608090001:66`) permits the role write because the function runs as service_role — do not touch that trigger. Returning `applicantEmail` saves the admin route a follow-up read (T11).

**Apply** via SQL editor, then smoke-check (paste to Findings):

```sql
select indexname from pg_indexes where tablename = 'BrandApplication' and indexname = 'BrandApplication_pending_uniq';
select grantee, privilege_type from information_schema.routine_privileges where routine_name = 'review_brand_application';
select grantee, privilege_type from information_schema.routine_privileges where routine_name = 'submit_brand_application';
select grantee, privilege_type from information_schema.routine_privileges where routine_name = 'brand_profile_complete';
```
Expected: unique index present · review → service_role only · submit + profile → authenticated (+service_role).

**Commit (file 1 only):** `feat(sp1): BrandApplication migration — table, intent column, application RPCs`

## Task 2 — Creator application IDOR fix + profile-guard capability SQL (e2e RED→GREEN)

Two security fixes whose only test surface is real SQL, so the pin runs against the live DB.

**Step 1 — write the failing tests.** New file `tests/e2e/brand-application.spec.ts` (skeleton now; T12 extends):

```ts
import { expect, test } from "@playwright/test";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { config as loadEnv } from "dotenv";
import { join } from "path";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole } from "./helpers";

function service() {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  return createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } });
}

async function accessTokenFrom(context: any): Promise<string> {
  const cookies = await context.cookies();
  const cookie = cookies.find((c: any) => c.name.includes("auth-token"));
  if (!cookie) throw new Error("no auth cookie");
  // supabase-ssr cookie value = "base64-" + base64url(JSON.stringify(session)) — see helpers.ts:47
  return JSON.parse(Buffer.from(cookie.value.replace(/^base64-/, ""), "base64url").toString("utf8")).access_token;
}

test.describe("Application RPC authorization", () => {
  test.describe.configure({ timeout: 60_000 });
  test.afterEach(async () => { await cleanupE2eUser(); });

  test("submit_creator_application cannot be called for ANOTHER user (IDOR fix)", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const victim = (await service().auth.admin.createUser({
      email: `e2e-victim-${Date.now()}@getnayi.test`, password: "E2e-Pass-1x!", email_confirm: true,
    })).data.user!;
    const token = await accessTokenFrom(context);
    const res = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/submit_creator_application`,
      {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}`,
                   "Content-Type": "application/json" },
        data: { p_user_id: victim.id, p_display_name: "stolen identity" },
      }
    );
    expect(res.status()).toBeGreaterThanOrEqual(400);           // RED today: succeeds
    const { data } = await service().from("CreatorApplication").select("id").eq("userId", victim.id);
    expect(data ?? []).toHaveLength(0);                         // RED today: a row exists for the victim
  });

  test("save_my_creator_profile allows BRAND with an approved creator application", async ({ context, request }) => {
    await loginAsFreshUser(context);
    const uid = lastE2eUserId()!;
    await setUserRole(uid, "BRAND");
    await service().from("CreatorApplication").insert({ userId: uid, displayName: "Conv Creator", status: "APPROVED" });
    const token = await accessTokenFrom(context);
    const res = await request.post(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/save_my_creator_profile`,
      {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
        data: { p_display_name: "Converted Creator" },
      }
    );
    expect(res.ok()).toBe(true);                               // RED today: 403 'Creator role required'
    const { data } = await service().from("CreatorProfile").select("id").eq("userId", uid).maybeSingle();
    expect(data).toBeTruthy();
  });
});
```

Run `npx playwright test tests/e2e/brand-application.spec.ts` → **both RED** (proves the defects).

**Step 2 — implement** `supabase/migrations/202610060002_creator_capability_idor.sql`:

```sql
-- (a) IDOR fix: submit_creator_application must be auth-pinned (same rule as submit_brand_application).
create or replace function public.submit_creator_application(
  p_user_id text, p_display_name text, p_tagline text default null, p_bio text default null,
  p_category_id text default null, p_instagram_handle text default null,
  p_youtube_handle text default null, p_website_url text default null,
  p_content_sample_url text default null, p_content_sample_type text default null,
  p_portfolio_urls text[] default '{}'::text[]
)
returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid text := auth.uid()::text;
  -- existing declarations from 202609220001:86-89 (v_app_id, v_existing, v_category_valid)
begin
  if v_uid is null or p_user_id is distinct from v_uid then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;
  -- ... existing body of 202609220001:91-146 unchanged ...
end;
$$;
-- grants unchanged (202609220001:149-152 — authenticated only); re-declare them identically to be safe:
revoke all on function public.submit_creator_application(text,text,text,text,text,text,text,text,text,text,text[]) from public, anon;
grant execute on function public.submit_creator_application(text,text,text,text,text,text,text,text,text,text,text[]) to authenticated;

-- (b) save_my_creator_profile: capability, not role (spec §6, row 7).
create or replace function public.save_my_creator_profile(
  p_display_name text, p_tagline text default null,
  p_category_id text default null, p_social_links jsonb default null
)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_role text;
begin
  if v_uid is null then raise exception 'Unauthorized' using errcode = 'P0001'; end if;
  select u."role" into v_role from public."User" u where u."id" = v_uid;
  if v_role is null then raise exception 'Unauthorized' using errcode = 'P0001'; end if;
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
  -- ... existing CreatorProfile upsert from 202609230001:194-201 unchanged ...
end;
$function$;
-- grants unchanged (202609230001:205-206):
revoke all on function public.save_my_creator_profile(text, text, text, jsonb) from public;
grant execute on function public.save_my_creator_profile(text, text, text, jsonb) to authenticated, service_role;
```

**Read `202609220001:68-152` and `202609230001:161-206` first and copy the untouched bodies verbatim** — the snippets above mark exactly where insertion happens. Apply → rerun spec → **GREEN**.

**Gate:** E (this spec) · **Commit:** `fix(sp1): pin creator submit to auth.uid + capability-guard save_my_creator_profile` (migration + spec files).

## Task 3 — `src/lib/applications.ts` validation (unit TDD)

**RED** — `src/lib/applications.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { validateBrandApplication, mapSubmitError } from "./applications";

const valid = {
  brandName: "Aurora Labs",
  website: "auroralabs.in",
  category: "Beauty",
  contactEmail: "founder@auroralabs.in",
  pitch: "Clean skincare made in India, tested by real customers.",
};

describe("validateBrandApplication", () => {
  it("accepts a valid payload and normalizes the website scheme", () => {
    const r = validateBrandApplication(valid);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.website).toBe("https://auroralabs.in");
  });
  it("rejects brandName outside 3–80", () => {
    expect(validateBrandApplication({ ...valid, brandName: "ab" }).ok).toBe(false);
    expect(validateBrandApplication({ ...valid, brandName: "x".repeat(81) }).ok).toBe(false);
  });
  it("rejects an invalid contactEmail", () => {
    expect(validateBrandApplication({ ...valid, contactEmail: "nope" }).ok).toBe(false);
  });
  it("rejects pitch over 240 and blank required fields", () => {
    expect(validateBrandApplication({ ...valid, pitch: "x".repeat(241) }).ok).toBe(false);
    expect(validateBrandApplication({ ...valid, category: "   " }).ok).toBe(false);
  });
});

describe("mapSubmitError", () => {
  it("passes the RPC's friendly messages through", () => {
    expect(mapSubmitError("A review is already in progress for your application.")).toMatch(/already in progress/);
    expect(mapSubmitError("Application limit reached — you can apply again after 2026-11-01.")).toMatch(/2026-11-01/);
    expect(mapSubmitError("Your account is not eligible to apply.")).toMatch(/not eligible/);
  });
  it("hides unknown internals", () => {
    expect(mapSubmitError('constraint "BrandApplication_pending_uniq"')).toBe(
      "We couldn't submit your application. Please try again.");
    expect(mapSubmitError(null)).toBe("We couldn't submit your application. Please try again.");
  });
});
```

**Implement `src/lib/applications.ts`** — mirror the exact style of `validateDealInput` in `src/lib/deals.ts` (read it first: ok-shaped union, field-message strings):

```ts
export type BrandApplicationInput = {
  brandName: string; website: string; category: string; contactEmail: string; pitch: string;
};
export type ValidationResult =
  | { ok: true; value: BrandApplicationInput }
  | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const BRAND_APPLICATION_LIMITS = {
  brandName: [3, 80] as const,
  website: [3, 200] as const,
  pitch: [10, 240] as const,
};

export function normalizeWebsite(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function validateBrandApplication(raw: unknown): ValidationResult {
  // trim every field of an object input (non-object -> first-field error);
  // brandName: 3–80            -> "Brand name must be 3–80 characters."
  // website:   normalizeWebsite, 3–200 -> "Enter a valid website (e.g. yourbrand.com)."
  // category:  non-blank       -> "Choose a category."
  // contactEmail: EMAIL_RE, <=254 -> "Enter a valid contact email."
  // pitch:     10–240          -> "Pitch must be 10–240 characters."
}

const FRIENDLY_PATTERNS = [/already in progress/i, /limit reached/i, /not eligible/i, /Unauthorized/i];
export function mapSubmitError(message: string | null | undefined): string {
  if (message && FRIENDLY_PATTERNS.some((re) => re.test(message))) return message;
  return "We couldn't submit your application. Please try again.";
}
```

(The body is deliberately sketched: the test above is the contract; fill the implementation to pass it exactly — no placeholder behaviour.)

**Gate:** RG + U · **Commit:** `feat(sp1): brand application validation + friendly error mapping`

## Task 4 — `POST/GET /api/brand/application` (route TDD + submission email)

**Pre-read:** `src/app/api/creator/application/route.ts` (clone its structure exactly).

**RED** — `src/app/api/brand/application/route.test.ts` (hoisted-mock harness, same technique as `apps/admin/src/app/api/deals/route.test.ts:4-53`):

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ data: { applicationId: "a1", status: "PENDING" }, error: null })),
  rateOk: true,
  sendEmail: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/session", () => ({ getCurrentUser: vi.fn(async () => ({ id: "u1", email: "me@x.test" })) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ rpc: h.rpc })) }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ ok: h.rateOk, retryAfterMs: 3_600_000 })),
  rateLimitedResponse: (ms: number) => new Response("rate", { status: 429 }),
  ipKey: () => "ip",
  SIGNUP: { limit: 3, windowMs: 3_600_000 },
}));
vi.mock("@/lib/email", () => ({ sendEmail: h.sendEmail }));

import { POST } from "./route";
import { getCurrentUser } from "@/lib/session";

const payload = {
  brandName: "Aurora Labs", website: "https://auroralabs.in", category: "Beauty",
  contactEmail: "founder@auroralabs.in",
  pitch: "Clean skincare made in India, tested by real customers.",
};
const req = (body: unknown) => new Request("http://localhost/api/brand/application", {
  method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" },
}) as any;

describe("POST /api/brand/application", () => {
  beforeEach(() => { h.rpc.mockClear(); h.sendEmail.mockClear(); h.rateOk = true; });

  it("401s without a session", async () => {
    vi.mocked(getCurrentUser).mockResolvedValueOnce(null as any);
    expect((await POST(req(payload))).status).toBe(401);
  });

  it("validates before touching the RPC", async () => {
    const res = await POST(req({ brandName: "ab" }));
    expect(res.status).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("passes ONLY the session user id to the RPC (no client-supplied user id)", async () => {
    const res = await POST(req({ ...payload, userId: "someone-else" }));
    expect(res.status).toBe(201);
    expect(h.rpc).toHaveBeenCalledWith("submit_brand_application",
      expect.objectContaining({ p_user_id: "u1" }));
    expect(JSON.stringify(h.rpc.mock.calls[0][1])).not.toContain("someone-else");
    expect(h.sendEmail).toHaveBeenCalled();              // confirmation email, best-effort
  });

  it("maps friendly RPC errors to 409 with the message", async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: "A review is already in progress for your application." } });
    const res = await POST(req(payload));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/already in progress/);
  });

  it("429s when rate-limited", async () => {
    h.rateOk = false;
    expect((await POST(req(payload))).status).toBe(429);
  });
});
```

**Implement `src/app/api/brand/application/route.ts`:**
- `GET`: `getCurrentUser()` → 401 (`{error:{code:"UNAUTHORIZED",...}}` shape per creator route) · `supabase.rpc("get_my_brand_application")` → `NextResponse.json({ application: Array.isArray(data) && data.length ? data[0] : null })` · catch → 500.
- `POST`: `getCurrentUser()` → 401 · `rateLimit({ key: \`brand-app:user:${user.id}\`, ...SIGNUP })` → `rateLimitedResponse` · `validateBrandApplication(await request.json().catch(() => null))` → 400 with its message · `rpc("submit_brand_application", { p_user_id: user.id, p_brand_name: v.brandName, p_website: v.website, p_category: v.category, p_contact_email: v.contactEmail, p_pitch: v.pitch })` · error → status **409** when the message matches `/already in progress|limit reached|not eligible/`, else 500 with `mapSubmitError(message)` · success → best-effort `await sendEmail({ to: user.email, subject: "We received your brand application", html })` (log `ok:false`, never fail the request) → 201 `{ application: data }`.
- Email html: two short paragraphs — "We received your brand application for {brandName}." + "Our team reviews every submission; you'll get an email when it's approved or needs changes." + absolute link `/brand/application`.

**Gate:** RG + U · **Commit:** `feat(sp1): brand application submit/read API with rate cap + confirmation email`

## Task 5 — `src/lib/account-paths.ts` + `GET /api/me/account-paths` (unit TDD)

**RED** — `src/lib/account-paths.test.ts`:

```ts
import { describe, expect, it, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ rpc: h.rpc })) }));
vi.mock("@/lib/session", () => ({ getCurrentUser: vi.fn(async () => ({ id: "me" })) }));
vi.mock("server-only", () => ({}));

import { brandState, creatorPathState, getAccountPaths } from "./account-paths";

const app = (status: string) => ({ status, rejectionReason: null, createdAt: "2026-10-01" });

describe("brandState (spec §10 — 8 cases over 7 labels)", () => {
  it("USER, no application -> NOT_STARTED / 'Not started — Become a Brand →'", () => {
    expect(brandState("USER", null, false).state).toBe("NOT_STARTED");
    expect(brandState("USER", null, false).href).toBe("/brand/application");
  });
  it("USER, latest PENDING -> PENDING", () => {
    expect(brandState("USER", app("PENDING"), false).state).toBe("PENDING");
  });
  it("CREATOR, latest REJECTED -> NEEDS_CHANGES", () => {
    expect(brandState("CREATOR", app("REJECTED"), false).state).toBe("NEEDS_CHANGES");
  });
  it("BRAND, no application (legacy/admin-created), profile incomplete -> LEGACY_HOLDING", () => {
    const s = brandState("BRAND", null, false);
    expect(s.state).toBe("LEGACY_HOLDING");
    expect(s.label).toBe("Brand account active — complete your brand profile");
  });
  it("BRAND, no application, profile complete -> ACTIVE", () => {
    expect(brandState("BRAND", null, true).state).toBe("ACTIVE");
  });
  it("BRAND, APPROVED application, profile incomplete -> APPROVED_HOLDING", () => {
    const s = brandState("BRAND", app("APPROVED"), false);
    expect(s.state).toBe("APPROVED_HOLDING");
    expect(s.label).toBe("Approved — Complete your brand profile");
  });
  it("BRAND, APPROVED application, profile complete -> ACTIVE", () => {
    expect(brandState("BRAND", app("APPROVED"), true)).toMatchObject({ state: "ACTIVE", href: undefined });
  });
  it("SUSPENDED -> SUSPENDED regardless", () => {
    expect(brandState("SUSPENDED", null, true).state).toBe("SUSPENDED");
    expect(brandState("SUSPENDED", app("APPROVED"), false).state).toBe("SUSPENDED");
  });
});

describe("creatorPathState", () => {
  it("capability -> ACTIVE -> /creator/workspace", () => {
    expect(creatorPathState({ role: "CREATOR", capability: true, latestApplication: null }))
      .toMatchObject({ state: "ACTIVE", href: "/creator/workspace" });
  });
  it("USER without application -> NOT_STARTED -> /settings/billing?intent=creator", () => {
    expect(creatorPathState({ role: "USER", capability: false, latestApplication: null }))
      .toMatchObject({ state: "NOT_STARTED", href: "/settings/billing?intent=creator" });
  });
  it("latest PENDING/REVIEW -> PENDING", () => {
    expect(creatorPathState({ role: "USER", capability: false, latestApplication: { status: "REVIEW" } }).state)
      .toBe("PENDING");
  });
  it("latest REJECTED -> NEEDS_CHANGES", () => {
    expect(creatorPathState({ role: "USER", capability: false, latestApplication: { status: "REJECTED" } }).state)
      .toBe("NEEDS_CHANGES");
  });
  it("SUSPENDED -> SUSPENDED with no href", () => {
    expect(creatorPathState({ role: "SUSPENDED", capability: false, latestApplication: null }))
      .toMatchObject({ state: "SUSPENDED", href: undefined });
  });
});

describe("getAccountPaths", () => {
  beforeEach(() => h.rpc.mockReset());

  it("throws when asked for another user's paths (RPC is auth-scoped)", async () => {
    const { getCurrentUser } = await import("@/lib/session");
    vi.mocked(getCurrentUser).mockResolvedValueOnce({ id: "me" } as any);
    await expect(getAccountPaths("someone-else")).rejects.toThrow(/self-only/);
  });

  it("merges intent, applications and profile completeness into one contract", async () => {
    const { getCurrentUser } = await import("@/lib/session");
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "me" } as any);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_my_account_paths") return { data: {
        intent: "BRAND", role: "USER",
        brandApplication: { status: "PENDING", rejectionReason: null, createdAt: "2026-10-05" },
        creatorApplication: null,
      }, error: null };
      if (fn === "brand_profile_complete") return { data: false, error: null };
      return { data: null, error: null };
    });
    expect(await getAccountPaths("me")).toEqual({
      intent: "BRAND", role: "USER",
      brandApplication: { status: "PENDING", rejectionReason: null, createdAt: "2026-10-05" },
      creatorApplication: null, brandProfileComplete: false,
    });
  });
});
```

**Implement `src/lib/account-paths.ts`** (`import "server-only"`; RPCs from T1):

```ts
export type ApplicationBrief = { status: string; rejectionReason?: string | null; createdAt?: string } | null;
export type AccountPaths = {
  intent: "CREATOR" | "BRAND" | null;
  role: string;
  brandApplication: ApplicationBrief;
  creatorApplication: ApplicationBrief;
  brandProfileComplete: boolean;
};
export type BrandPathState = "NOT_STARTED" | "PENDING" | "NEEDS_CHANGES" | "APPROVED_HOLDING"
  | "LEGACY_HOLDING" | "ACTIVE" | "SUSPENDED";
export type BrandPathRow = { state: BrandPathState; label: string; href?: string };

export function brandState(role: string, latest: ApplicationBrief, profileComplete: boolean): BrandPathRow {
  if (role === "SUSPENDED") return { state: "SUSPENDED", label: "Account suspended" };
  if (role === "BRAND") {
    if (latest?.status === "APPROVED") {
      return profileComplete
        ? { state: "ACTIVE", label: "Active — Manage your deals" }
        : { state: "APPROVED_HOLDING", label: "Approved — Complete your brand profile", href: "/brand/application" };
    }
    // spec §10: role=BRAND with no application is legacy/admin-created — never
    // "Application Approved", never a fabricated row.
    return profileComplete
      ? { state: "ACTIVE", label: "Active — Manage your deals" }
      : { state: "LEGACY_HOLDING", label: "Brand account active — complete your brand profile", href: "/brand/application" };
  }
  if (!latest) return { state: "NOT_STARTED", label: "Not started — Become a Brand →", href: "/brand/application" };
  if (latest.status === "PENDING") return { state: "PENDING", label: "Application submitted — Pending review", href: "/brand/application" };
  return { state: "NEEDS_CHANGES", label: "Application needs changes — Review application →", href: "/brand/application" };
}

export function creatorPathState(input: {
  role: string; capability: boolean; latestApplication: ApplicationBrief;
}): { state: "NOT_STARTED" | "PENDING" | "NEEDS_CHANGES" | "ACTIVE" | "SUSPENDED"; label: string; href?: string } {
  const { role, capability, latestApplication } = input;
  if (role === "SUSPENDED") return { state: "SUSPENDED", label: "Account suspended" };
  if (capability) return { state: "ACTIVE", label: "Active", href: "/creator/workspace" };
  if (!latestApplication) return { state: "NOT_STARTED", label: "Not started", href: "/settings/billing?intent=creator" };
  if (latestApplication.status === "REJECTED") return { state: "NEEDS_CHANGES", label: "Needs changes", href: "/settings/billing?intent=creator" };
  return { state: "PENDING", label: "Pending review", href: "/settings/billing?intent=creator" };
}

export async function getAccountPaths(userId: string): Promise<AccountPaths> {
  const me = await getCurrentUser();
  if (!me || me.id !== userId) throw new Error("Account paths are self-only");
  const supabase = await createClient();
  const [{ data, error }, { data: complete, error: cErr }] = await Promise.all([
    supabase.rpc("get_my_account_paths"),
    supabase.rpc("brand_profile_complete", { p_user_id: userId }),
  ]);
  if (error) throw error;
  if (cErr) throw cErr;
  return { ...(data as Omit<AccountPaths, "brandProfileComplete">), brandProfileComplete: complete === true };
}
```

Label strings must match spec §10 verbatim — the test pins the exact ones; adjust the test to the spec, never the spec to the test.

**Route** `src/app/api/me/account-paths/route.ts` — clone the GET of `src/app/api/creator/application/route.ts`: `getCurrentUser()` → 401 · `getAccountPaths(user.id)` → `NextResponse.json(paths)` · catch → 500 `INTERNAL`.

**Gate:** RG + U · **Commit:** `feat(sp1): account-paths status contract + /api/me/account-paths`

## Task 6 — Capability model: `hasCreatorCapability` + gate edits (unit TDD)

**RED** — extend `src/lib/entitlements.test.ts` (read lines 1–130 first: it mocks `createAdminClient` with a queued builder — add an `approvedRowsMock` queue for the `.select().eq().eq().limit()` chain):

```ts
it("grants capability to BRAND with ANY approved creator application (spec §6)", async () => {
  maybeSingleMock.mockResolvedValueOnce({ data: { role: "BRAND" }, error: null });
  approvedRowsMock.mockResolvedValueOnce({ data: [{ id: "c1" }], error: null });
  await expect(hasCreatorCapability("u1")).resolves.toBe(true);
  await expect(isApprovedCreator("u1")).resolves.toBe(true);   // same predicate
});
it("keeps pure BRAND without an approved application at false", async () => {
  maybeSingleMock.mockResolvedValueOnce({ data: { role: "BRAND" }, error: null });
  approvedRowsMock.mockResolvedValueOnce({ data: [], error: null });
  await expect(isApprovedCreator("u1")).resolves.toBe(false);
});
it("never queries applications for non-BRAND roles (role short-circuit)", async () => {
  maybeSingleMock.mockResolvedValueOnce({ data: { role: "CREATOR" }, error: null });
  await expect(hasCreatorCapability("u1")).resolves.toBe(true);
  expect(approvedRowsMock).not.toHaveBeenCalled();
});
it("uses a role hint without re-reading the role", async () => {
  await expect(hasCreatorCapability("u1", "USER")).resolves.toBe(false);
  expect(maybeSingleMock).not.toHaveBeenCalled();
});
```

The existing `describe("isApprovedCreator")` at :153-167 stays green for CREATOR/ADMIN/USER/SUSPENDED; its `BRAND: false` case now also exercises the empty-application branch (keep, with the `approvedRowsMock → []` stub).

**Implement in `src/lib/entitlements.ts`** (replaces :141-150):

```ts
/**
 * CANONICAL creator-capability predicate (spec §6):
 *   role ∈ {CREATOR, ADMIN} OR (role = 'BRAND' AND EXISTS an APPROVED CreatorApplication)
 * The application branch is ANY-ever-approved, NEVER "latest": approval is a
 * permanent grant mirroring role='CREATOR', so a later PENDING/REJECTED row
 * (submit dedupes PENDING/REVIEW only, and the RPC checks no role) must not revoke it.
 * Non-BRAND roles never touch the second query (role short-circuit).
 */
export async function hasCreatorCapability(userId: string, roleHint?: string | null): Promise<boolean> {
  const admin = createAdminClient();
  let role = roleHint ?? null;
  if (!roleHint) {
    const { data, error } = await admin.from("User").select("role").eq("id", userId).maybeSingle();
    if (error) throw error;
    role = data?.role ?? null;
  }
  if (role === "CREATOR" || role === "ADMIN") return true;
  if (role !== "BRAND") return false;
  const { data, error } = await admin
    .from("CreatorApplication").select("id")
    .eq("userId", userId).eq("status", "APPROVED").limit(1);
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/** Legacy name kept for existing call sites; identical predicate. */
export async function isApprovedCreator(userId: string): Promise<boolean> {
  return hasCreatorCapability(userId);
}
```

Then read `src/lib/entitlements.ts:152-231` end-to-end: every denial branch in `gateVideoUpload` must key off this result (spec §6: converted creators stop seeing `ACCOUNT_ACTIVATION_PENDING`); no raw role check may remain outside `hasCreatorCapability`.

**Gate edits** (spec §6 table — this task owns 1–4; the Settings row belongs to T8):

1. `src/lib/flow/server.ts:279` — `else if (!isCreatorRole(role))` → `else if (!(await hasCreatorCapability(authUserId, role)))`. Run **V3** first and record whether `applicationStatus` is populated (the capability call makes the gate correct either way; if it is populated, also thread it as the spec declares — otherwise leave the `FlowRow` field informational and note that in Findings). Drop the `isCreatorRole` import if it becomes unused.
2. `src/app/(main)/upload/layout.tsx:9` — `if (!isCreatorRole(user.role))` → `if (!(await hasCreatorCapability(user.id, user.role)))`; remove the `isCreatorRole` import; `redirect("/become-creator")` unchanged.
3. `src/app/(main)/creator/workspace/page.tsx:23` — move the existing `getCurrentUser()` (line 25) above the check, then `if (!(await hasCreatorCapability(user.id, state.role))) redirect("/become-creator");` (replaces the `state.role !== "CREATOR" && state.role !== "ADMIN"` line).
4. `src/app/(main)/settings/billing/page.tsx:162` — `isCreator={isCreatorRole(state.role)}` → `isCreator={await hasCreatorCapability(user!.id, state.role)}` (`user` already in scope at :159; page is async).
5. After edits: `grep -rn "isCreatorRole" src` — expected survivors: the definition in `state.ts` + declared display-only uses (legal audience) + `state.test.ts`. Any remaining CREATOR gate → report, don't silently edit.

**Gate:** RG + U · **Commit:** `feat(sp1): canonical hasCreatorCapability predicate wired into flow/upload/workspace/billing gates`

## Task 7 — `/brand/application` five-state UI (component TDD)

**Pre-reads:** `src/app/(main)/brand/[id]/` route shape · `src/app/api/categories/route.ts` (**spec's `get_deal_categories` does not exist in the repo — the real source is `GET /api/categories` → `get_categories_with_counts`; store the chosen category's display name as text**) · the existing creator application form client (grep `submit_creator_application` for its fetch/error conventions).

**RED** — `src/app/(main)/brand/application/BrandApplicationClient.test.tsx` (harness = `SettingsClient.test.tsx`: mock `next/navigation` + `@/services/analytics`):

```ts
it("intro shows the five fields with a prefilled contact email after Start application", ...);
it("submit posts exactly the five fields, tracks brand_application_submitted (no PII), shows Pending", async () => {
  global.fetch = vi.fn(async (url: any, init?: any) => {
    if (String(url) === "/api/brand/application" && init?.method === "POST") {
      return { ok: true, status: 201, json: async () => ({ application: { status: "PENDING", createdAt: "2026-10-06" } }) };
    }
    return { ok: true, json: async () => ({ categories: [{ id: "c1", name: "Beauty" }] }) };
  }) as any;
  // fill all five fields -> click Submit application
  // expect POST body keys exactly ["brandName","website","category","contactEmail","pitch"]
  // expect trackEvent called with { name: "brand_application_submitted", properties: {} } and NO email in properties
  // expect pending view text "Pending review"
});
it("needs-changes renders rejectionReason above the prefilled form", ...);
it("approved holding shows the SP4 promise and ships NO /brand studio link", () => {
  // text match /arriving next/i ; queryByRole("link", { name: /studio/i }) -> null ; href^="/brand/" links -> only /brand/application
});
```

**Implement:**
- `page.tsx` (server, `export const dynamic = "force-dynamic"`):
  1. `getCurrentUser()` → signed out → `redirect("/login?redirect=%2Fbrand%2Fapplication")`. **Required:** `/brand/` is in `PUBLIC_PREFIXES` (`state.ts:121`) so the flow guard will NOT auth-gate this route; also `PUBLIC_PREFIXES` makes `/brand/application` reachable pre-login by design (public brand profiles live under it) — the page owns its auth.
  2. `getAccountPaths(user.id)` + `brandState(...)` + `hasCreatorCapability(user.id, role)`.
  3. View selection: `role === "SUSPENDED"` or `role === "ADMIN"` → not-eligible · `role === "BRAND"` → approved/active holding view from `brandState` (never the form; submit RPC would reject anyway) · `role ∈ {USER,CREATOR}`: latest app `PENDING` → pending · `REJECTED` → needs-changes · none → intro (or form via `?view=form` after Start).
- `BrandApplicationClient.tsx`: props `{ view, application, email, initial? }`; categories fetched once from `/api/categories` with a graceful hardcoded fallback on failure; local form state seeded from `application` when rejected; submit → `POST /api/brand/application` → `mapSubmitError` on 4xx (429 → "You've reached the limit — try again after the date shown") → success `trackEvent({ name: "brand_application_submitted", properties: {} })` → view pending.
- Copy verbatim from spec §9 (headline per state; moderation promise; honest timing line "We review every application — you'll get an email within a few days.").
- Styling: reuse existing `au-*` (onboarding) and settings row classes + inline styles (OnboardingClient precedent). **No new CSS files, no stylesheet edits** → `verify:css` and `test:visual` stay clean.

**Gate:** RG + U · **Commit:** `feat(sp1): /brand/application five-state application route`

## Task 8 — Settings "Your Getnayi Account" section (component TDD)

**RED** — extend `src/app/(main)/settings/SettingsClient.test.tsx`:

```ts
const accountSection = {
  personal: { state: "ACTIVE", label: "Active" },
  creator: { state: "NOT_STARTED", label: "Not started", href: "/settings/billing?intent=creator" },
  brand: { state: "NOT_STARTED", label: "Not started — Become a Brand →", href: "/brand/application" },
};

it("renders Your Getnayi Account above General with three rows", () => {
  render(<SettingsClient {...props} accountSection={accountSection} />);
  expect(screen.getByText("Your Getnayi Account")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Brand/ }));
  expect(pushMock).toHaveBeenCalledWith("/brand/application");
});
it("creator ACTIVE row routes to the workspace (capability, not role)", () => {
  render(<SettingsClient {...props} accountSection={{ ...accountSection,
    creator: { state: "ACTIVE", label: "Active", href: "/creator/workspace" } }} />);
  fireEvent.click(screen.getByRole("button", { name: /Creator/ }));
  expect(pushMock).toHaveBeenCalledWith("/creator/workspace");
});
it("suspended rows carry no navigation", () => {
  render(<SettingsClient {...props} accountSection={{ ...accountSection,
    creator: { state: "SUSPENDED", label: "Account suspended" },
    brand: { state: "SUSPENDED", label: "Account suspended" } }} />);
  const before = pushMock.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: /Brand/ }));
  expect(pushMock.mock.calls.length).toBe(before);
});
```

**Implement:**
- `src/app/(main)/settings/page.tsx` (server — read its current prop assembly first): after the existing user/subscription reads, `const paths = await getAccountPaths(user.id);` + `const capability = await hasCreatorCapability(user.id, paths.role);` → pass a new `accountSection` prop:
  `{ personal: { state: "ACTIVE", label: "Active" }, creator: creatorPathState({ role: paths.role, capability, latestApplication: paths.creatorApplication }), brand: brandState(paths.role, paths.brandApplication, paths.brandProfileComplete) }`.
  If the page already computes `role`/`quota` another way, keep those props untouched — `accountSection` is additive.
- `SettingsClient.tsx`:
  - New `ACCOUNT` group rendered **before** `GENERAL` (spec §10: "own section near the top"), header `Your Getnayi Account`, rows: **Personal** (value = Active, no href), **Creator** (from `accountSection.creator`; value shows `state` label + `${quota.remaining}/${quota.limit} uploads left` when ACTIVE), **Brand** (label "Brand", value from `accountSection.brand`, href from derivation).
  - Remove the now-duplicated `creator-billing` row from `GENERAL` (:88-93) — the new Creator row supersedes it (this is also the §6 gate edit for line 90: the row is now capability-derived, not `role === "CREATOR"`).
  - `SettingItem` gains nothing structurally — reuse `href` (absent = inert button) + `value`.
  - Props type: `accountSection` uses plain exported types from `account-paths.ts` (type-only import — no server code leaks into the client bundle; verify with typecheck).

**Gate:** RG + U · **Commit:** `feat(sp1): Settings Your Getnayi Account section with server-derived rows`

## Task 9 — Onboarding path screen (component TDD)

**Pre-read:** `src/app/(auth)/onboarding/OnboardingClient.tsx` in full (state init 55-94 · `finish()` :153 · `next()` :177 · `isCreator` render :319-350 · `STEP_IDS` :38-45).

**RED** — new `src/app/(auth)/onboarding/OnboardingClient.test.tsx`:

```ts
const { replaceMock } = vi.hoisted(() => ({ replaceMock: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: replaceMock, refresh: vi.fn() }) }));
const actions = vi.hoisted(() => ({
  completeOnboarding: vi.fn(async () => ({ ok: true, destination: "/feed" })),
  saveOnboardingStep: vi.fn(async () => ({ ok: true })),
  saveOnboardingIntent: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/supabase/flow-actions", () => actions);
vi.mock("@/services/analytics", () => ({ trackEvent: vi.fn() }));
// mock any other module-scope import the component pulls (storage service, hooks) per its import list

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { OnboardingClient } from "./OnboardingClient";   // (export name per file — read it)

// helper: render and drive step to CREATOR_STEP (click through welcome/welcome/welcome/interests/username
// via the component's own controls, or the component's initialStep prop if it has one)

it("shows the path screen copy (spec §8 verbatim)", async () => {
  await renderAtPathScreen();
  expect(screen.getByText("How will you use Getnayi?")).toBeInTheDocument();
  expect(screen.getByText("Shop & Discover")).toBeInTheDocument();
  expect(screen.getByText("Find products, videos and deals.")).toBeInTheDocument();
  expect(screen.getByText("Share product videos and build your creator profile.")).toBeInTheDocument();
  expect(screen.getByText("Promote products and publish offers/deals.")).toBeInTheDocument();
  expect(screen.getByText("You can change this later in Settings.")).toBeInTheDocument();
});

it("Become a Brand writes intent=BRAND, tracks path_choice, diverts to /brand/application", async () => {
  await renderAtPathScreen();
  fireEvent.click(screen.getByRole("button", { name: "Become a Brand" }));
  await waitFor(() => {
    expect(actions.saveOnboardingIntent).toHaveBeenCalledWith("BRAND");
    expect(actions.completeOnboarding).toHaveBeenCalled();
    expect(replaceMock).toHaveBeenCalledWith("/brand/application");
    expect(trackEventMock).toHaveBeenCalledWith({ name: "path_choice", properties: { path: "brand" } });
  });
});

it("Become a Creator writes intent=CREATOR -> /settings/billing?intent=creator", ...);
it("Continue as User writes intent=null -> /feed", ...);
it("option blocks are wired to their matching action (no dead taps)", async () => {
  await renderAtPathScreen();
  fireEvent.click(screen.getByText("For Brands"));
  await waitFor(() => expect(actions.saveOnboardingIntent).toHaveBeenCalledWith("BRAND"));
});
```

**Implement:**
1. `src/lib/supabase/flow-actions.ts` — add:
```ts
const INTENTS = new Set(["CREATOR", "BRAND"]);
export async function saveOnboardingIntent(intent: "CREATOR" | "BRAND" | null): Promise<FlowActionResult> {
  if (intent !== null && !INTENTS.has(intent)) return { ok: false, error: "Unknown intent." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_onboarding_intent", { p_intent: intent });
  if (error) {
    console.error("[flow] set_my_onboarding_intent failed:", error.message);
    return { ok: false, error: "We couldn't save your choice." };
  }
  return { ok: true };
}
```
2. `OnboardingClient.tsx` — replace the `isCreator` branch (:319-350) with the path screen:
   - Headline **How will you use Getnayi?** + three option blocks (`button` elements with title + body, reusing `au-onboardingIcon`/`au-onboardingSection`; each block click calls the same handler as its matching action — no dead taps, one accessible action set).
   - Footer: primary `Continue as User` (`au-btn au-btn--primary`), secondaries `Become a Creator` / `Become a Brand` (`au-btn au-btn--ghost`), footnote line `You can change this later in Settings.`
   - Shared handler:
```ts
const choosePath = async (path: "user" | "creator" | "brand") => {
  if (saving) return;
  const intent = path === "creator" ? "CREATOR" : path === "brand" ? "BRAND" : null;
  await saveOnboardingIntent(intent);        // best-effort: failure logs, never blocks the step
  trackEvent({ name: "path_choice", properties: { path } });   // no PII
  await finish(path === "creator" ? "/settings/billing?intent=creator"
              : path === "brand" ? "/brand/application" : "/feed");
};
```
   - `STEP_IDS` / `ONBOARDING_STEP_IDS` untouched (canonical id stays `creator-intent`, D15: 6 visual / 4 canonical preserved). `finish()` already fires `onboarding_completed` — both funnel events ride consent gating.
   - Step stays non-blocking: all three actions complete it; Back and Skip unchanged (Skip → `finish("/feed")`, no intent write).
   - Existing users never reach it (completed-onboarding bounce at `state.ts:245`) — no change needed; T12 pins it.

**Gate:** RG + U · **Commit:** `feat(sp1): onboarding path screen with intent recording and post-onboarding diversion`

## Task 10 — Deal self-posting gate (route TDD + migration 003 + e2e)

**Pre-checks:** V1 (live Deal grants) + V2 (BrandProfile columns).

**RED (route layer)** — `src/app/api/deals/new/route.test.ts` (harness per admin `deals/route.test.ts` pattern; mock `@/lib/session` → `{ requireAuth: () => ({ id: "b1", role: "BRAND" }) }`, `@/lib/supabase/server` → insert spy + rpc spy, `@/lib/rate-limit` → always ok):

```ts
it("403s BRAND_PROFILE_INCOMPLETE when the brand has no complete profile", async () => {
  rpcMock.mockResolvedValueOnce({ data: false, error: null });
  const res = await POST(dealRequest());
  expect(res.status).toBe(403);
  const body = await res.json();
  expect(body.code).toBe("BRAND_PROFILE_INCOMPLETE");
  expect(insertMock).not.toHaveBeenCalled();
});
it("inserts PENDING_REVIEW when the profile is complete", async () => {
  rpcMock.mockResolvedValueOnce({ data: true, error: null });
  expect((await POST(dealRequest())).status).toBe(201);
});
it("403s non-BRAND before any profile query", async () => {
  // requireAuth -> role USER: expect 403, rpcMock not called
});
```

**Implement `src/app/api/deals/new/route.ts`** (keep rate limits + `validateDealInput` order untouched):

```ts
if (user.role !== "BRAND") {
  return NextResponse.json({ error: "Only brand accounts can post deals" }, { status: 403 });
}
const supabase = await createClient();
const { data: profileComplete, error: pcError } = await supabase.rpc("brand_profile_complete", { p_user_id: user.id });
if (pcError) throw pcError;
if (profileComplete !== true) {
  return NextResponse.json(
    { error: "Complete your brand profile before posting deals", code: "BRAND_PROFILE_INCOMPLETE" },
    { status: 403 }
  );
}
// ... existing insert (forces PENDING_REVIEW) unchanged, moving the createClient() up ...
```

**RED (RLS layer)** — extend `tests/e2e/deals.spec.ts`:
- Add to `tests/e2e/helpers.ts`:
```ts
export async function seedBrandProfile(userId: string, brandName = "E2E Brand"): Promise<void> {
  // service-role insert; REQUIRED non-null columns per V2 discovery.
  // Known: "userId", "brandName". Fill remaining NOT NULL columns with sane defaults
  // (e.g. createdAt/updatedAt if they lack defaults) — V2 output decides.
}
```
- Existing "BRAND user can post a deal" test: `await seedBrandProfile(userId!)` before the POST → still **201**.
- New: "brand without profile gets 403 BRAND_PROFILE_INCOMPLETE" → `setUserRole BRAND`, no seed → 403 + `body.code`.
- New: "direct REST insert without a complete profile is rejected by RLS":
```ts
const token = await accessTokenFrom(context);          // T2 helper — move it into helpers.ts as a shared export
const res = await request.post(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/Deal`, {
  headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}`,
             "Content-Type": "application/json", Prefer: "return=representation" },
  data: { "brandId": uid, "createdBy": uid, title: "RLS bypass attempt",
          url: "https://www.amazon.in/dp/B0RLSTEST", status: "PENDING_REVIEW" },
});
expect(res.status()).toBeGreaterThanOrEqual(400);
const { count } = await service().from("Deal").select("id", { count: "exact", head: true }).eq("title", "RLS bypass attempt");
expect(count).toBe(0);
```

**Implement `supabase/migrations/202610060003_deal_post_profile_gate.sql`** — **first read `202610020001_deals.sql:194-206` and merge every existing condition** (shown here is the profile addition; preserve any `createdBy`/title/status clauses verbatim):

```sql
drop policy if exists "Deal_insert_own" on public."Deal";
create policy "Deal_insert_own" on public."Deal" for insert to authenticated
  with check (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and title is not null and btrim(title) <> ''
    and public.brand_profile_complete(auth.uid()::text)   -- §14: profile readiness, never role alone
  );

drop policy if exists "Deal_update_own" on public."Deal";
create policy "Deal_update_own" on public."Deal" for update to authenticated
  using (
    auth.uid()::text = "brandId"
    and status in ('DRAFT','PENDING_REVIEW')
    and public.brand_profile_complete(auth.uid()::text)
  )
  with check (auth.uid()::text = "brandId" and status in ('DRAFT','PENDING_REVIEW'));
```

Policy names stay identical (`drop policy if exists` + recreate = true update). **Grants untouched** (V1/§18.5 stays a follow-up — SP1 hardens policies only). Apply after 001 (needs `brand_profile_complete`).

**Gate:** RG + U + E(deals.spec) · **Commit:** `feat(sp1): gate deal self-posting on BrandProfile completion (route + RLS)` — migration + route + tests together.

## Task 11 — Admin Applications console (route TDD)

**Pre-reads:** `apps/admin/src/app/(panel)/deals/page.tsx` (components to reuse: `PageHeader`, `DataTable`, `StatusBadge`, `Button`, `Sheet`, `cn` — **zero new CSS**) · `apps/admin/src/app/api/deals/[id]/route.ts` (auth + `logAdminAction` + notify order) · `apps/admin/src/lib/notify.ts` (`notifyUser` signature) · `apps/admin/src/lib/audit.ts`.

**RED** — `apps/admin/src/app/api/applications/route.test.ts` (clone the hoisted `h` builder from `deals/route.test.ts:4-37`, mocking `@/lib/session` + `@/lib/supabase/admin`):

```ts
it("merges both queues with applicant joins and keeps creator REVIEW raw", async () => {
  h.state.results["BrandApplication"] = [{ data: [{ id: "b1", userId: "u1", status: "PENDING",
    brandName: "Aurora", website: "https://a.in", category: "Beauty", contactEmail: "a@x.test",
    pitch: "…", rejectionReason: null, createdAt: "2026-10-06" }], error: null }];
  h.state.results["CreatorApplication"] = [{ data: [{ id: "c1", userId: "u2", status: "REVIEW",
    displayName: "Ravi", createdAt: "2026-10-05" }], error: null }];
  const res = await GET(requestWithQuery(""));
  const body = await res.json();
  expect(body.applications).toHaveLength(2);
  expect(body.applications.find((a: any) => a.kind === "creator").status).toBe("REVIEW");
  expect(body.applications.find((a: any) => a.kind === "creator").applicant.username).toBe("ravi");
  // sorted createdAt desc: brand first
});
it("filters by kind and by status", ...);
it("401s without an admin session", ...);   // requireAdminOrResponse mocked to return { error: Response(401) }
```

**RED** — `apps/admin/src/app/api/applications/[kind]/[id]/route.test.ts`:

```ts
it("passes the SESSION admin id as p_admin_user_id and ignores any id in the body", async () => {
  const res = await POST(reviewReq({ decision: "APPROVE", adminUserId: "attacker" }), ctx("brand", "b1"));
  expect(res.status).toBe(200);
  expect(h.rpc).toHaveBeenCalledWith("review_brand_application",
    expect.objectContaining({ p_admin_user_id: "admin-1", p_id: "b1", p_decision: "APPROVE" }));
  expect(JSON.stringify(h.rpc.mock.calls[0][1])).not.toContain("attacker");
});
it("400s REJECT without feedback before calling the RPC", ...);
it("maps 'already' errors to 409 and 'Feedback is required' to 400", ...);
it("creator kind dispatches approve_creator_application / reject_creator_application", ...);
it("sends the applicant decision email best-effort and writes logAdminAction", ...);
```
(`requireAdminOrResponse` mock returns `{ user: { id: "admin-1" } }` per `deals/route.test.ts:39-41`; `sendEmail` + `notifyUser` + `logAdminAction` all mocked.)

**Implement:**
1. `GET /api/applications` — `requireAdminOrResponse(request)` → service-role client →
   `from("BrandApplication").select('*, applicant:User!BrandApplication_userId_fkey(id, username, email, role, "isAdmin")').order("createdAt", { ascending: false })` + same for `CreatorApplication` → merge to `{ kind, id, userId, status, rejectionReason, createdAt, payload, applicant }` (brand payload = `{brandName, website, category, contactEmail, pitch}`; creator payload = `{displayName, tagline, bio, categoryId, …}`) → sorted desc → optional `?kind=brand|creator&status=…` filters (raw status match; UI maps `REVIEW` → label "In review") → `{ applications }`.
2. `POST /api/applications/[kind]/[id]/route.ts` — `type Ctx = { params: Promise<{ kind: string; id: string }> }`:
   - `requireAdminOrResponse(request)` → `const adminUserId = auth.user.id` (**session-derived; request bodies are never trusted for identity**).
   - `kind` validated ∈ {`brand`,`creator`} else 404; body `{ decision, feedback }` — decision ∈ {`APPROVE`,`REJECT`} else 400; `REJECT` with blank feedback → 400 `"Feedback is required"` **before** any RPC.
   - Dispatch (admin rpc client): brand → `review_brand_application { p_id, p_decision, p_feedback, p_admin_user_id }` · creator APPROVE → `approve_creator_application { p_application_id, p_admin_user_id }` · creator REJECT → `reject_creator_application { p_application_id, p_admin_user_id, p_reason }`.
   - Error mapping: `/already|not found|not eligible/` → 409 (or 400 for "Feedback is required"), else 500. (Friendly RPC messages pass through as `error`.)
   - Success: `logAdminAction({ action: \`application.${kind}.review\`, resourceType: kind === "brand" ? "BrandApplication" : "CreatorApplication", resourceId: id, after: { decision, feedback: feedback ?? null }, request })`.
   - Applicant email (both kinds): `sendEmail({ to, subject, html })` best-effort — brand's `to` comes from the RPC result `applicantEmail`; creator's from a `User.email` read. Subjects: `Your Getnayi brand application was approved` / `… needs changes` / `… application reviewed`.
   - **In-app rows:** brand kind — already inserted inside `review_brand_application` → do NOT double-insert. Creator kind — its legacy RPCs write none, so the route inserts via `notifyUser({ userId, type: "ACCOUNT_UPDATE", title, body, data })` (mirror `deals/[id]/route.ts:93-100`).
3. `(panel)/applications/page.tsx` — client component mirroring the deals page structure: `PageHeader title="Applications"` · filters chips `[all, brand, creator]` × status `[pending, review, approved, rejected]` · `DataTable` columns: Applicant (`username` + `email`), Kind, Payload preview (`brandName`/`displayName`), Submitted, Status (`StatusBadge`, label map `REVIEW → "in review"`) · row click → `Sheet` detail: applicant `dl` + full payload + feedback `textarea` + footer — **Approve** (`variant="primary"`) always enabled for PENDING rows, **Reject** (`variant="secondary"` + `text-like`) **disabled until feedback is non-blank** · busy/`actionError` states copied verbatim from the deals page · on success `load()` again.
4. `AdminSidebar.tsx` — new group after "People": `{ label: "Applications", items: [{ href: "/applications", label: "Applications", icon: FileCheck2 }] }` (add `FileCheck2` to the lucide import list).

**Gate:** AG + U · **Commit:** `feat(admin): Applications console — dual-kind queue + session-derived review dispatch`

## Task 12 — e2e security suite (spec §17 tests 1–12)

**Shared additions to `tests/e2e/helpers.ts`** (service-role, mirroring `setUserRole`):
- `seedBrandApplication(userId, overrides?)`, `seedCreatorApplication(userId, status, overrides?)` (overrides carry `createdAt` for the rate-cap fixture),
- `seedBrandProfile` (from T10),
- promote T2's `accessTokenFrom(context)` to an exported helper (REST-as-user calls).

**`tests/e2e/path-screen.spec.ts`** — fresh user, walk the onboarding UI (3 welcome → interests → username: fill unique handle, wait availability ✓) to step 5:
1. Choose **Shop & Discover / Continue as User** → URL `/feed`; service-role read: `role = 'USER'`, `onboardingIntent IS NULL`.
2. Choose **Create / Become a Creator** → URL `/settings/billing?intent=creator`; `role='USER'` unchanged, `onboardingIntent='CREATOR'`.
3. Choose **For Brands / Become a Brand** → URL `/brand/application`; `role='USER'` unchanged, `onboardingIntent='BRAND'`.
4. (path screen is also spec test 12's "never diverts an onboarding-completed user": fresh user + `markOnboarded` equivalent → `goto("/onboarding")` → lands `/feed`.)

**`tests/e2e/brand-application.spec.ts`** (extend T2 — reuse `service()` + `accessTokenFrom`):
- **4.** submit via `POST /api/brand/application` (cookie auth) → service read: role unchanged `USER`; `Notification` row with `data.kind='brand_application'` exists for applicant; `AuditLog` row `BRAND_APPLICATION_SUBMITTED` exists.
- **5.** review unreachable: REST `rpc/review_brand_application` with anon apikey + no token → ≥400; with a normal user's token → ≥400 (EXECUTE revoked from `authenticated`).
- **6.** seed PENDING → `service().rpc("review_brand_application", { p_id, p_decision: "APPROVE", p_feedback: null, p_admin_user_id: <admin id> })` → ok ⇒ exactly one status change, `User.role='BRAND'`, `AuditLog BRAND_APPLICATION_REVIEWED` row, applicant `Notification` row (counts asserted with head-count queries).
- **8.** `setUserRole(uid,"SUSPENDED")` → submit → 4xx; seed PENDING for the suspended user → review APPROVE → error `/not eligible/`.
- **9.** duplicates: (a) two `Promise.all` REST submits → at most one 2xx, `count(status='PENDING') = 1`; (b) two raw `service().from("BrandApplication").insert(...)` with identical `userId` → second fails `error.code === "23505"`, count = 1.
- **10.** concurrent approval: `Promise.all([rpc(APPROVE), rpc(APPROVE)])` → exactly one fulfilled, one rejected `/already/`; `User.role` written once; `count(status='APPROVED') = 1`.
- **11.** cross-user brand submit (T2-style REST with `p_user_id: victim` → ≥400, victim has no row) · reject-without-feedback → error `/Feedback is required/` · reapply: seed REJECTED → submit → PENDING · cap: seed 3 rows with `createdAt` 0–29 days ago → 4th submit → 4xx message `/limit reached.*after \d{4}-\d{2}-\d{2}/`.

**`tests/e2e/creator-capability.spec.ts`** (spec §17 test 7):
**Pre-read first:** existing upload/creator e2e fixtures (`grep -l "create-upload\|/upload" tests/e2e/*.spec.ts`) — reuse their subscription/quota setup verbatim; do not invent plan seeds. If publish has no e2e vehicle, add the unit fallback in `entitlements.test.ts` (`gateVideoUpload` with mocked `isApprovedCreator → true` resolves `ok`) and note it in Findings.

```ts
test("approved creator converted to BRAND keeps every creator capability", async ({ context, page, request }) => {
  // fixture: creator user + approved CreatorApplication + subscription/quota rows (from existing spec)
  // convert: service rpc review_brand_application APPROVE -> role BRAND
  // snapshot before: User.plan/planStatus + UsageCounter remaining
  await page.goto("/upload");            // expect NOT redirected -> url stays /upload
  await page.goto("/creator/workspace"); // 200, no redirect
  await page.goto("/settings/billing");  // 200
  // create-upload POST (mirror existing upload spec request shape) -> 201
  // analytics endpoint (existing creator analytics route) -> 200
  // after: plan + quota identical to snapshot
});
test("pure BRAND still cannot upload", async ({ context, page, request }) => {
  // setUserRole(uid, "BRAND"), no creator application
  await page.goto("/upload");   // redirects to /become-creator
  // create-upload POST -> 403
});
```

**Run:** `npx playwright test tests/e2e/path-screen.spec.ts tests/e2e/brand-application.spec.ts tests/e2e/creator-capability.spec.ts tests/e2e/deals.spec.ts` (dev server up). Full suite runs in T13.

**Gate:** E · **Commit:** `test(sp1): e2e security suite — path screen, application review, capability pins`

## Task 13 — Docs + full completion gate

1. **`AGENTS.md`** — three surgical additions (read the file, insert into the matching sections):
   - Architecture list: `src/lib/account-paths.ts` — SP1 status contract (`getAccountPaths` + `GET /api/me/account-paths`) · `/brand/application` self-serve route · admin `/applications` review console.
   - New bullet **SP1 capability rule**: `hasCreatorCapability = role∈{CREATOR,ADMIN} OR (BRAND ∧ EXISTS approved CreatorApplication)` — every creator gate keys off it; roles change only via review RPCs; `brand_profile_complete()` gates deal self-posting (route + RLS).
   - Schema note: migrations `202610060001-0003` are hand-applied via SQL editor (same rule as existing migrations).
2. **Full completion gate** — run all, paste outputs into the Gate log below:
```
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm test                                  # root vitest + admin config
cd apps/admin && npm run typecheck && npm run lint
npx playwright test                       # full e2e, dev server up
$env:VISUAL_APP_DIR='C:\Users\venug\AppData\Local\Temp\opencode\visual'; npm run test:visual
```
Path screen is onboarding step 6; captured baselines show step 1 → `test:visual` must pass with **zero** updated snapshots. Any diff is a finding to investigate — never a free `:update`.
3. **Commit:** `docs(sp1): AGENTS notes + full completion gate` (explicit paths only).

---

## Commit ledger (check off as each lands)

- [ ] T1 `feat(sp1): BrandApplication migration — table, intent column, application RPCs`
- [ ] T2 `fix(sp1): pin creator submit to auth.uid + capability-guard save_my_creator_profile`
- [ ] T3 `feat(sp1): brand application validation + friendly error mapping`
- [ ] T4 `feat(sp1): brand application submit/read API with rate cap + confirmation email`
- [ ] T5 `feat(sp1): account-paths status contract + /api/me/account-paths`
- [ ] T6 `feat(sp1): canonical hasCreatorCapability predicate wired into flow/upload/workspace/billing gates`
- [ ] T7 `feat(sp1): /brand/application five-state application route`
- [ ] T8 `feat(sp1): Settings Your Getnayi Account section with server-derived rows`
- [ ] T9 `feat(sp1): onboarding path screen with intent recording and post-onboarding diversion`
- [ ] T10 `feat(sp1): gate deal self-posting on BrandProfile completion (route + RLS)`
- [ ] T11 `feat(admin): Applications console — dual-kind queue + session-derived review dispatch`
- [ ] T12 `test(sp1): e2e security suite — path screen, application review, capability pins`
- [ ] T13 `docs(sp1): AGENTS notes + full completion gate`

## Spec §17 → task coverage map

| Spec test | Task |
|---|---|
| 1–3 path choices never change role | T9 impl + T12 pin |
| 4 submit never changes role | T4 impl + T12 pin |
| 5 review unreachable for non-admins; admin id session-derived | T1 grants + T11 session id + T12 REST pin |
| 6 approve = one transition + role write + audit + notification | T1 RPC + T12 pin |
| 7 capability pins (converted brand keeps all; pure brand denied) | T6 impl + T12 pin (+ unit fallback for publish) |
| 8 suspended blocks submit + approval | T1/T11 + T12 pin |
| 9 concurrent submission → exactly one PENDING (RPC + index) | T1 index + T12 both races |
| 10 concurrent approval → exactly one transition | T1 row lock + T12 pin |
| 11 cross-user/IDOR · reapply · 3-per-30-days · feedback mandatory | T2 RED-first + T1 + T12 |
| 12 §10 derivation 8 states · never re-diverts · §14 pins | T5 unit · T12 path · T10 e2e |

## Pinned decisions (resolved here — nothing else to ask)

- Spec §9's `get_deal_categories` **does not exist in the repo** — category options come from `GET /api/categories` (`get_categories_with_counts`); the application stores the category's display name as text. Factual correction, not a design change.
- `/brand/` is a public prefix (`state.ts:121`) → `/brand/application` performs its own session check in the page (T7).
- Notification `type` value + AuditLog `id` column: one SQL probe inside T1 (`select distinct type from "Notification" limit 20;` + AuditLog `id` default) — use the observed convention.
- DB nullability follows spec §5 literally (only `brandName`/`contactEmail` NOT NULL); the RPC validates all five fields, so stored rows never hold blanks.
- Website normalization: bare domain → `https://` prefix (T3 test pins it); DB stores the normalized value.
- Creator-kind decision email + in-app row are sent by the admin route (its legacy RPCs write neither); brand-kind in-app rows ride the RPC transaction — never both.
- **Live-DB probe (2026-10-06): `Notification.type` is CHECK-constrained** (allowed: LIKE, COMMENT, FOLLOW, MENTION, PRODUCT_UPDATE, PRICE_DROP, CREATOR_UPDATE, BRAND_OPPORTUNITY, POLICY_UPDATE, SECURITY, broadcast, legal, SUBSCRIPTION, REPORT_UPDATE, MODERATION, ACCOUNT_UPDATE). Every planned `type` value is `ACCOUNT_UPDATE` — there is no bare `ACCOUNT`. Also live-checked: title 1–120 chars, body ≤500. `User.role` CHECK already allows `BRAND`; `User.isAdmin` exists; `AuditLog.id` defaults to `gen_random_uuid()::text`.

## Findings appendix (fill during execution)

_(paste V1–V5 + T1 smoke + T2 RED screenshots here as they run)_
