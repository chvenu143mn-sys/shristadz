# Privacy API Error Handling and Counts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `GET /api/ops/privacy` fail loudly instead of masquerading as an empty queue, and make its two totals report the real row counts.

**Architecture:** The route issues both Supabase reads as before, but now requests `count: "exact"` and checks `error` on each result before shaping a response. Any query error returns the existing generic 500 through `adminError` and logs the underlying error server-side; the admin page already renders any non-OK response as an error banner with Retry, so no UI change is needed.

**Tech Stack:** Next.js 16 App Router (admin app), TypeScript, `@supabase/supabase-js` query builders, Vitest with `vi.hoisted` mocks.

**Spec:** `docs/superpowers/specs/2026-11-27-ops-and-user-flow-fixes-design.md` (Stage 2 → "Privacy API error handling").

## Global Constraints

- The fix is API-only. Do not change `apps/admin/src/app/(panel)/ops/privacy/page.tsx`: it already renders non-OK responses as `role="alert"` with a Retry button (`page.tsx:31-35`, `page.tsx:57-62`).
- Never return success-with-empty-data for a failed query. A database error and a genuinely empty queue must be distinguishable by the caller.
- Never echo Supabase error text or SQL detail to the client. The response body is always the fixed string `Failed to fetch privacy requests`.
- The query filters, ordering, and limits are unchanged (`accountStatus = DELETION_PENDING`, `order purgeAt asc`, `limit 100`; consents `order updated_at desc`, `limit 20`).
- Preserve every pre-existing working-tree change; never stage or revert unrelated files.
- No comments in code unless requested.
- Completion gate: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual`. This plan touches no rendering file, so `test:visual` is only required if that changes.
- Do not run `npm run test:visual:update`.
- Do not commit until the user authorizes implementation.

## Review Focus

- A permissions or connectivity failure on either query: expected the page's error banner and a 500, never "No deletion requests pending."
- A genuinely empty queue: expected 200 with `pending: []`, `total: 0` — the fix must not turn empty into error.
- A queue with rows: expected the total to equal the number of matching rows, not `0`. The current code never passes `count: "exact"`, so `total` is permanently `0` even when the list below it is populated — that is the second half of the reported "privacy page looks empty" symptom.
- A partially failed pair (one query succeeds, the other fails): expected a 500 and no partial payload, because a half-truth is what produced the original confusion.
- Row mapping drift: expected `user_id → userId`, `granted_at → grantedAt`, etc., exactly as the page's `PrivacyData` type expects.
- A non-admin reaching the route: expected `requireAdminWithRateLimit`'s own response, with no database queries executed.

---

### Task 1: Pin failure and count behavior with a failing route test

**Files:**
- Create: `apps/admin/src/app/api/ops/privacy/route.test.ts`
- Read-only: `apps/admin/src/app/api/ops/privacy/route.ts`

**Interfaces:**
- Consumes: `GET` from `./route` (`(request: NextRequest) => Promise<Response>`), mocked `requireAdminWithRateLimit`, mocked `createAdminClient`, mocked `adminError`.
- Produces: the contract later tasks satisfy — `select(columns, { count: "exact" })` on both reads, 500 on either error, and unchanged mapping.

- [ ] **Step 1: Create the test file with this exact content**

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  type Result = { data: unknown; error: unknown; count?: number | null };
  const state = {
    selects: [] as Array<{ table: string; columns: string; options: unknown }>,
    deletionResult: { data: [], error: null, count: 0 } as Result,
    consentResult: { data: [], error: null, count: 0 } as Result,
    authResult: null as unknown,
    queries: 0,
  };

  function builder(table: string, result: Result) {
    const q: Record<string, unknown> = {};
    const chain = () => q;
    let wantsCount = false;
    q.select = (columns: string, options?: unknown) => {
      state.selects.push({ table, columns, options });
      wantsCount = (options as { count?: string } | undefined)?.count === "exact";
      return q;
    };
    for (const method of ["eq", "order", "limit"]) q[method] = chain;
    q.then = (onFulfilled: unknown, onRejected: unknown) =>
      Promise.resolve({ ...result, count: wantsCount ? result.count ?? null : null }).then(
        onFulfilled as never,
        onRejected as never
      );
    return q;
  }

  return { state, builder };
});

vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => h.state.authResult ?? { user: { id: "admin-1" } }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      h.state.queries += 1;
      return h.builder(table, table === "User" ? h.state.deletionResult : h.state.consentResult);
    },
  }),
}));
vi.mock("@/lib/api-error", () => ({
  adminError: (_req: unknown, message: string, status: number) =>
    new Response(JSON.stringify({ error: message }), { status }),
}));

import { GET } from "./route";

function request() {
  return new Request("http://localhost/api/ops/privacy") as never;
}

describe("GET /api/ops/privacy", () => {
  beforeEach(() => {
    h.state.selects.length = 0;
    h.state.queries = 0;
    h.state.authResult = null;
    h.state.deletionResult = { data: [], error: null, count: 0 };
    h.state.consentResult = { data: [], error: null, count: 0 };
  });

  it("requests exact counts for both reads", async () => {
    await GET(request());

    expect(h.state.selects).toHaveLength(2);
    for (const select of h.state.selects) {
      expect(select.options).toEqual({ count: "exact" });
    }
  });

  it("returns real totals when rows exist", async () => {
    h.state.deletionResult = {
      data: [
        {
          id: "u1",
          name: "Ada",
          username: "ada",
          email: "ada@example.test",
          purgeAt: "2026-12-01T00:00:00.000Z",
          deletedAt: null,
        },
      ],
      error: null,
      count: 7,
    };
    h.state.consentResult = {
      data: [
        {
          id: "c1",
          user_id: "u1",
          purpose: "ANALYTICS",
          status: "active",
          granted_at: "2026-11-01T00:00:00.000Z",
          withdrawn_at: null,
          denied_at: null,
          updated_at: "2026-11-02T00:00:00.000Z",
        },
      ],
      error: null,
      count: 49,
    };

    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.deletions.total).toBe(7);
    expect(body.consents.total).toBe(49);
    expect(body.deletions.pending[0]).toMatchObject({ id: "u1", email: "ada@example.test" });
    expect(body.consents.recent[0]).toMatchObject({
      id: "c1",
      userId: "u1",
      purpose: "ANALYTICS",
      grantedAt: "2026-11-01T00:00:00.000Z",
      withdrawnAt: null,
      deniedAt: null,
    });
  });

  it("returns an empty success for a genuinely empty queue", async () => {
    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      deletions: { total: 0, pending: [] },
      consents: { total: 0, recent: [] },
    });
  });

  it("fails loudly when the deletions query errors", async () => {
    h.state.deletionResult = {
      data: null,
      error: { message: 'permission denied for table "User"' },
      count: null,
    };

    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: "Failed to fetch privacy requests" });
    expect(JSON.stringify(body)).not.toContain("permission denied");
  });

  it("fails loudly when the consents query errors", async () => {
    h.state.consentResult = {
      data: null,
      error: { message: "connection terminated unexpectedly" },
      count: null,
    };

    const res = await GET(request());
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: "Failed to fetch privacy requests" });
    expect(JSON.stringify(body)).not.toContain("connection terminated");
  });

  it("passes the admin gate failure through without querying", async () => {
    h.state.authResult = {
      error: new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    };

    const res = await GET(request());

    expect(res.status).toBe(403);
    expect(h.state.queries).toBe(0);
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails for the right reasons**

```powershell
cd apps/admin; npx vitest run src/app/api/ops/privacy/route.test.ts
```

Expected: FAIL.
- `requests exact counts` fails because `options` is `undefined` (the route calls `.select("columns")` with no second argument).
- `returns real totals` fails because `total` is `0` (the route destructures `count` but never requests it).
- Both error tests fail with `200` instead of `500`, which is the actual defect: a failed query currently returns an empty-looking payload.

`returns an empty success` and `passes the admin gate failure through` may already pass; that is expected and correct — they pin behavior that must not regress.

---

### Task 2: Check both query errors and request exact counts

**Files:**
- Modify: `apps/admin/src/app/api/ops/privacy/route.ts:12-52`
- Test: `apps/admin/src/app/api/ops/privacy/route.test.ts`

**Interfaces:**
- Consumes: `createAdminClient()` returning a client whose `.from(table).select(columns, { count: "exact" })` yields `{ data, error, count }`.
- Produces: `GET` response shape `{ deletions: { total, pending }, consents: { total, recent } }` unchanged for the page's `PrivacyData` type.

- [ ] **Step 1: Replace the query block and response shaping**

Replace lines 12–52 (the `Promise.all` destructuring through the closing `});` of `NextResponse.json`) with:

```ts
    const [deletionsResult, consentsResult] = await Promise.all([
      admin
        .from("User")
        .select("id, name, username, email, accountStatus, purgeAt, deletedAt", { count: "exact" })
        .eq("accountStatus", "DELETION_PENDING")
        .order("purgeAt", { ascending: true })
        .limit(100),
      admin
        .from("user_consents")
        .select("id, user_id, purpose, status, granted_at, withdrawn_at, denied_at, updated_at", { count: "exact" })
        .order("updated_at", { ascending: false })
        .limit(20),
    ]);

    // A failed read must never be indistinguishable from an empty queue. The
    // page renders any non-OK response as an error banner with a retry.
    if (deletionsResult.error || consentsResult.error) {
      console.error(
        "Admin privacy API query error:",
        deletionsResult.error ?? consentsResult.error
      );
      return adminError(request, "Failed to fetch privacy requests", 500);
    }

    return NextResponse.json({
      deletions: {
        total: deletionsResult.count ?? 0,
        pending: (deletionsResult.data ?? []).map((u: any) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email,
          purgeAt: u.purgeAt,
          deletedAt: u.deletedAt,
        })),
      },
      consents: {
        total: consentsResult.count ?? 0,
        recent: (consentsResult.data ?? []).map((c: any) => ({
          id: c.id,
          userId: c.user_id,
          purpose: c.purpose,
          status: c.status,
          grantedAt: c.granted_at,
          withdrawnAt: c.withdrawn_at,
          deniedAt: c.denied_at,
          updatedAt: c.updated_at,
        })),
      },
    });
```

Leave the `requireAdminWithRateLimit` gate and the outer `try/catch` untouched.

- [ ] **Step 2: Run the route test**

```powershell
cd apps/admin; npx vitest run src/app/api/ops/privacy/route.test.ts
```

Expected: `6 passed`.

- [ ] **Step 3: Run admin typecheck and lint**

```powershell
cd apps/admin; npm run typecheck; npm run lint
```

Expected: both exit 0.

- [ ] **Step 4: Run the whole admin suite**

```powershell
cd apps/admin; npx vitest run
```

Expected: no new failures.

- [ ] **Step 5: Run the repository completion gate**

```powershell
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
```

Expected: all exit 0.

- [ ] **Step 6: Verify against the live project read-only**

Only after the code is deployed to the admin app, and only read-only:

```powershell
node -e "fetch('https://admin.getnayi.com/api/ops/privacy',{headers:{cookie:process.env.ADMIN_COOKIE}}).then(async r=>console.log(r.status, await r.text()))"
```

Expected with a valid admin cookie: `200` and both totals matching the counts you get from SQL for `User.accountStatus='DELETION_PENDING'` and `user_consents`. If you do not have a cookie, skip this step and say so in the hand-off — do not weaken the gate to test it.

- [ ] **Step 7: Commit (only after the user authorizes implementation)**

```powershell
git add apps/admin/src/app/api/ops/privacy/route.ts apps/admin/src/app/api/ops/privacy/route.test.ts
git commit -m "fix(admin): surface privacy query failures and report real totals"
```

The pre-commit hook must pass. Never use `--no-verify`.

---

## Self-Review

- **Spec coverage:** Stage 2's requirement (check `error` from both Supabase reads, return a generic non-success response, test failure vs valid empty result) is covered by Tasks 1–2. The spec's evidence noted 49 consent records while the UI showed nothing; the missing `count` option is the concrete cause of the `0` totals and is fixed here with a test.
- **Placeholder scan:** no TBD; every step has code or a command.
- **Type consistency:** response keys match `PrivacyData` in `apps/admin/src/app/(panel)/ops/privacy/page.tsx:10-19`; snake_case→camelCase mapping matches the existing implementation.
- **Review Focus:** each failure mode has a test — error (500), empty (200 + zeros), populated totals, partial failure (either error → 500), mapping, and gate passthrough.
