# Implementation Plan — Elite request, time-boxed grant, switch warning

**Date:** 2026-10-16
**Status:** draft, pending `plan-eng-review`
**Scope:** a **new subsystem**. Depends on `2026-10-16-creator-funnel-repair.md` shipping first
(Elite is requested from the billing surface this plan takes over).

---

## WHAT

Replace the `mailto:` invite link with a real four-stage creator funnel:

1. **Apply** → creator application, reviewed (shipped).
2. **Approved** → free plan active, publish immediately (already true — see NOT-in-scope).
3. **Upgrade** → Creator Silver ₹399/mo or Creator Gold ₹799/mo, self-serve (shipped).
4. **Elite** → requested by the creator, approved by an admin **who chooses the duration**
   (1/3/6/9/12 months, or custom). **No charge.** Time-boxed. Expires automatically.

The tricky branch, stated by the user:

> if they're on Gold/Silver and Elite is approved, they keep their plan and full limits and
> get an option to switch — but on switching, warn that **no Gold or Silver will be available
> anymore**, then accept or not.

So an Elite approval must not silently destroy a plan someone paid for.

## WHY the current design cannot carry this

| Requirement | What the code does today | Gap |
|---|---|---|
| Request Elite | `EliteStrip.tsx:24` opens `mailto:support@getnayi.com` | No row, no state, no status |
| Admin approves with a duration | no elite kind anywhere in `apps/admin` | `applications/[kind]` accepts only `brand` \| `creator` (`route.ts:11`) |
| Duration ≠ 30 days | `apply_plan_event()` hardcodes `v_renews := greatest(...) + interval '30 days'` (`202609160003:66-70`) | A 3-month grant is unrepresentable |
| Buy Elite | `checkout/route.ts:27` — *"ELITE is invite-only: it never resolves and 404s here"* | **Deliberate.** Elite must never go through Razorpay |
| Auto-expire | `reconcile_subscriptions()` sweeps `planStatus in ('ACTIVE','PAST_DUE')` with a **2-day grace** (`202609160004:16,32-34`) | Right hook, wrong clock and no grant record |

**What already fits, and must be reused rather than rebuilt** (plan-eng-review Step 0.1):

- `PlanEvent`'s CHECK already permits `MANUAL_GRANT` / `MANUAL_REVOKE` / `PLAN_CHANGED` /
  `EXPIRED` — the audit trail exists.
- `protect_user_plan()` already restricts `plan`/`planStatus`/`planStartedAt`/`planRenewsAt`/
  `planRef` writes to `service_role` — grants are already admin-only at the DB layer.
- `reconcile_subscriptions()` is already scheduled daily (`vercel.json` 04:00) — **no new
  cron**, which matters because the Hobby plan forbids >1 invocation/day per path and
  `verify:crons` enforces it in pre-commit + CI.
- `plan_status_next('NONE') = ['ACTIVE','PAST_DUE','EXPIRED']` and
  `plan_status_next('ACTIVE') = ['ACTIVE','PAST_DUE','CANCELLED','EXPIRED','REFUNDED','CHARGEBACK']`
  (`202610150001:28-29`).

## Architecture

```
                          CREATOR                         ADMIN
                            │                              │
 1. apply ── POST /api/creator/elite ──┐                   │
                            submit_elite_request()         │
                            EliteGrant.state=REQUESTED     │
                            │                              │
                            │          GET /api/applications?kind=elite
                            │  ───────────────────────────►│
                            │                    decide_elite_request(
                            │                      id, APPROVE,
                            │                      duration_days)      ◄── picker:
                            │                    ┌─────────────┤          1/3/6/9/12/custom
                            │                    │             │
                     plan=FREE?              plan paid (PRO/GOLD)
                            │                    │
                  apply_plan_event(        EliteGrant.state=OFFERED
                    'MANUAL_GRANT',        (plan UNTOUCHED — they keep
                    'ELITE','ACTIVE',       their Gold and its limits)
                    p_renews_at => now+duration)
                  state=ACTIVE             │
                            │              ▼
                            │      Switch to Elite?
                            │      ┌─ DECLINE → state=DECLINED, keeps PRO/GOLD
                            │      └─ ACCEPT  → confirm dialog:
                            │                  "Silver/Gold will no longer be
                            │                   available. When Elite ends you
                            │                   fall to Free."
                            │                  → cancel Razorpay sub
                            │                  → apply_plan_event('MANUAL_GRANT',
                            │                      'ELITE','ACTIVE', p_renews_at)
                            │                  → state=ACTIVE
                            ▼
                  reconcile_subscriptions()  [daily 04:00, existing cron]
                    ELITE past validUntil at 0-grace
                      → apply_plan_event('MANUAL_REVOKE','FREE','EXPIRED')
                      → state=EXPIRED
```

State machine (one table, one row per request cycle):

```
        submit                  admin approve                admin reject
REQUESTED ─────► (same row) ────────────────► OFFERED ─┐   ┌────► REJECTED
     ▲              │   plan=FREE → ACTIVE    │        │   │        │
     │              └────────────────────────►┘        │   │        │
     │                                                 │   │        └── may re-request ──┐
     │                            creator              │   │                             │
     │                            ├─ accept ► ACTIVE ──┤   │                             │
     │                            └─ decline ► DECLINED┘   │                             │
     │                                                     │                             │
     └─────────────────────────────────────────────────────┴─────────────────────────────┘
                              EXPIRED (grant lapsed) · REVOKED (admin withdrew)
```

Only `REQUESTED`/`REJECTED`/`DECLINED`/`EXPIRED`/`REVOKED` may re-request;
the partial unique index below enforces one open row per user.

## Self-contained references

| Fact | Value |
|---|---|
| Eligibility | `hasCreatorCapability = role∈{CREATOR,ADMIN} OR (BRAND ∧ EXISTS approved CreatorApplication)` — reuse, never re-derive |
| Capability RPC | `has_creator_capability(uuid)` (security definer, `202610060002`) |
| Admin dispatch | `apps/admin/src/app/api/applications/[kind]/[id]/route.ts`, `type Kind = "brand" \| "creator"` at line 11, `rpcName` switch at 79-85, audit at 124, email at 168-175 |
| Admin console | `apps/admin/src/app/(panel)/applications/page.tsx` |
| Creator entry | `EliteStrip.tsx` (billing), `settings` Creator row, `/become-creator` |
| Plan read | `getSubscription(userId)` → reads **only** `User.plan`/`planStatus`/`planStartedAt`/`planRenewsAt`/`planRef` (`entitlements.ts:20-40`) |
| Entitlements | `entitlementsFor()` → `ACTIVE` only; else `PlanEntitlements.FREE` (`entitlements.ts:10,43`) |
| ELITE entitlements | `videoLimit:100, analytics, 1080p, priorityModeration, verifiedBadge` (`types.ts:62`) |
| Plan rank | ELITE = 3, top of ladder (`types.ts:80-85`) |
| New table types | regenerate `src/types/database.types.ts` **and** `apps/admin/src/types/database.types.ts` |

---

## Task 1 — Migration: grant duration + `EliteGrant`

**File:** `supabase/migrations/202610170001_elite_grant.sql`

### 1a. Give `apply_plan_event` an explicit renewal target

**Why not a bespoke `grant_elite()` RPC:** the plan columns are written by exactly one
function today, and `protect_user_plan()` exists so that stays true. A second writer is how
audit trails fork. This is additive — the parameter defaults to `null`, so every existing
caller keeps the 30-day behaviour byte-for-byte.

```sql
create or replace function public.apply_plan_event(
  p_user_id      text,
  p_event        text,
  p_to_plan      text default null,
  p_to_status    text default null,
  p_reason       text default null,
  p_actor        text default null,
  p_provider_ref text default null,
  p_meta         jsonb default '{}'::jsonb,
  p_renews_at    timestamptz default null      -- NEW: null = existing 30-day logic
)
```

Inside, replace the renewal computation (lines 66-73) with:

```sql
  if p_renews_at is not null then
    v_renews := p_renews_at;                 -- explicit grant window wins
  elsif v_status = 'ACTIVE' then
    v_renews := greatest(
      coalesce((select "planRenewsAt" from public."User" where id = p_user_id), now()),
      now()
    ) + interval '30 days';
  else
    v_renews := (select "planRenewsAt" from public."User" where id = p_user_id);
  end if;
```

`p_renews_at` must only be honoured for `p_event in ('MANUAL_GRANT','MANUAL_REVOKE')` — a
Razorpay webhook must not be able to name its own expiry. Guard it:

```sql
  if p_renews_at is not null
     and p_event not in ('MANUAL_GRANT','MANUAL_REVOKE') then
    raise exception 'p_renews_at is reserved for manual grant events';
  end if;
```

**Rollback:** re-apply `202609160003_tier2_plan_transitions.sql`.

### 1b. `EliteGrant` table

```sql
create table if not exists public."EliteGrant" (
  id            uuid primary key default gen_random_uuid(),
  "userId"      text not null references public."User"("id") on delete cascade,
  "grantedById" text references public."User"("id"),
  "grantedAt"   timestamptz not null default now(),
  "durationDays" integer not null check ("durationDays" between 1 and 3660),
  "validUntil"  timestamptz not null,
  state         text not null default 'REQUESTED',
  "priorPlan"   text,
  "priorStatus" text,
  "decidedAt"   timestamptz,
  "decisionBy"  text,
  note          text,
  feedback      text,
  constraint EliteGrant_state_check check (
    state = any (array['REQUESTED','OFFERED','ACTIVE','DECLINED',
                       'REJECTED','EXPIRED','REVOKED'])
  ),
  constraint EliteGrant_prior_plan_check check (
    "priorPlan" is null or "priorPlan" = any (array['FREE','PRO','GOLD','ELITE'])
  )
);

-- one open request/grant per user, enforced by the DB not the app
create unique index if not exists "EliteGrant_open_uidx"
  on public."EliteGrant"("userId")
  where state in ('REQUESTED','OFFERED','ACTIVE');

create index if not exists "EliteGrant_state_idx"
  on public."EliteGrant"(state, "validUntil")
  where state = 'ACTIVE';            -- the expiry sweep's only lookup

alter table public."EliteGrant" enable row level security;

revoke all on public."EliteGrant" from anon;
revoke all on public."EliteGrant" from authenticated;
grant select, insert, update, delete on public."EliteGrant" to service_role;
-- creators read their own rows only; all writes go through security-definer RPCs
grant select on public."EliteGrant" to authenticated;

create policy "EliteGrant: read own"
  on public."EliteGrant" for select
  to authenticated
  using ("userId" = (select auth.uid()::text));
```

> Supabase default ACLs grant `anon`/`authenticated` **ALL** on new public tables — the
> explicit `revoke` above is mandatory, not stylistic (audit H2, `202609160002:6-11`).

### 1c. RPCs

```sql
-- creator: raise a request. SECURITY DEFINER so eligibility is checked once, centrally.
create or replace function public.submit_elite_request(p_note text default null)
returns jsonb language plpgsql security definer
set search_path to 'public', 'pg_temp' as $$
declare
  v_uid  text := auth.uid()::text;
  v_open public."EliteGrant"%rowtype;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  if not exists (
    select 1 from public."User" u where u.id = v_uid and u.role in ('CREATOR','ADMIN')
  ) then
    raise exception 'only approved creators may request Elite';
  end if;

  -- the partial unique index is the real guard; this turns its error into a sentence
  select * into v_open from public."EliteGrant"
   where "userId" = v_uid and state in ('REQUESTED','OFFERED','ACTIVE')
   limit 1;
  if found then
    raise exception 'you already have an open Elite %',
      case v_open.state when 'REQUESTED' then 'request'
                        when 'OFFERED'   then 'offer' else 'grant' end;
  end if;

  insert into public."EliteGrant"("userId", "durationDays", "validUntil", note)
  values (v_uid, 0, now() + interval '60 days', nullif(btrim(coalesce(p_note,'')),''));
  -- durationDays/validUntil are overwritten at approval; the 60d row TTL
  -- keeps abandoned requests from blocking a retry forever.

  return jsonb_build_object('ok', true);
end; $$;

revoke all on function public.submit_elite_request(text) from public, anon, authenticated;
grant execute on function public.submit_elite_request(text) to authenticated;
```

`decide_elite_request(p_id, p_decision, p_duration_days, p_feedback)` — `service_role` only.
On **APPROVE**:

```sql
  v_now       := now();
  v_until     := v_now + make_interval(days => p_duration_days);
  v_priorPlan := u.plan;  v_priorStatus := u."planStatus";

  update public."EliteGrant" set
    state = case when v_priorPlan = 'FREE' then 'ACTIVE' else 'OFFERED' end,
    "grantedById" = p_admin, "grantedAt" = v_now,
    "durationDays" = p_duration_days, "validUntil" = v_until,
    "priorPlan" = v_priorPlan, "priorStatus" = v_priorStatus,
    "decidedAt" = v_now, "decisionBy" = p_admin, feedback = p_feedback
  where id = p_id and state = 'REQUESTED';

  -- ONLY the no-conflict path writes the plan here. A paid holder keeps their
  -- plan until they personally accept.
  if v_priorPlan = 'FREE' then
    perform public.apply_plan_event(
      p_user_id   => p_user_id,
      p_event     => 'MANUAL_GRANT',
      p_to_plan   => 'ELITE',
      p_to_status => 'ACTIVE',
      p_reason    => 'elite grant: approved for ' || p_duration_days || ' days',
      p_actor     => 'admin:' || p_admin,
      p_meta      => jsonb_build_object('grantId', p_id, 'durationDays', p_duration_days),
      p_renews_at => v_until
    );
  end if;
```

`accept_elite_offer(p_id)` / `decline_elite_offer(p_id)` — `authenticated`, owner-only:

```sql
-- accept: the one place a paid plan is surrendered, and only on request
perform public.apply_plan_event(
  p_user_id => v_uid, p_event => 'MANUAL_GRANT',
  p_to_plan => 'ELITE', p_to_status => 'ACTIVE',
  p_reason  => 'elite offer accepted; ' || v_priorPlan || ' surrendered',
  p_actor   => 'creator:' || v_uid,
  p_meta    => jsonb_build_object('grantId', p_id, 'priorPlan', v_priorPlan),
  p_renews_at => v_until);
update public."EliteGrant" set state='ACTIVE', "decidedAt"=now(), "decisionBy"=v_uid
 where id = p_id and state = 'OFFERED' and "userId" = v_uid;
```

Rejection: `state='REJECTED'` (row stays, the partial index releases, re-request allowed).

**Gate:** migration applied through the Supabase SQL editor by hand — same rule as every
other migration in this repo (never an ORM push).

---

## Task 2 — Expiry inside the existing reconcile sweep

**File:** extend `reconcile_subscriptions()` in a new migration (do **not** edit
`202609160004` — migrations are immutable).

Add **before** the existing paid sweep, in the same transaction:

```sql
  -- Elite grants expire on the day they were granted, not 2 days late.
  for v_row in
    select g.id, g."userId"
      from public."EliteGrant" g
      join public."User" u on u.id = g."userId"
     where g.state = 'ACTIVE'
       and g."validUntil" < now()
       and u.plan = 'ELITE'
     order by g."validUntil" asc
     limit greatest(1, least(p_limit, 1000))
     for update skip locked
  loop
    begin
      -- FREE + EXPIRED: `plan <> 'FREE'` consistency checks don't fire on a free
      -- account, EXPIRED is reachable from ACTIVE, and EXPIRED -> ACTIVE is
      -- allowed so a later re-grant works. NONE is NOT reachable from ACTIVE
      -- (202610150001:29), which is why this is EXPIRED and not NONE.
      perform public.apply_plan_event(
        p_user_id   => v_row."userId",
        p_event     => 'MANUAL_REVOKE',
        p_to_plan   => 'FREE',
        p_to_status => 'EXPIRED',
        p_reason    => 'reconcile: elite grant lapsed',
        p_actor     => 'reconcile',
        p_meta      => jsonb_build_object('grantId', v_row.id)
      );
      update public."EliteGrant" set state = 'EXPIRED' where id = v_row.id;
      v_expired := v_expired + 1;
    exception when others then
      continue;   -- one bad row must not abort the sweep (matches existing pattern)
    end;
  end loop;
```

Because it runs first, an Elite row is already `EXPIRED` before the paid sweep re-queries
`planStatus in ('ACTIVE','PAST_DUE')`, so it is never double-processed.

**No `vercel.json` change.** `subscription-reconcile` stays at `0 4 * * *`.

**Test:** `src/app/api/cron/subscription-reconcile/route.test.ts` (extend) — assert a grant
whose `validUntil` is in the past is revoked with `plan='FREE'`, `status='EXPIRED'`, and that
a grant expiring in the future is untouched.

---

## Task 3 — Main-app API

**File:** `src/app/api/creator/elite/route.ts` (new)

| Method | Behaviour |
|---|---|
| `GET` | caller's latest `EliteGrant` + derived UI state (`none` / `requested` / `offer` / `active` / `rejected` / `expired`). 404 when none. |
| `POST` | `{ action: "request" \| "accept" \| "decline", note? }` → the matching RPC. 409 on `unique_violation` (open row) with the human sentence. |

Mirrors `src/app/api/creator/application/route.ts` exactly: same `getCurrentUser()` guard,
same `ipKey`/`rateLimit` pair (add `ELITE_REQUEST` to `src/lib/rate-limit.ts`), same error
envelope `{ error: { code, message } }`, `runtime = "nodejs"`, `dynamic = "force-dynamic"`.

**Side effect on accept (not in SQL):** cancelling the Razorpay subscription. Do it in the
route, after the RPC succeeds, by calling Razorpay's cancel API on
`subscription.providerRef` with `cancel_at_cycle_end: false` — the user has explicitly
surrendered the plan. Best-effort with a logged failure: the plan switch already committed,
and a leaked sub that bills a plan they no longer have is worse than a loud log. Record the
outcome in `PlanEvent.meta` via the RPC's `p_meta`.

**Test:** `src/app/api/creator/elite/route.test.ts` (new) — follow
`src/app/api/billing/checkout/route.test.ts`'s mock pattern.

---

## Task 4 — Creator UI

**Files:**
- `src/app/(main)/settings/billing/EliteStrip.tsx` — replace `mailto:` with the real flow
- `src/app/(main)/settings/billing/EliteSwitchDialog.tsx` — **new**, the warning

`EliteStrip` gains states:

| Grant state | Renders |
|---|---|
| none | "Request Elite" button → `POST {action:"request"}` |
| `REQUESTED` | "Requested — under review" + `validUntil` as the response deadline |
| `OFFERED` + holder on FREE | "Switch to Elite" (auto-accepted case is already active) |
| **`OFFERED` + holder on PRO/GOLD** | **"Switch to Elite" → opens `EliteSwitchDialog`** |
| `ACTIVE` | "Elite active until 12 Jan 2027" + days remaining |
| `REJECTED` | reason + "Request again" |
| `EXPIRED` | "Your Elite access ended" + "Request again" |

`EliteSwitchDialog` is the one-way door, so it uses an explicit confirm — never a bare
`window.confirm`, and it must not dismiss on backdrop click:

```
┌──────────────────────────────────────────────┐
│ Switch to Elite                              │
│                                              │
│ You are on Creator Gold (₹799/mo).           │
│                                              │
│ • Your Gold plan ends immediately.           │
│ • You stop paying for it.                    │
│ • You get Elite for 3 months, until 12 Jan.  │
│ • When Elite ends you go back to Free.       │
│   Gold will not come back automatically.     │
│                                              │
│  [ Keep Gold ]     [ Switch to Elite ]       │
└──────────────────────────────────────────────┘
```

Exact durations are read from `EliteGrant.durationDays` / `validUntil`, never hardcoded.
Both buttons are keyboard reachable, focus lands on the dialog, `role="alertdialog"`.

**Copy rule:** the dialog states a consequence, not a persuasion — matching the platform
finding that upgrades must say *what happens to your work*, and that a "full pricing table in
an upgrade modal" is the wrong shape for an in-product moment.

**Gate:** this surface is not in `test:visual` (auth-only), so verify by hand + e2e.

---

## Task 5 — Admin review console

**Files:**
- `apps/admin/src/app/api/applications/route.ts` — extend the merge with `kind: "elite"`
- `apps/admin/src/app/api/applications/[kind]/[id]/route.ts` — `type Kind = "brand" | "creator" | "elite"`
- `apps/admin/src/app/(panel)/applications/page.tsx` — Elite tab + **duration picker**
- `apps/admin/src/app/api/applications/route.test.ts`, `[id]/route.test.ts` — extend

The `kind` switch at `route.ts:79-85` grows a third arm pointing at
`decide_elite_request`. The duration picker offers **1 / 3 / 6 / 9 / 12 months** as presets
plus a numeric custom field (1-3660 days), rendered only for `kind === "elite"` and required
on approve. Rejecting needs no duration.

Audit + email follow the existing two branches verbatim (`route.ts:124`,
`:168-175`) — same `logAdminAction` shape, same `decisionSubject`/`decisionBody` helpers
extended with an `elite` noun. Approval email states the duration and the end date.

**Test:** the existing `[id]/route.test.ts` already covers brand + creator; add elite
approve-with-duration, elite approve-without-duration (400), and elite reject.

---

## Task 6 — Types + docs

1. Regenerate `src/types/database.types.ts` and `apps/admin/src/types/database.types.ts`
   for the new table (`supabase gen types typescript`). Hand-editing these two in step is how
   they drift.
2. `AGENTS.md` — the SP1 capability rule is unchanged (Elite is a **plan**, not a role), but
   add one bullet: Elite = admin-granted time-boxed `EliteGrant`, never sold, expires via
   `reconcile_subscriptions`.
3. `docs/CRON_JOBS.md` — note the Elite sweep rides the existing 04:00 reconcile, no new path.

---

## Tests

| Layer | File | Covers |
|---|---|---|
| SQL regression | new `src/lib/elite-grant.test.ts` or DB-level spec | `p_renews_at` rejected for non-manual events; default path unchanged (30d) |
| Cron | `subscription-reconcile/route.test.ts` | past-due grant revoked → `FREE`/`EXPIRED`; future grant untouched |
| Creator API | `src/app/api/creator/elite/route.test.ts` | request 201; duplicate 409; accept/decline owner-only; non-creator 403 |
| Admin API | `apps/admin/.../[id]/route.test.ts` | approve+duration; approve missing duration 400; reject |
| UI | `EliteStrip` + `EliteSwitchDialog` render tests | all 7 states; dialog requires explicit confirm; backdrop does not dismiss |
| e2e | `tests/e2e/creator-elite.spec.ts` (new) | request → admin approve → banner; paid holder gets dialog; declining keeps Gold |

## Full gate

```powershell
npm run typecheck
npm run lint
npm run verify:css
npm run verify:tokens
npm run verify:illustrations
npm run verify:crons
npm run verify:lib-fork        # admin + main copies must move together
npm run test:visual            # ZERO snapshot updates expected
npm run build
cd apps/admin && npm run typecheck && npm run lint && npx vitest run
npx playwright test tests/e2e
```

`verify:lib-fork` is the one easy to miss: if a module exists in both `src/lib` trees, the
edit lands in **both** in the same commit, or an `INTENTIONAL_FORKS` entry with a reason.

---

## NOT in scope

- Charging for Elite — the user specified **request only, no charge**. `checkout` keeps 404ing
  on ELITE; `resolveRazorpayPlan('ELITE')` must stay unrouted.
- The creator application form, plan gating and premium cards — `2026-10-16-creator-funnel-repair.md`.
- Refund logic on surrender — a cancelled sub is not auto-refunded. If the user wants
  pro-rata credit on switch, that is separate scope and needs Razorpay refund handling.

## Files touched

`supabase/migrations/202610170001_elite_grant.sql` · `supabase/migrations/202610170002_elite_expiry.sql` ·
`src/app/api/creator/elite/route.ts` (+test) · `src/lib/rate-limit.ts` ·
`src/app/(main)/settings/billing/EliteStrip.tsx` · `EliteSwitchDialog.tsx` (+test) ·
`apps/admin/src/app/api/applications/route.ts` · `apps/admin/.../[kind]/[id]/route.ts` (+tests) ·
`apps/admin/src/app/(panel)/applications/page.tsx` ·
`src/types/database.types.ts` · `apps/admin/src/types/database.types.ts` ·
`AGENTS.md` · `docs/CRON_JOBS.md` · `tests/e2e/creator-elite.spec.ts`

**~14 files, 1 new table, 4 new RPCs, 0 new cron entries** — this exceeds the complexity
threshold on purpose and should be challenged in review rather than shrunk silently.

---

## IMPLEMENTATION ADDENDUM (2026-10-17)

Plan executed and pushed. Four things went differently than written, each because the
source said otherwise — recorded here rather than silently patched.

**R1 — expiry event name.** The plan's Elite sweep called `apply_plan_event` with
`MANUAL_REVOKE`. The paid sweep immediately below it in the *same function* uses
`EXPIRED` for the identical concept (a period lapsed). Two names for one event inside
one function is drift, not clarity, so the Elite sweep uses `EXPIRED` too.

**R2 — the capability rule has no RPC.** The plan's `submit_elite_request` cited
`has_creator_capability(uuid)`. That function does not exist in the schema (verified
against `pg_proc`: only `plan_status_next` of the two was present). The rule is
`hasCreatorCapability()` in `src/lib/entitlements.ts`. The SQL inlines the same
predicate — `role in (CREATOR,ADMIN) OR (BRAND AND EXISTS approved CreatorApplication)`
— instead of calling an RPC that was never created.

**R3 — `durationDays` must be nullable.** The plan declared it `not null default 0`
while also specifying a `between 1 and 3660` check; the first insert would have failed
its own constraint. A request has no duration until an admin picks one, so the column
is `integer check (durationDays is null or between 1 and 3660)` and
`submit_elite_request` self-heals stale `REQUESTED` rows (older than 60 days) itself,
since the cron sweep only touches `state='ACTIVE'`.

**R4 — `apply_plan_event` was rewritten verbatim.** First draft corrupted the
`PlanEvent` column order, dropped the `renewsAt` return key and altered `planRef`
handling. The final body is the original from `202609160003` byte-for-byte plus two
marked additions (the `p_renews_at` guard and the `elsif` renewal branch). The
`drop function` of the 8-arg signature runs **after** the 9-arg create and its revoke —
a 9th parameter is a NEW signature, so `create or replace` would only have added an
overload and left every existing caller silently resolving the old body. Verified
post-apply: `pronargs = 9`, exactly 1 overload, `apply_plan_event` granted only to
`postgres`/`service_role`.

**Migration count.** The plan listed two files (`...0001_elite_grant.sql` +
`...0002_elite_expiry.sql`). They shipped as one: the expiry sweep edits
`reconcile_subscriptions`, which lives in the same migration, and splitting it would
have left a window where the table existed with no expiry path.

**`reconcile_subscriptions` return shape.** First draft renamed the return keys. That
would have broken `subscription-consistency.test.ts`'s exact-equality assertion and the
cron route's `result.expired` / `result.checked` reads. `checked`/`expired` kept their
names; `eliteExpired` is purely additive.

**Types were spliced, not regenerated.** `generate_typescript_types` returns a
different (newer) format than the checked-in file — regenerating would have churned all
2051 lines for no semantic gain. The Elite entries were spliced into the existing
format instead. `apps/admin/src/types/database.types.ts` is a byte-identical copy of the
root one, so it was synced by copy rather than by repeating the edits.

**R5 — a self-review slip that reached production and was caught by a test.** First\ndraft of the rewritten `apply_plan_event` declared `v_next_status text;` (scalar)\ninstead of `text[]`. plpgsql I/O-stringifies `plan_status_next()`'s array into a\nstring, so `v_status = any (v_next_status)` raises `42809 op ANY/ALL (array)\nrequires array on right side` on **every** status change — the exact failure\n`src/lib/subscriptions/plan-status-transitions.test.ts` was written to prevent\nafter the same bug cost 14 days in September (its comment at lines 59-64 says so).\nThe migration was applied live before the suite ran, so `apply_plan_event` was\nbroken in production for the duration of one test cycle. Fixed in\n`fix_apply_plan_event_array_regression`, re-applied, and verified by actually\ncalling the function (`NONE -> EXPIRED` on a rolled-back e2e user) rather than by\nasserting on the source text. **The lesson for anyone touching this function:**\nsource-text assertions are a proxy; the probe above is the proof.\n\n**Not shipped:** `docs/penpot-ui-rebuild-plan.md` and the `test:visual` run. The visual
suite is unusable here (see AGENTS.md): its failures are `page.goto` 60s timeouts on a
dying dev server, reproducible on a clean tree, and all 12 billing baselines remain
pristine. The billing surface changed shape (EliteStrip is now stateful), so a baseline
refresh is due on the next redesign pass, not silently now.

**Gate, as run:** `typecheck` (root + admin), `lint` (root + admin, 0 errors),
`verify:css` / `verify:illustrations` / `verify:tokens` / `verify:lib-fork` /
`verify:crons`, vitest both suites, `npm run build` in the temp copy (OneDrive `.next`
corruption), `test:e2e:creator` 9/9, plus the new `creator-elite.spec.ts`.
