# PRODUCTION RELEASE PLAN — Creator application RPC (IDOR + presence-aware v2)

- **Branch:** `feat/creator-application-fields` → **merged to `main` `8b7f809e` (#135)**
- **Relevant commits:** `23291c0f` (RPC), `72b84fa2` (plan-change PATCH), `c232ed80` (premium SaaS journey)
- **Status:** ✅ EXECUTED — main + admin production deployments current on `8b7f809e3`; `GET /api/version` digest changed; login renders; admin gate 404 (protected).

---

## 1. Production findings (read-only, 2026-11-06)

| Question | Answer |
|---|---|
| Which CreatorApplication RPC does production use? | Old `submit_creator_application` (11-param) — `origin/main` route calls it with named args |
| Does the old RPC exist in production? | Yes — SECURITY DEFINER, owner `postgres`, ACL `{authenticated, service_role}` |
| Does v2 exist in production? | **No** — no `submit_creator_application_v2` in `pg_proc` |
| Any deployed app/integration depending on the old RPC? | Main app route (deployed from `origin/main`); e2e IDOR test (updated on this branch). No admin/cron usage |
| Did the vulnerable v2 (un-pinned / 18-param) ever exist in production? | **No** — only staging migrations `202611060001/002` carried it; never applied to prod |
| Does `portfolioUrls` exist in production? | No — `CreatorApplication` has only the original 17 columns |
| Does production schema match staging assumptions? | Staging = prod snapshot + `202611060001/002/070001`. Prod lacks all screening columns and v2. The release migration below must add them in one step |

**IDOR production exposure assessment:** production is NOT vulnerable today — the old function carries the SP1 auth pin (`auth.uid()`-pinned, verified on staging). The un-pinned v2 existed only on staging. The release hardens the current single RPC and adds the screening fields.

---

## 2. Rollout strategy — expand-contract

| Step | Phase | Action |
|---|---|---|
| 1 | **Expand** | Apply migration `202611080000` (below): add screening columns + `portfolioUrls`, create pinned `submit_creator_application_v2(jsonb)`, update `get_my_creator_application`. **Old RPC remains.** |
| 2 | Deploy | Deploy main app (new route/types) + admin app (new payload/types). Both call v2. |
| 3 | Verify | Post-deployment checks (section 6). Old RPC stays available for any stale caller during the window. |
| 4 | **Contract** | After successful verification + traffic soak, apply migration `202611080001`: drop old `submit_creator_application`. |
| 5 | Verify | Re-run checks; confirm old RPC absent. |

Dependency: the app deploy (step 2) must follow the expand migration — the new route calls v2 which must exist. The contract drop must follow the deploy — never before.

---

## 3. Migration 1 — expand (`202611080000_prod_creator_app_expand.sql`)

```sql
begin;
-- A) screening columns (nullable; matches 202611060001 + portfolioUrls)
alter table public."CreatorApplication"
  add column if not exists "audienceSize" text,
  add column if not exists "contentLanguages" text[],
  add column if not exists "contentFormats" text[],
  add column if not exists "publishFrequency" text,
  add column if not exists "productExperience" text,
  add column if not exists "motivation" text,
  add column if not exists "equipment" text,
  add column if not exists "portfolioUrls" text[];

alter table public."CreatorApplication"
  add constraint if not exists CreatorApplication_audience_size_check
    check ("audienceSize" is null or "audienceSize" in ('0-10k','10k-50k','50k-100k','100k-500k','500k+')),
  add constraint if not exists CreatorApplication_publish_frequency_check
    check ("publishFrequency" is null or "publishFrequency" in ('daily','weekly','biweekly','monthly','occasional'));

-- B) pinned, presence-aware JSONB v2 (body == 202611070001)
create or replace function public.submit_creator_application_v2(p_data jsonb)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp'
as $$
-- [full body from supabase/migrations/202611070001_creator_application_v2_pin_and_presence.sql]
$$;

revoke all on function public.submit_creator_application_v2(jsonb) from public, anon, authenticated;
grant execute on function public.submit_creator_application_v2(jsonb) to authenticated;

-- C) GET returns screening fields (drop + recreate: OUT row type changed)
drop function if exists public.get_my_creator_application();
create function public.get_my_creator_application()
returns table(... ) -- full column list from 202611070001
language sql stable security definer set search_path to 'public','pg_temp'
as $$ select ... $$;

revoke all on function public.get_my_creator_application() from public, anon;
grant execute on function public.get_my_creator_application() to authenticated, service_role;
commit;
```

> The exact SQL is copied verbatim from the staged migration `202611070001` (phrase for phrase) — it has been exercised on staging including the 14-point live matrix. Do not hand-edit the function body during release.

## 4. Migration 2 — contract (`202611080001_prod_creator_app_contract.sql`)

```sql
begin;
drop function if exists public.submit_creator_application(
  text, text, text, text, text, text, text, text, text, text, text[]);
commit;
```

---

## 5. Pre-deployment checks

- [ ] Staging is green: `node scripts/verify-creator-rpc.mjs` (14/14), `npm test`, typechecks/lints, builds.
- [ ] Prod read-only snapshot recorded: functions (`pg_proc`) and `CreatorApplication` columns (section 1) — already captured.
- [ ] Confirm no other branch/deploy still calls the old RPC (grep `submit_creator_application` excluding v2): only `origin/main` route + docs; both superseded by this deploy.
- [ ] Confirm `NEXT_PUBLIC_SUPABASE_*` on Vercel Production are prod values (no accidental staging pointer).

## 6. Post-deployment verification SQL (SELECT only)

```sql
-- functions present
select proname, pg_get_function_identity_arguments(oid)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and proname like '%creator_application%'
order by proname;

-- columns present
select column_name from information_schema.columns
where table_schema='public' and table_name='CreatorApplication'
  and column_name in ('audienceSize','contentLanguages','contentFormats','publishFrequency','productExperience','motivation','equipment','portfolioUrls');

-- grants
select p.proname, p.proacl from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('submit_creator_application_v2','get_my_creator_application');
```

### RPC security tests (post-release, staging-first then prod-safe)

- Run `node scripts/verify-creator-rpc.mjs` against staging (full matrix: self-submit, preserve/clear/update, cross-user `P0001`, service-role `P0001`, anon 401, bad enum 400, GET fields, old-RPC-absent).
- After the contract step, re-run and assert old RPC returns `PGRST202`/404.

## 7. Rollback

| Step | Rollback |
|---|---|
| Expand migration | Additive only. To fully reverse: drop v2, restore `get_my_creator_application` old definition (202609220001), drop the 8 columns. **Data written to the new columns after release would be lost** if rolled back (no backfill path) — hence contract step is the safer point to reverse |
| Contract migration | Re-create old 11-param pinned function from `202610060002` body (exact SQL kept in repo). No data loss |
| App deploy | Deploy previous build; if rolled back past expand, previous app (old route) keeps working because old RPC still exists until contract |

**Rollback limitations:** the expand→contract window cannot be shrunk to zero; a rollback after contract requires re-creating the old function (safe, two statements). Dropping the new columns later would discard screening data.

## 8. Compatibility strategy

- Both RPCs coexist during the window: old deployed clients (if any) keep working; new app uses v2.
- v2 is strict: authenticated-only, self-only pin, presence-aware — identical semantics to the old function for full submissions, with the new contract for partial resubmits.
- After contract, any stale caller of the old name gets `PGRST202` (function not found) — acceptable; coordinate the app deploy to be the single writer.

## 9. Application deployment order (required)

1. DB **expand** migration (`202611080000`) — SQL editor, one transaction.
2. Deploy **main app** (this branch: route + `applications.ts` + types) and **admin app** (applications route + types) — same release train.
3. Run post-deployment verification (section 6) + smoke: submit an application via UI.
4. DB **contract** migration (`202611080001`) after soak.
5. Final verification.

---

## 10. Release blockers (must fix before go-live)

1. **`/api/billing/plan-change` used the wrong HTTP method — FIXED on this branch.**
   - Was: `POST /v1/subscriptions/{ref}`; Razorpay's update endpoint is **`PATCH /v1/subscriptions/:id`** (docs verified; 404 “no Route matched” reproduced).
   - Was: body included `notes` (not an updatable field → 400 after method fix).
   - Fix (follow-up commit on `feat/creator-application-fields`): method `PATCH`, body `{ plan_id }` only; route tests pin the contract (9/9).
2. **Visual `/login/mfa` test requires valid `.env.local` `E2E_MFA_EMAIL/PASSWORD`** — currently invalid creds make 2 visual cases fail locally (environment fixture, not rendering).
3. **Hobby deploy cap** — active project uses 2 apps per push; if ship day's rolling 24h deployments approach 100, use the deploy-hook recovery documented in AGENTS.md. (Operational, not code.)

## 11. Payment/credit-card status (kept separate from prod assumptions)

- Backend lifecycle verified on staging via signed webhook simulation (`subscription.activated` → PRO/ACTIVE, ref binding, pending clear, idempotency, cancel rules).
- Human card step remains: see `docs/testing/MANUAL_TEST_CARD_PROCEDURE.md` (test card `4111 1111 1111 1111`).
- Plan-change defect (10.1) is independent of the card step and blocks Go; the upgrade UX until fixed.
