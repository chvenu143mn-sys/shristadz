# Two-Admin Promotion Approval Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single-step ADMIN promotion in the admin app with a two-admin approval workflow backed by a new `AdminPromotionRequest` table and an atomic `decide_promotion_request` RPC.

**Architecture:** One admin files a promotion request (`POST /api/promotions`); a *different* admin approves or rejects it (`POST /api/promotions/[id]/decide`), which calls a SECURITY DEFINER RPC that conditionally flips the request status (race-safe) and promotes the user in the same transaction. The old `PATCH /api/users` route is hardened so `role: "ADMIN"` can no longer be set directly. All routes sit behind `requireAdminOrResponse()` + the existing gate cookie. UI: a Promote button + reason dialog on the Users page, and a new `/promotions` page with Pending/History tabs.

**Tech Stack:** Next.js 15 (admin app), Supabase Postgres + RLS, SECURITY DEFINER PL/pgSQL, Tailwind design tokens already in the admin app.

## Global Constraints

- Table is `AdminPromotionRequest`; real `FOREIGN KEY` constraints (not loose text) to `public."User"(id)`, `ON DELETE RESTRICT`.
- Partial unique index `UNIQUE (targetUserId) WHERE status = 'PENDING'` — duplicate-pending prevention is DB-enforced.
- RLS enabled with **zero policies** (default deny); all access via the admin app's service-role client (`createAdminClient()`).
- `decide_promotion_request` RPC: SECURITY DEFINER, `SET search_path TO 'public'`, GRANT EXECUTE **only to `service_role`** — **DEVIATION from spec:** the design doc said `authenticated, service_role`; granting to `authenticated` lets any logged-in user approve a pending request by passing a fabricated `p_decided_by`, bypassing two-admin approval. The admin app calls the RPC with its service-role client, so `authenticated` is not needed. (Follow this corrected grant.)
- Status transitions: PENDING → APPROVED/REJECTED only, enforced by conditional `UPDATE ... WHERE status='PENDING'`. Requests are never deleted (immutable audit history).
- Validation in the RPC (and POST route) mirrors the spec edge-case matrix: self-decision 403, target not found 404, already ADMIN 400, SUSPENDED 409, non-PENDING/nonexistent 409/404.
- No comments in code unless asked. No new npm dependencies.
- Verify with `cd apps/admin && npm run typecheck` and `cd apps/admin && npm run lint`.
- DB changes are applied via the supabase MCP (`apply_migration` / `execute_sql`); test SQL runs as `postgres` (or via `SET ROLE service_role`).

---

### Task 1: Migration — table, indexes, RPC, grants

**Files:**
- DB: `AdminPromotionRequest` table + `decide_promotion_request` function (via supabase MCP `apply_migration`, name `admin_promotion_request`)

**Interfaces:**
- Consumes: existing `public."User"(id)`.
- Produces: table `AdminPromotionRequest` (columns `id`, `targetUserId`, `requestedBy`, `reason`, `status`, `decidedBy`, `decisionNote`, `decidedAt`, `createdAt`); function `public.decide_promotion_request(p_request_id uuid, p_approve boolean, p_decided_by text, p_decision_note text default null)` returning `jsonb` with one of `{conflict}`, `{forbidden}`, `{notFound}`, `{alreadyAdmin}`, `{suspended}`, or `{ok, status, targetUserId}`.

- [ ] **Step 1: Apply the migration**

Use the supabase MCP `apply_migration` tool (name `admin_promotion_request`) with:

```sql
create table if not exists "AdminPromotionRequest" (
  id uuid primary key default gen_random_uuid(),
  "targetUserId" text not null,
  "requestedBy" text not null,
  reason text not null,
  status text not null default 'PENDING',
  "decidedBy" text,
  "decisionNote" text,
  "decidedAt" timestamptz,
  "createdAt" timestamptz not null default now(),
  constraint AdminPromotionRequest_targetUserId_fkey
    foreign key ("targetUserId") references "User"(id) on delete restrict,
  constraint AdminPromotionRequest_requestedBy_fkey
    foreign key ("requestedBy") references "User"(id) on delete restrict,
  constraint AdminPromotionRequest_decidedBy_fkey
    foreign key ("decidedBy") references "User"(id) on delete restrict,
  constraint AdminPromotionRequest_reason_check
    check (char_length(btrim(reason)) between 3 and 500),
  constraint AdminPromotionRequest_status_check
    check (status in ('PENDING','APPROVED','REJECTED'))
);

create unique index AdminPromotionRequest_pending_target_uidx
  on "AdminPromotionRequest" ("targetUserId") where status = 'PENDING';

create index AdminPromotionRequest_status_created_idx
  on "AdminPromotionRequest" (status, "createdAt" desc);

alter table "AdminPromotionRequest" enable row level security;

create or replace function public.decide_promotion_request(
  p_request_id uuid,
  p_approve boolean,
  p_decided_by text,
  p_decision_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_request record;
  v_target record;
  v_new_status text;
begin
  v_new_status := case when p_approve then 'APPROVED' else 'REJECTED' end;

  -- Exists at all? (immutable history, so absence means never existed / already purged)
  select * into v_request
    from "AdminPromotionRequest"
   where id = p_request_id;
  if v_request.id is null then
    return jsonb_build_object('notFound', true);
  end if;

  -- Still pending? (handles already-decided requests)
  if v_request.status <> 'PENDING' then
    return jsonb_build_object('conflict', true);
  end if;

  -- Self-decision forbidden
  if v_request."requestedBy" = p_decided_by then
    return jsonb_build_object('forbidden', true);
  end if;

  -- Target checks (before any write, so validation failures leave zero partial state)
  select * into v_target from "User" where id = v_request."targetUserId";
  if v_target.id is null then
    return jsonb_build_object('notFound', true);
  end if;
  if v_target.role = 'ADMIN' or v_target."isAdmin" then
    return jsonb_build_object('alreadyAdmin', true);
  end if;
  if v_target.role = 'SUSPENDED' then
    return jsonb_build_object('suspended', true);
  end if;

  -- Race guard: only the transaction that flips PENDING->decided wins.
  -- A concurrent decide sees 0 rows here and gets conflict.
  update "AdminPromotionRequest"
     set status = v_new_status,
         "decidedBy" = p_decided_by,
         "decisionNote" = coalesce(p_decision_note, "decisionNote"),
         "decidedAt" = now()
   where id = p_request_id and status = 'PENDING'
   returning * into v_request;

  if v_request.id is null then
    return jsonb_build_object('conflict', true);
  end if;

  -- Apply approval inside the same transaction as the status flip
  if p_approve then
    update "User" set role = 'ADMIN', "isAdmin" = true where id = v_target.id;
  end if;

  return jsonb_build_object('ok', true, 'status', v_new_status, 'targetUserId', v_target.id);
end;
$$;

revoke all on function public.decide_promotion_request(uuid, boolean, text, text) from public;
grant execute on function public.decide_promotion_request(uuid, boolean, text, text) to service_role;
```

- [ ] **Step 2: Verify the schema**

Run via supabase MCP `execute_sql`:

```sql
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'AdminPromotionRequest'
order by ordinal_position;
```

Expected: the 9 columns above; `status` default `'PENDING'`, `createdAt` default `now()`, `decidedBy`/`decisionNote`/`decidedAt` nullable, the rest NOT NULL.

- [ ] **Step 3: Verify grants**

Run via supabase MCP `execute_sql`:

```sql
select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'decide_promotion_request';
```

Expected: `anon=false`, `authenticated=false`, `service_role=true`. (If `authenticated=true`, the corrected grant was not applied — re-apply the migration.)

---

### Task 2: DB smoke test of the RPC (service_role paths + edge cases)

**Files:**
- Test: SQL via supabase MCP `execute_sql` (runs as `postgres`)

**Interfaces:**
- Consumes: table + RPC from Task 1.
- Produces: confidence that the RPC's happy path, race guard, and each edge case return the documented `jsonb` result — before any route code depends on them.

- [ ] **Step 1: Seed disposable users and run the RPC scenarios**

Run via supabase MCP `execute_sql` (single script; cleanup at the end):

```sql
-- disposable actors
insert into "User" (id, name, username, email, role, "isVerified", "isAdmin")
values
  ('11111111-1111-1111-1111-111111111111', 'Requesting Admin', 'reqadmin', 'reqadmin@test.local', 'ADMIN', true, true),
  ('22222222-2222-2222-2222-222222222222', 'Deciding Admin',   'decadmin', 'decadmin@test.local', 'ADMIN', true, true),
  ('33333333-3333-3333-3333-333333333333', 'Target User',      'target',   'target@test.local',   'USER',  false, false),
  ('44444444-4444-4444-4444-444444444444', 'Suspended User',   'suspend',  'suspended@test.local','SUSPENDED', false, false),
  ('55555555-5555-5555-5555-555555555555', 'Already Admin',    'admin2',   'admin2@test.local',   'ADMIN', true, true)
on conflict (id) do nothing;
```

Expected: inserts succeed (5 rows).

- [ ] **Step 2: Happy path — approve**

```sql
insert into "AdminPromotionRequest" ("targetUserId", "requestedBy", reason)
  values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Promote target user');
select public.decide_promotion_request(
  (select id from "AdminPromotionRequest" where "targetUserId" = '33333333-3333-3333-3333-333333333333' and status = 'PENDING' limit 1),
  true,
  '22222222-2222-2222-2222-222222222222',
  'Looks good'
);
```

Expected: returns `{"ok": true, "status": "APPROVED", "targetUserId": "33333333-...333"}`; and

```sql
select role, "isAdmin" from "User" where id = '33333333-3333-3333-3333-333333333333';
```

Expected: `ADMIN`, `true`.

- [ ] **Step 3: Self-decision → forbidden**

```sql
insert into "AdminPromotionRequest" ("targetUserId", "requestedBy", reason)
  values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Self decide attempt');
select public.decide_promotion_request(
  (select id from "AdminPromotionRequest" where reason = 'Self decide attempt'),
  true,
  '11111111-1111-1111-1111-111111111111'
);
```

Expected: `{"forbidden": true}`.

- [ ] **Step 4: Already-decided → conflict (race guard)**

```sql
-- the happy-path request above is now APPROVED; deciding again:
select public.decide_promotion_request(
  (select id from "AdminPromotionRequest" where "targetUserId" = '33333333-3333-3333-3333-333333333333' and status = 'APPROVED' limit 1),
  true,
  '22222222-2222-2222-2222-222222222222'
);
```

Expected: `{"conflict": true}`.

- [ ] **Step 5: Nonexistent id → notFound**

```sql
select public.decide_promotion_request('00000000-0000-0000-0000-000000000000', true, '22222222-2222-2222-2222-222222222222');
```

Expected: `{"notFound": true}`.

- [ ] **Step 6: Suspended target → suspended**

```sql
insert into "AdminPromotionRequest" ("targetUserId", "requestedBy", reason)
  values ('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'Promote suspended');
select public.decide_promotion_request(
  (select id from "AdminPromotionRequest" where reason = 'Promote suspended'),
  true,
  '22222222-2222-2222-2222-222222222222'
);
```

Expected: `{"suspended": true}`.

- [ ] **Step 7: Already-admin target → alreadyAdmin**

```sql
insert into "AdminPromotionRequest" ("targetUserId", "requestedBy", reason)
  values ('55555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'Promote admin');
select public.decide_promotion_request(
  (select id from "AdminPromotionRequest" where reason = 'Promote admin'),
  true,
  '22222222-2222-2222-2222-222222222222'
);
```

Expected: `{"alreadyAdmin": true}`.

- [ ] **Step 8: Concurrent decide race — exactly one wins**

```sql
-- fresh USER target (33333333-... is already ADMIN after Step 2, which would trip alreadyAdmin)
insert into "User" (id, name, username, email, role, "isVerified", "isAdmin")
  values ('66666666-6666-6666-6666-666666666666', 'Race Target', 'racetarget', 'race@test.local', 'USER', false, false)
on conflict (id) do nothing;
insert into "AdminPromotionRequest" ("targetUserId", "requestedBy", reason)
  values ('66666666-6666-6666-6666-666666666666', '11111111-1111-1111-1111-111111111111', 'Race guard test');
-- sequential calls on the same PENDING request; second must see conflict
select public.decide_promotion_request(
  (select id from "AdminPromotionRequest" where reason = 'Race guard test'),
  false,
  '22222222-2222-2222-2222-222222222222'
) as first_result;
select public.decide_promotion_request(
  (select id from "AdminPromotionRequest" where reason = 'Race guard test'),
  true,
  '22222222-2222-2222-2222-222222222222'
) as second_result;
```

Expected: first `{"ok": true, "status": "REJECTED", ...}`, second `{"conflict": true}`. (The two-admin race behaves identically — the second transaction's conditional UPDATE hits 0 rows.)

- [ ] **Step 9: Authenticated users cannot call the RPC**

```sql
set role authenticated;
select public.decide_promotion_request('11111111-1111-1111-1111-111111111111', true, '22222222-2222-2222-2222-222222222222');
reset role;
```

Expected: permission denied for function `decide_promotion_request`.

- [ ] **Step 10: Clean up disposable data**

```sql
delete from "AdminPromotionRequest" where "requestedBy" in
  ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222');
delete from "User" where id in
  ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',
   '33333333-3333-3333-3333-333333333333','44444444-4444-4444-4444-444444444444',
   '55555555-5555-5555-5555-555555555555','66666666-6666-6666-6666-666666666666');
```

Expected: deletes succeed. **Do not skip cleanup** — the disposable users would show up in the admin Users list.

---

### Task 3: Harden `PATCH /api/users` — block direct ADMIN promotion

**Files:**
- Modify: `apps/admin/src/app/api/users/route.ts` (the `PATCH` handler, around line 60-65)

**Interfaces:**
- Consumes: existing `requireAdminOrResponse`, `createAdminClient`, `logAdminAction`, `isInSet`, `USER_ROLES`.
- Produces: PATCH returns 400 for `role: "ADMIN"` so promotion can only flow through the approval workflow.

- [ ] **Step 1: Reject role = ADMIN in the PATCH route**

Edit `apps/admin/src/app/api/users/route.ts`. Inside the `PATCH` handler, right after the existing `if (!isInSet(role, USER_ROLES))` check, add:

```ts
      const normalized = role.toUpperCase();
      if (normalized === "ADMIN") {
        return NextResponse.json(
          { error: "Promotions require two-admin approval — use the /promotions workflow" },
          { status: 400 }
        );
      }
      patch.role = normalized;
```

and delete the existing `patch.role = role.toUpperCase();` line so the role is only set via `patch.role = normalized;`.

- [ ] **Step 2: Typecheck and lint**

Run: `cd apps/admin && npm run typecheck`
Expected: no errors.

Run: `cd apps/admin && npm run lint`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/admin/src/app/api/users/route.ts
git commit -m "fix(admin): block direct ADMIN role promotion via PATCH /api/users"
```

---

### Task 4: `GET` + `POST /api/promotions`

**Files:**
- Create: `apps/admin/src/app/api/promotions/route.ts`

**Interfaces:**
- Consumes: `requireAdminOrResponse`, `createAdminClient`, `logAdminAction`.
- Produces:
  - `GET /api/promotions?status=PENDING|ALL` → `{ requests: PromotionRow[], currentAdminId: string }` where `PromotionRow` includes embedded `target: {name, username}` and `requester: {name, username}`.
  - `POST /api/promotions` body `{ targetUserId, reason }` → `{ ok: true, id }`; 400 (bad reason / self / duplicate / already-admin), 404 (target missing).

- [ ] **Step 1: Create the route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

const REASON_RE = /^.{3,500}$/s;

const SELECT =
  "id, targetUserId, requestedBy, reason, status, decidedBy, decisionNote, decidedAt, createdAt, " +
  "target:User!AdminPromotionRequest_targetUserId_fkey(name, username), " +
  "requester:User!AdminPromotionRequest_requestedBy_fkey(name, username)";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse();
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    let query = admin.from("AdminPromotionRequest").select(SELECT);
    if (status && status.toUpperCase() !== "ALL") {
      query = query.eq("status", status.toUpperCase());
    }
    const { data, error } = await query.order("createdAt", { ascending: false }).limit(200);
    if (error) throw error;

    const requests = (data ?? []).map((r) => ({
      id: r.id,
      targetUserId: r.targetUserId,
      requestedBy: r.requestedBy,
      reason: r.reason,
      status: r.status,
      decidedBy: r.decidedBy,
      decisionNote: r.decisionNote,
      decidedAt: r.decidedAt,
      createdAt: r.createdAt,
      target: r.target ?? null,
      requester: r.requester ?? null,
    }));

    return NextResponse.json({ requests, currentAdminId: auth.user.id });
  } catch (error) {
    console.error("Admin promotions API error:", error);
    return NextResponse.json({ error: "Failed to fetch promotions" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse();
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const body = await request.json();
    const targetUserId = body?.targetUserId;
    const reason = body?.reason;
    if (typeof targetUserId !== "string" || !targetUserId) {
      return NextResponse.json({ error: "targetUserId is required" }, { status: 400 });
    }
    if (typeof reason !== "string" || !REASON_RE.test(reason.trim())) {
      return NextResponse.json({ error: "Reason must be 3-500 characters" }, { status: 400 });
    }
    if (targetUserId === auth.user.id) {
      return NextResponse.json({ error: "Cannot request promotion for yourself" }, { status: 400 });
    }

    const { data: target, error: targetErr } = await admin
      .from("User")
      .select("id, role, isAdmin")
      .eq("id", targetUserId)
      .maybeSingle();
    if (targetErr) throw targetErr;
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (target.role === "ADMIN" || target.isAdmin) {
      return NextResponse.json({ error: "User is already an admin" }, { status: 400 });
    }
    if (target.role === "SUSPENDED") {
      return NextResponse.json({ error: "User is suspended" }, { status: 400 });
    }

    const { data: inserted, error: insertErr } = await admin
      .from("AdminPromotionRequest")
      .insert({ targetUserId, requestedBy: auth.user.id, reason: reason.trim() })
      .select("id")
      .maybeSingle();
    if (insertErr) {
      // 23505 = partial unique index (duplicate PENDING for this target)
      if (insertErr.code === "23505") {
        return NextResponse.json(
          { error: "A pending promotion request already exists for this user" },
          { status: 400 }
        );
      }
      throw insertErr;
    }

    await logAdminAction({
      action: "promotion.request",
      resourceType: "AdminPromotionRequest",
      resourceId: inserted?.id,
      after: { targetUserId, reason: reason.trim() },
      request,
    });

    return NextResponse.json({ ok: true, id: inserted?.id });
  } catch (error) {
    console.error("Admin promotion create error:", error);
    return NextResponse.json({ error: "Failed to create promotion request" }, { status: 500 });
  }
}
```

- [ ] **Step 2: Typecheck and lint**

Run: `cd apps/admin && npm run typecheck`
Expected: no errors.

Run: `cd apps/admin && npm run lint`
Expected: no errors. The response shape is mapped explicitly (`requests`, `currentAdminId`), so no unused type declarations.

- [ ] **Step 3: Commit**

```bash
git add apps/admin/src/app/api/promotions/route.ts
git commit -m "feat(admin): add promotion request list + create API routes"
```

---

### Task 5: `POST /api/promotions/[id]/decide`

**Files:**
- Create: `apps/admin/src/app/api/promotions/[id]/decide/route.ts`

**Interfaces:**
- Consumes: `requireAdminOrResponse`, `createAdminClient`, `logAdminAction`, the `decide_promotion_request` RPC from Task 1.
- Produces: `POST /api/promotions/{id}/decide` body `{ approve: boolean, decisionNote?: string }` → `{ ok: true }`; maps RPC results to HTTP: `conflict`→409, `forbidden`→403, `notFound`→404, `alreadyAdmin`→400, `suspended`→409. Next.js 15 route params are a Promise.

- [ ] **Step 1: Create the route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

type DecideResult = {
  ok?: boolean;
  status?: string;
  targetUserId?: string;
  conflict?: boolean;
  forbidden?: boolean;
  notFound?: boolean;
  alreadyAdmin?: boolean;
  suspended?: boolean;
};

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminOrResponse();
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { id } = await params;
    const body = await request.json();
    if (typeof body?.approve !== "boolean") {
      return NextResponse.json({ error: "approve is required" }, { status: 400 });
    }
    const note = typeof body?.decisionNote === "string" && body.decisionNote.trim()
      ? body.decisionNote.trim().slice(0, 500)
      : null;

    const { data, error } = await admin.rpc("decide_promotion_request", {
      p_request_id: id,
      p_approve: body.approve,
      p_decided_by: auth.user.id,
      p_decision_note: note,
    });
    if (error) throw error;

    const result = data as DecideResult;
    if (result.conflict) {
      return NextResponse.json({ error: "Request is not pending or was already decided" }, { status: 409 });
    }
    if (result.forbidden) {
      return NextResponse.json({ error: "You cannot decide a request you filed" }, { status: 403 });
    }
    if (result.notFound) {
      return NextResponse.json({ error: "Request or target user not found" }, { status: 404 });
    }
    if (result.alreadyAdmin) {
      return NextResponse.json({ error: "Target is already an admin" }, { status: 400 });
    }
    if (result.suspended) {
      return NextResponse.json({ error: "Target is suspended" }, { status: 409 });
    }
    if (!result.ok) {
      throw new Error("Unexpected RPC result");
    }

    await logAdminAction({
      action: body.approve ? "promotion.approve" : "promotion.reject",
      resourceType: "AdminPromotionRequest",
      resourceId: id,
      after: { status: result.status, targetUserId: result.targetUserId, decisionNote: note },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin promotion decide error:", error);
    return NextResponse.json({ error: "Failed to decide promotion request" }, { status: 500 });
  }
}
```

- [ ] **Step 2: Typecheck and lint**

Run: `cd apps/admin && npm run typecheck`
Expected: no errors.

Run: `cd apps/admin && npm run lint`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/admin/src/app/api/promotions/[id]/decide/route.ts
git commit -m "feat(admin): add promotion decide API route"
```

---

### Task 6: Users page — Promote button + reason dialog

**Files:**
- Modify: `apps/admin/src/app/(panel)/users/page.tsx`

**Interfaces:**
- Consumes: `POST /api/promotions` from Task 4.
- Produces: a "Promote" button on non-admin, active rows that opens a dialog asking for a 3-500 char reason; on success shows the pending-review message and reloads the list.

- [ ] **Step 1: Add promote state and handler**

Edit `apps/admin/src/app/(panel)/users/page.tsx`:

1. Add state next to `selected`:
```tsx
  const [promoting, setPromoting] = useState<UserRow | null>(null);
  const [reason, setReason] = useState("");
  const [promoteError, setPromoteError] = useState("");
  const [promoteBusy, setPromoteBusy] = useState(false);
```

2. Add a handler after `update`:
```tsx
  const requestPromotion = useCallback(async () => {
    if (!promoting || reason.trim().length < 3) {
      setPromoteError("Reason must be at least 3 characters");
      return;
    }
    setPromoteBusy(true);
    setPromoteError("");
    try {
      const res = await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: promoting.id, reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoteError(data?.error ?? "Request failed");
        return;
      }
      setPromoting(null);
      setReason("");
      load();
    } catch (err) {
      console.error(err);
      setPromoteError("Request failed");
    } finally {
      setPromoteBusy(false);
    }
  }, [promoting, reason, load]);
```

- [ ] **Step 2: Add the Promote button to the actions column**

Edit the actions column render — add a Promote button before the Suspend/Reinstate button, shown only for non-admin active users:

```tsx
      render: (u) => (
        <div className="flex items-center justify-end gap-2">
          {!u.isAdmin && u.status === "active" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setReason("");
                setPromoteError("");
                setPromoting(u);
              }}
            >
              Promote
            </Button>
          )}
          <Button
            variant={u.status === "active" ? "ghost" : "secondary"}
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              update(u.id, u.status === "active" ? "SUSPENDED" : "USER");
            }}
          >
            {u.status === "active" ? "Suspend" : "Reinstate"}
          </Button>
        </div>
      ),
```

- [ ] **Step 3: Add the promote dialog (a second `Sheet`)**

Add after the existing details `Sheet` (before the closing `</>`):

```tsx
      <Sheet open={!!promoting} onOpenChange={() => { setPromoting(null); setReason(""); setPromoteError(""); }}>
        {promoting && (
          <div className="flex flex-col gap-4 px-5 pb-8">
            <div className="flex items-center gap-3">
              <Avatar alt={promoting.name} size={48} />
              <div>
                <p className="text-body font-semibold text-ink">{promoting.name}</p>
                <p className="text-label text-ink-2">{promoting.handle}</p>
              </div>
            </div>
            <p className="text-label text-ink-2">
              Request admin promotion. A second admin must approve before the role changes.
            </p>
            <label className="flex flex-col gap-1.5 text-label">
              <span className="text-micro text-ink-3">Reason for promotion</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                maxLength={500}
                placeholder="Why should this user be an admin?"
                className="rounded-rsm border border-line bg-surface-2 p-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <span className="text-micro text-ink-3">{reason.trim().length}/500</span>
            </label>
            {promoteError && <p className="text-label text-like">{promoteError}</p>}
            <Button variant="primary" fullWidth disabled={promoteBusy} onClick={requestPromotion}>
              {promoteBusy ? "Sending…" : "Send promotion request"}
            </Button>
          </div>
        )}
      </Sheet>
```

(Keep the existing details `Sheet` untouched.)

- [ ] **Step 4: Typecheck and lint**

Run: `cd apps/admin && npm run typecheck`
Expected: no errors.

Run: `cd apps/admin && npm run lint`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add apps/admin/src/app/(panel)/users/page.tsx
git commit -m "feat(admin): promote button + reason dialog on users page"
```

---

### Task 7: Promotions page (Pending / History)

**Files:**
- Create: `apps/admin/src/app/(panel)/promotions/page.tsx`

**Interfaces:**
- Consumes: `GET /api/promotions?status=PENDING|ALL` and `POST /api/promotions/[id]/decide` from Tasks 4-5.
- Produces: a page with Pending / History tabs; Approve/Reject buttons disabled when the current admin filed the request.

- [ ] **Step 1: Create the page**

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";

const tabs = ["PENDING", "ALL"] as const;

type RequestRow = {
  id: string;
  targetUserId: string;
  requestedBy: string;
  reason: string;
  status: string;
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
  target: { name: string | null; username: string } | null;
  requester: { name: string | null; username: string } | null;
};

export default function PromotionsPage() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<(typeof tabs)[number]>("PENDING");
  const [currentAdminId, setCurrentAdminId] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/promotions?status=${tab}`);
      if (res.ok) {
        const data = await res.json();
        setRows(data.requests ?? []);
        setCurrentAdminId(data.currentAdminId ?? "");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = useCallback(
    async (row: RequestRow, approve: boolean) => {
      setBusyId(row.id);
      try {
        const res = await fetch(`/api/promotions/${row.id}/decide`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approve }),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data?.error ?? "Failed to decide request");
        }
        load();
      } catch (err) {
        console.error(err);
        alert("Failed to decide request");
      } finally {
        setBusyId("");
      }
    },
    [load]
  );

  const displayName = (user: RequestRow["target"]) =>
    user ? user.name || `@${user.username}` : "Deleted user";

  const columns: Column<RequestRow>[] = [
    {
      key: "target",
      header: "User",
      render: (r) => (
        <div className="flex items-center gap-3">
          <Avatar alt={r.target?.username ?? "u"} size={32} />
          <div>
            <p className="font-medium text-ink">{displayName(r.target)}</p>
            <p className="text-micro text-ink-3">{r.reason}</p>
          </div>
        </div>
      ),
    },
    {
      key: "requestedBy",
      header: "Requested by",
      render: (r) => <span className="text-ink-2">{displayName(r.requester)}</span>,
    },
    {
      key: "createdAt",
      header: "When",
      render: (r) => (
        <span className="text-ink-3">
          {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.status.toLowerCase()} />,
    },
    {
      key: "decision",
      header: "",
      render: (r) =>
        r.status !== "PENDING" ? (
          <span className="text-micro text-ink-3">{r.decisionNote ?? (r.status === "APPROVED" ? "Approved" : "Rejected")}</span>
        ) : (
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busyId === r.id || currentAdminId === r.requestedBy}
              onClick={() => decide(r, false)}
            >
              Reject
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busyId === r.id || currentAdminId === r.requestedBy}
              onClick={() => decide(r, true)}
            >
              Approve
            </Button>
          </div>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="Promotions" description="Two-admin approval for new admins" />

      <div className="flex gap-1.5 pb-4">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
              tab === t ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {t === "PENDING" ? "Pending" : "History"}
          </button>
        ))}
      </div>

      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading promotions…</p>
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">
          {tab === "PENDING" ? "No pending promotions" : "No promotion history"}
        </p>
      ) : (
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      )}
    </>
  );
}
```

Note: `RequestRow` uses `status` values `PENDING`/`APPROVED`/`REJECTED`; `StatusBadge` already renders lowercase variants for existing statuses, so map via `r.status.toLowerCase()` as shown. If `StatusBadge` throws on an unknown status, pass a plain lowercase string to `StatusBadge` (it is display-only in this file).

- [ ] **Step 2: Typecheck and lint**

Run: `cd apps/admin && npm run typecheck`
Expected: no errors.

Run: `cd apps/admin && npm run lint`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/admin/src/app/(panel)/promotions/page.tsx
git commit -m "feat(admin): promotions page with pending/history tabs"
```

---

### Task 8: Sidebar nav link

**Files:**
- Modify: `apps/admin/src/components/admin/AdminSidebar.tsx`

**Interfaces:**
- Consumes: the `/promotions` route created in Task 7.
- Produces: a nav entry under the "People" group.

- [ ] **Step 1: Add the nav item**

Edit `AdminSidebar.tsx`:

1. Add `ShieldCheck` to the lucide-react import list (it is already used later in the file — verify it exists in the import block; if present, skip this).
2. In the `People` group's `items` array, after `{ href: "/creators", ... }`:

```tsx
      { href: "/promotions", label: "Promotions", icon: ShieldCheck },
```

- [ ] **Step 2: Typecheck and lint**

Run: `cd apps/admin && npm run typecheck`
Expected: no errors.

Run: `cd apps/admin && npm run lint`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/admin/src/components/admin/AdminSidebar.tsx
git commit -m "feat(admin): add promotions nav link"
```

---

### Task 9: End-to-end verification + security report update

**Files:**
- Modify: `.gstack/security-reports/security-2026-08-07.md` (gitignored local report)

**Interfaces:**
- Consumes: all of Tasks 1-8.
- Produces: verified workflow and an updated F-16 entry documenting the mitigation for re-testing.

- [ ] **Step 1: Full typecheck + lint on both apps**

Run: `npm run typecheck` and `npm run lint` (repo root)
Run: `cd apps/admin && npm run typecheck` and `cd apps/admin && npm run lint`
Expected: all clean.

- [ ] **Step 2: DB re-check — RPC grants and index still correct**

Run via supabase MCP `execute_sql`:

```sql
select indexname, indexdef from pg_indexes
where tablename = 'AdminPromotionRequest';
```

Expected: `AdminPromotionRequest_pending_target_uidx` (partial unique), `AdminPromotionRequest_status_created_idx`, plus the PK index.

- [ ] **Step 3: Update the F-16 entry in the security report**

Edit `.gstack/security-reports/security-2026-08-07.md`, replace the F-16 remediation line with the full mitigation list:

```
- F-16: Two-admin promotion approval. Promotion no longer flows through PATCH /api/users (role ADMIN is rejected with 400).
  Admins file requests via POST /api/promotions (reason 3-500 chars; duplicate-PENDING, self-request, already-admin,
  suspended-target, missing-target all rejected). A different admin approves/rejects via POST /api/promotions/{id}/decide,
  backed by SECURITY DEFINER RPC decide_promotion_request: single transaction, race-safe conditional
  UPDATE ... WHERE status='PENDING' (exactly one concurrent decide wins), self-decision forbidden, target validated,
  User role/isAdmin flipped atomically with the status change. Table: AdminPromotionRequest (RLS default-deny,
  partial unique index on (targetUserId) WHERE status='PENDING', FK -> User(id) ON DELETE RESTRICT, immutable history).
  RPC granted to service_role ONLY (corrected from spec's authenticated+service_role to close self-approval bypass).
  Admin UI: Users page Promote button + reason dialog; /promotions page with Pending/History tabs, self-filed requests
  have Approve/Reject disabled.
```

- [ ] **Step 4: Final commit (if any code files remain uncommitted)**

```bash
git status
git add -A
git commit -m "docs(security): update F-16 with two-admin promotion mitigation"
```
