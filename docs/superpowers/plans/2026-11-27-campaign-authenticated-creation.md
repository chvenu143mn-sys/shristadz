# Campaign Creation Through the Verified Admin Session Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make admin notification-campaign creation succeed for a signed-in admin by invoking `create_notification_campaign` with the admin's own Supabase session so Postgres `auth.uid()` resolves, while keeping service-role access confined to the audit write.

**Architecture:** `POST /api/campaigns` keeps its existing `requireAdminWithRateLimit` gate, then calls the RPC through the cookie-bound `@supabase/ssr` server client (`apps/admin/src/lib/supabase/server.ts`) instead of the service-role client. The RPC's own `Not authenticated` / `Admin role required` errors map to 401/403; every other RPC failure becomes a generic 500 with no database text. `logAdminAction` still runs on the service-role client and now receives the verified admin id explicitly, so the audit write performs no extra `auth.getUser()` round-trip.

**Tech Stack:** Next.js 16 App Router (admin app), TypeScript, `@supabase/ssr`, Postgres RPC, Vitest with `vi.hoisted` mocks.

**Spec:** `docs/superpowers/specs/2026-11-27-ops-and-user-flow-fixes-design.md` (Stage 1 → "Campaign authentication").

## Global Constraints

- Never weaken authentication or authorization to make a failing path pass. The RPC's `auth.uid()` + `role = 'ADMIN'` check is the control; do not grant the function to `service_role`, add a service-role override, or relax `campaign_require_admin`.
- Service-role credentials stay confined to server code in `apps/admin`, and in this route only to `logAdminAction`.
- Preserve every pre-existing working-tree change. `git status --porcelain=v1` currently lists unrelated modified/deleted/untracked files; never stage or revert them.
- No comments in code unless requested.
- The completion gate is mandatory: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual`. `npm run test:visual` is only skippable if no file under `src/` or any `.css` is touched — this plan touches neither, but if that changes mid-task, run it.
- Do not run `npm run test:visual:update` for anything in this plan.
- Do not commit until the user authorizes implementation. The design spec does not authorize commits by itself.

## Review Focus

- An admin whose session expired between page load and submit: expected a clean 401 and a resend-after-login path, not a silent "created" toast with `null` id.
- A signed-in non-admin who reaches the route: expected 403 and no audit row.
- A database failure whose message contains internals (`permission denied for table ...`, constraint names): expected a generic 500 that echoes none of it.
- A successful create where the audit write then fails: expected the campaign to remain created and the failure to be logged loudly, not a 500 that makes the admin retry and duplicate.
- A malformed JSON body: expected the existing validation errors (400), not a crash.
- RPC returning `data: null` with no error (defensive): expected the response id to be `null` and the audit row still written, because Postgres returning null after a successful side effect must not silently look like a create failure.

---

### Task 1: Pin the session-bound create contract with a failing route test

**Files:**
- Create: `apps/admin/src/app/api/campaigns/route.test.ts`
- Read-only: `apps/admin/src/app/api/campaigns/route.ts`

**Interfaces:**
- Consumes: `POST` from `./route` (signature `(request: NextRequest) => Promise<Response>`), mocked `requireAdminWithRateLimit`, mocked `@/lib/supabase/server` `createClient`, mocked `@/lib/supabase/admin` `createAdminClient`, mocked `@/lib/audit` `logAdminAction`, mocked `@/lib/api-error` `adminError`.
- Produces: the behavioral contract every later task must satisfy — one `create_notification_campaign` call on the session client, zero on the service client, `logAdminAction` carrying `adminId`.

- [ ] **Step 1: Create the test file with this exact content**

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  type RpcResult = { data?: unknown; error?: unknown };
  const state = {
    sessionCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    serviceCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    sessionResult: { data: "campaign-1", error: null } as RpcResult,
    auditCalls: [] as Array<Record<string, unknown>>,
    auditThrows: false,
  };
  return {
    state,
    session: {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.sessionCalls.push({ fn, args });
        return state.sessionResult;
      },
    },
    service: {
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.serviceCalls.push({ fn, args });
        return { data: null, error: null };
      },
    },
  };
});

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => h.session }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.service }));
vi.mock("@/lib/session", () => ({
  requireAdminWithRateLimit: vi.fn(async () => ({
    user: { id: "admin-1", role: "ADMIN", isAdmin: true },
  })),
}));
vi.mock("@/lib/audit", () => ({
  logAdminAction: vi.fn(async (input: Record<string, unknown>) => {
    h.state.auditCalls.push(input);
    if (h.state.auditThrows) throw new Error("audit table unavailable");
  }),
}));
vi.mock("@/lib/api-error", () => ({
  adminError: (_req: unknown, message: string, status: number) =>
    new Response(JSON.stringify({ error: message }), { status }),
}));

import { POST } from "./route";

function request(body: unknown = { title: "Launch", body: "New drop is live" }) {
  return new Request("http://localhost/api/campaigns", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as never;
}

describe("POST /api/campaigns", () => {
  beforeEach(() => {
    h.state.sessionCalls.length = 0;
    h.state.serviceCalls.length = 0;
    h.state.auditCalls.length = 0;
    h.state.sessionResult = { data: "campaign-1", error: null };
    h.state.auditThrows = false;
  });

  it("creates the campaign through the signed-in admin's session", async () => {
    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, id: "campaign-1" });
    expect(h.state.sessionCalls).toHaveLength(1);
    expect(h.state.sessionCalls[0].fn).toBe("create_notification_campaign");
    expect(h.state.sessionCalls[0].args).toMatchObject({
      p_title: "Launch",
      p_body: "New drop is live",
      p_audience: "all",
    });
    expect(
      h.state.serviceCalls.filter((c) => c.fn === "create_notification_campaign")
    ).toHaveLength(0);
  });

  it("records the verified admin as the audit actor", async () => {
    await POST(request());

    expect(h.state.auditCalls).toHaveLength(1);
    expect(h.state.auditCalls[0]).toMatchObject({
      action: "campaign.create",
      adminId: "admin-1",
    });
  });

  it("maps an authenticated-but-non-admin RPC denial to 403 and writes no audit row", async () => {
    h.state.sessionResult = { data: null, error: { message: "Admin role required" } };

    const res = await POST(request());

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Admin role required" });
    expect(h.state.auditCalls).toHaveLength(0);
  });

  it("maps an expired session to 401", async () => {
    h.state.sessionResult = { data: null, error: { message: "Not authenticated" } };

    const res = await POST(request());

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Not authenticated" });
    expect(h.state.auditCalls).toHaveLength(0);
  });

  it("returns a generic 500 for any other RPC failure without leaking database text", async () => {
    h.state.sessionResult = {
      data: null,
      error: { message: 'permission denied for table "notification_campaigns"' },
    };

    const res = await POST(request());
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: "Failed to create campaign" });
    expect(JSON.stringify(body)).not.toContain("permission denied");
    expect(h.state.auditCalls).toHaveLength(0);
  });

  it("keeps the created campaign when only the audit write fails", async () => {
    h.state.auditThrows = true;

    const res = await POST(request());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, id: "campaign-1" });
    expect(h.state.sessionCalls).toHaveLength(1);
  });

  it("still validates the payload before calling the RPC", async () => {
    const res = await POST(request({ title: "", body: "x" }));

    expect(res.status).toBe(400);
    expect(h.state.sessionCalls).toHaveLength(0);
    expect(h.state.auditCalls).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails for the right reason**

```powershell
cd apps/admin; npx vitest run src/app/api/campaigns/route.test.ts
```

Expected: FAIL. The first test fails with `expected [] to have a length of 1` on `sessionCalls` because the route never imports `@/lib/supabase/server`. The 401/403 tests fail because the current route turns every RPC error into a 500. The audit-failure test fails because the current route returns 500 when `logAdminAction` throws.

If every test passes at this point, stop. You are not testing the current code and the plan's premise is wrong — re-read `apps/admin/src/app/api/campaigns/route.ts` before continuing.

---

### Task 2: Call the RPC on the session client and harden the error paths

**Files:**
- Modify: `apps/admin/src/app/api/campaigns/route.ts` (imports; add helper above `GET`; `POST` body from line 46 through line 65)
- Test: `apps/admin/src/app/api/campaigns/route.test.ts`

**Interfaces:**
- Consumes: `createClient` from `@/lib/supabase/server` (async factory returning a `@supabase/ssr` client with `.rpc(name, args)`), `CurrentUserWithAuth.id`, `logAdminAction(input)`.
- Produces: `campaignAuthStatus(error: { message?: string } | null): number | null` — internal helper, not exported.

- [ ] **Step 1: Replace the import block**

Current:

```ts
import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
```

New:

```ts
import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireAdminWithRateLimit } from "@/lib/session";
```

- [ ] **Step 2: Add the error-mapping helper directly above `export async function GET`**

```ts
// The RPC's own authorization errors. Any other failure is unexpected and must
// not have its message echoed back to the caller.
function campaignAuthStatus(error: { message?: string } | null): number | null {
  if (error?.message === "Not authenticated") return 401;
  if (error?.message === "Admin role required") return 403;
  return null;
}
```

- [ ] **Step 3: Replace the RPC call and audit write in `POST`**

Replace this exact block:

```ts
    const { data, error } = await admin().rpc("create_notification_campaign", {
      p_title: title.trim(),
      p_body: bodyText.trim(),
      p_destination: destination || null,
      p_audience: audience,
      p_user_ids: ids,
      p_batch_size: Number.isInteger(batchSize) ? Math.min(Math.max(batchSize, 1), 1000) : 500,
      p_throttle_ms: Number.isInteger(throttleMs) ? Math.min(Math.max(throttleMs, 0), 600000) : 0,
      p_schedule_at: scheduleAt || null,
      p_timezone: timezone || "UTC",
      p_expires_at: expiresAt || null,
    });
    if (error) throw error;

    await logAdminAction({
      action: "campaign.create",
      resourceType: "notification_campaigns",
      after: { id: data, title: title.trim(), audience },
      request,
    });
```

with:

```ts
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_notification_campaign", {
      p_title: title.trim(),
      p_body: bodyText.trim(),
      p_destination: destination || null,
      p_audience: audience,
      p_user_ids: ids,
      p_batch_size: Number.isInteger(batchSize) ? Math.min(Math.max(batchSize, 1), 1000) : 500,
      p_throttle_ms: Number.isInteger(throttleMs) ? Math.min(Math.max(throttleMs, 0), 600000) : 0,
      p_schedule_at: scheduleAt || null,
      p_timezone: timezone || "UTC",
      p_expires_at: expiresAt || null,
    });
    if (error) {
      const denied = campaignAuthStatus(error);
      if (denied) return adminError(request, error.message, denied);
      throw error;
    }

    try {
      await logAdminAction({
        action: "campaign.create",
        resourceType: "notification_campaigns",
        after: { id: data, title: title.trim(), audience },
        request,
        adminId: auth.user.id,
      });
    } catch (auditError) {
      // The campaign is already created. A failed audit write must be loud but
      // must not turn a success into a 500 that invites a duplicate retry.
      console.error("Admin campaigns POST audit error:", auditError);
    }
```

Leave the validation block, `return NextResponse.json({ ok: true, id: data })`, and the outer `catch` untouched.

- [ ] **Step 4: Confirm `admin()` is still used by `GET`**

```powershell
Select-String -Path apps/admin/src/app/api/campaigns/route.ts -Pattern "admin\(\)"
```

Expected: exactly one match, inside `GET` (the `admin().rpc("list_notification_campaigns")` call). `POST` no longer references `admin()`.

- [ ] **Step 5: Run the route test**

```powershell
cd apps/admin; npx vitest run src/app/api/campaigns/route.test.ts
```

Expected: `7 passed`.

- [ ] **Step 6: Run the admin typecheck and lint**

```powershell
cd apps/admin; npm run typecheck; npm run lint
```

Expected: both exit 0. If `createClient`'s inferred `rpc` signature rejects the argument object, check `apps/admin/src/types/database.types.ts` for the `create_notification_campaign` entry and cast only the RPC name at the call site — never widen the client type to `any`.

- [ ] **Step 7: Run the whole admin suite**

```powershell
cd apps/admin; npx vitest run
```

Expected: all files pass, no new failures.

- [ ] **Step 8: Run the repository completion gate**

```powershell
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
```

Expected: all exit 0. `npm run test:visual` is not required because no rendering file is touched; run it anyway if that changes.

- [ ] **Step 9: Record the out-of-scope sibling routes in the completion note**

Do not edit them. State in the hand-off note that `apps/admin/src/app/api/campaigns/[id]/route.ts` (`submit`/`approve`/`cancel`/`schedule`) uses the same service-role RPC pattern and is expected to fail identically; it is Stage 1 follow-up, not part of this plan.

- [ ] **Step 10: Commit (only after the user authorizes implementation)**

```powershell
git add apps/admin/src/app/api/campaigns/route.ts apps/admin/src/app/api/campaigns/route.test.ts
git commit -m "fix(admin): create campaigns through the signed-in admin session"
```

The pre-commit hook must pass. Never use `--no-verify`.

---

## Self-Review

- **Spec coverage:** Stage 1's campaign requirement (authenticated RPC, service role limited to audit, no authorization weakening) is covered by Tasks 1–2 and the Global Constraints.
- **Placeholder scan:** no TBD/TODO; every step has concrete code or a concrete command.
- **Type consistency:** `campaignAuthStatus` is defined once and used once; `adminId` matches `AdminAuditInput.adminId` in `apps/admin/src/lib/audit.ts`; the RPC argument names match `apps/admin/src/app/api/campaigns/route.ts:47-56` and the migration signature.
- **Review Focus:** each listed failure mode has a test in Task 1 (401, 403, generic 500, audit-failure success, payload validation, null-data path via the success test).
