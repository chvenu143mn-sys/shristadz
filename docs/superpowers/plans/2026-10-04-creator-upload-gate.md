# Creator-Only Upload Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Create/upload button unlocks for creators only — visible to `CREATOR`/`ADMIN`, hidden from guests/`USER`/`BRAND`/`SUSPENDED`, with route + API enforcement behind it.

**Architecture:** Three layers: (1) client hook `useFlowRole()` — one module-cached `GET /api/flow/state` per session, invalidated when session-cookie presence flips across navigations — gates the two nav renderings; (2) `/upload` layout redirects non-creators to `/become-creator` after `requireAuth()`; (3) seed the dormant `creator_approval_required` AppSetting so `gateVideoUpload()` rejects non-creators, after widening `isApprovedCreator()` to accept ADMIN.

**Tech Stack:** Next.js 15, Supabase (hand-authored migration), React 19 hook, Vitest, Playwright e2e + visual.

**Spec:** `docs/superpowers/specs/2026-10-04-creator-upload-gate-design.md`

## Global Constraints

- **No Prisma.** Migration hand-authored in `supabase/migrations/`, applied via Supabase SQL editor / MCP.
- **No comments in TS/TSX code** (SQL may be commented per repo convention).
- **No new CSS/tokens** — this plan only conditionally renders existing elements. Zero token/CSS files touched; `verify:css`/`verify:tokens` must pass unchanged.
- **Canonical creator check:** `isCreatorRole(role)` from `src/lib/flow/state.ts` (`role === "CREATOR" || role === "ADMIN"`) — never inline a different role list.
- **Fail-closed:** unknown/loading role ⇒ button hidden.
- **Completion gate (mandatory):** `npm run typecheck && npm run lint && npm run test && npm run verify:css && npm run verify:illustrations && npm run verify:tokens && npm run test:visual` + `cd apps/admin && npm run typecheck && npm run lint`. **`test:visual` needs exactly ONE reviewed baseline update:** `visual-offline-1-mobile-win32.png` (guest loses the Create item). Any OTHER changed PNG = regression. Run `npm run test:visual:update`, inspect the single PNG (5 nav items, no `+`, spacing intact), and commit it WITH the code.
- **OneDrive dev caveat:** `MODULE_NOT_FOUND` under `.next` ⇒ robocopy repo to `C:\Users\venug\AppData\Local\Temp\opencode\dev` (exclude `.next`/`node_modules`/`.git`), junction `node_modules`, run dev there.

## Review Focus

1. **Login without full page reload** — `LoginForm` uses `router.replace` + `refresh`; a fetch-once hook would leave the button hidden for a freshly logged-in creator. Owner test: Task 3 Step 1 (cookie-flip invalidation unit tests — the flip-on-pathname logic is what catches client-side login).
2. **Logout leaves a stale CREATOR role in cache** — navigating back to a public page must not show Create. Owner test: Task 3 Step 1 ("invalidates and refetches when the session cookie disappears").
3. **Flag flip locks out admins** — `isApprovedCreator` is strict `=== 'CREATOR'`; seeding the flag without widening breaks admin uploads. Owner test: Task 2 step 1 (admin passes when flag ON).
4. **Guest hitting `/upload` must still go to `/login` first** — role check must come AFTER `requireAuth()`, or `guards.spec.ts` breaks. Owner test: Task 2 step 4 (`guards.spec.ts` run).
5. **PWA share-target by a non-creator** — `/upload/share` → `/upload` → `/become-creator` loses the prefill (accepted per spec §3 Layer 2); verify no redirect LOOP (share → upload → become-creator must terminate). Owner test: Task 2 step 5 (loop check).

---

### Task 1: Migration — seed `creator_approval_required`

**Files:**
- Create: `supabase/migrations/202610040001_creator_upload_gate.sql`
- Test: `src/lib/db/migrations.test.ts` (extend)

**Interfaces:**
- Consumes: `public."AppSetting"` (id/key/value; key deliberately unseeded until now — `202609160003_tier2_plan_transitions.sql:129-137` documents this exact flip).
- Produces: AppSetting row `creator_approval_required = 'true'`, read by `creatorApprovalRequired()` in `src/lib/entitlements.ts:125-138` (treats `'true'` string OR `true` boolean as ON).

- [ ] **Step 1: Write the failing test**

Append to `src/lib/db/migrations.test.ts`:

```ts
describe("creator upload gate migration", () => {
  it("seeds creator_approval_required so gateVideoUpload enforces role", () => {
    expect(allMigrations()).toMatch(
      /'creator_approval_required',\s*'true'/s
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/db/migrations.test.ts`
Expected: FAIL (new test).

- [ ] **Step 3: Write the migration**

Create `supabase/migrations/202610040001_creator_upload_gate.sql`:

```sql
-- 202610040001_creator_upload_gate.sql
-- Turns ON the creator approval gate that 202609160003 shipped dormant.
-- From here gateVideoUpload() rejects any uploader whose User.role is not
-- CREATOR/ADMIN (isApprovedCreator widened to isCreatorRole in the same
-- release) — "only creators upload" enforced at the API, not just the nav.
-- Spec: docs/superpowers/specs/2026-10-04-creator-upload-gate-design.md
--
-- Rollback:
--   update public."AppSetting" set value = 'false' where key = 'creator_approval_required';

insert into public."AppSetting" (id, key, value)
values (gen_random_uuid()::text, 'creator_approval_required', 'true')
on conflict (key) do update set value = excluded.value;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/db/migrations.test.ts`
Expected: PASS.

- [ ] **Step 5: Apply to live project**

Execute the SQL via Supabase MCP/SQL editor. Verify: `select value from public."AppSetting" where key = 'creator_approval_required';` → `true`.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/202610040001_creator_upload_gate.sql src/lib/db/migrations.test.ts
git commit -m "feat(upload-gate): seed creator_approval_required AppSetting"
```

---

### Task 2: Server gate — route redirect + `isApprovedCreator` widening

**Files:**
- Modify: `src/lib/entitlements.ts:140-149` (`isApprovedCreator`)
- Modify: `src/app/(main)/upload/layout.tsx`
- Test: `src/lib/entitlements.test.ts` (extend)

**Interfaces:**
- Consumes: `isCreatorRole` from `src/lib/flow/state.ts` (pure, import-safe server-side); `requireAuth()` from `src/lib/routes.ts` (returns `CurrentUserWithAuth` incl. `role` — no extra query).
- Produces: widened `isApprovedCreator(userId: string): Promise<boolean>` (CREATOR or ADMIN); `/upload` redirect chain: guest → `/login`, non-creator → `/become-creator`, creator → pass.

- [ ] **Step 1: Write failing widening test**

Append to `src/lib/entitlements.test.ts`:

```ts
import { isApprovedCreator } from "./entitlements";

describe("isApprovedCreator", () => {
  it("accepts CREATOR and ADMIN, rejects USER and BRAND", async () => {
    const roles = { CREATOR: true, ADMIN: true, USER: false, BRAND: false, SUSPENDED: false };
    for (const [role, expected] of Object.entries(roles)) {
      maybeSingleMock.mockResolvedValueOnce({ data: { role }, error: null });
      await expect(isApprovedCreator("u1")).resolves.toBe(expected);
    }
  });
});
```

Note: add `isApprovedCreator` to the existing import block from `./entitlements` instead of a second import if the linter complains.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/entitlements.test.ts`
Expected: FAIL — ADMIN case resolves `false` (current code is `role === "CREATOR"`).

- [ ] **Step 3: Widen the helper**

In `src/lib/entitlements.ts`, replace `isApprovedCreator` body:

```ts
export async function isApprovedCreator(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("User")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return isCreatorRole(data?.role ?? null);
}
```

Add `import { isCreatorRole } from "@/lib/flow/state";` at the top (after the existing imports).

- [ ] **Step 4: Run unit test to verify it passes**

Run: `npx vitest run src/lib/entitlements.test.ts`
Expected: PASS (all existing + new).

- [ ] **Step 5: Route gate**

Replace `src/app/(main)/upload/layout.tsx`:

```tsx
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/routes";
import { isCreatorRole } from "@/lib/flow/state";

export const dynamic = "force-dynamic";

export default async function UploadLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAuth();
  if (!isCreatorRole(user.role)) redirect("/become-creator");
  return <>{children}</>;
}
```

Order is load-bearing: `requireAuth()` first (guests → `/login?redirect=…`, keeps `guards.spec.ts` green), role second.

- [ ] **Step 6: Verify guard + upload specs**

Run: `npx playwright test tests/e2e/guards.spec.ts`
Expected: PASS — `/upload` still redirects guests to `/login`.

Run (manual, dev server): sign in as a `USER` → `http://localhost:3000/upload` → lands on `/become-creator`. As `CREATOR` → uploader loads.

- [ ] **Step 7: Share-target loop check**

Run (manual): with a USER session, `POST /upload/share` with a `caption` form field (or visit the share URL the PWA posts to) → observe chain ends at `/become-creator` (redirect must NOT cycle back to `/upload`).

- [ ] **Step 8: Commit**

```bash
git add src/lib/entitlements.ts src/lib/entitlements.test.ts "src/app/(main)/upload/layout.tsx"
git commit -m "feat(upload-gate): creator-only /upload route and widened approval helper"
```

---

### Task 3: Client hook — `useFlowRole`

**Files:**
- Create: `src/lib/flow/client-role.ts` (module cache — pure, unit-testable)
- Create: `src/hooks/useFlowRole.ts`
- Modify: `src/hooks/index.ts` (export)
- Test: `src/lib/flow/client-role.test.ts`

**Interfaces:**
- Consumes: `GET /api/flow/state` → `{ role: string | null, ... }` (already exists); session-cookie regex `sb-…-auth-token` (same as `useUnreadCount.ts:9-14`).
- Produces:
  - `hasSessionCookie(): boolean` (exported from `client-role.ts`)
  - `readFlowRole(): Promise<string | null>` — module-cached fetch, deduped in-flight
  - `invalidateFlowRole(): void`
  - `useFlowRole(): { role: string | null; loading: boolean }` — rechecks cookie presence on pathname change; returns `{ role: null, loading: false }` when no session (fail-closed, no request)

- [ ] **Step 1: Write failing pure-logic tests**

Create `src/lib/flow/client-role.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.stubGlobal("document", { cookie: "" });
vi.stubGlobal("window", { location: { pathname: "/feed" } });

import { hasSessionCookie, readFlowRole, invalidateFlowRole, syncRoleForPath } from "./client-role";

const setCookie = (v: string) => {
  (document as { cookie: string }).cookie = v;
};

beforeEach(() => {
  setCookie("");
  invalidateFlowRole();
  vi.restoreAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

describe("hasSessionCookie", () => {
  it("detects the supabase auth cookie and ignores others", () => {
    expect(hasSessionCookie()).toBe(false);
    setCookie("other=1; sb-abc-auth-token=xyz");
    expect(hasSessionCookie()).toBe(true);
    setCookie("sb-abc-auth-token.0=xyz");
    expect(hasSessionCookie()).toBe(true);
    setCookie("foo=bar");
    expect(hasSessionCookie()).toBe(false);
  });
});

describe("syncRoleForPath", () => {
  it("fetches once and caches the role", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ role: "CREATOR" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    setCookie("sb-x-auth-token=1");

    const first = await syncRoleForPath();
    const second = await syncRoleForPath();
    expect(first).toBe("CREATOR");
    expect(second).toBe("CREATOR");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("invalidates and refetches when the session cookie disappears (logout)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ role: "CREATOR" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    setCookie("sb-x-auth-token=1");
    await syncRoleForPath();

    setCookie("");
    const afterLogout = await syncRoleForPath();
    expect(afterLogout).toBeNull();

    setCookie("sb-x-auth-token=2");
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ role: "USER" }) });
    const afterLogin = await syncRoleForPath();
    expect(afterLogin).toBe("USER");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns null without a session and never fetches", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setCookie("");
    expect(await syncRoleForPath()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/flow/client-role.test.ts`
Expected: FAIL — module `./client-role` not found.

- [ ] **Step 3: Implement the module cache**

Create `src/lib/flow/client-role.ts`:

```ts
export function hasSessionCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie
    .split(";")
    .some((c) => {
      const name = c.trim().split("=")[0];
      return name !== undefined && name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(name);
    });
}

let cachedRole: string | null = null;
let cachedSession: boolean | null = null;
let inflight: Promise<string | null> | null = null;

export function invalidateFlowRole(): void {
  cachedRole = null;
  cachedSession = null;
  inflight = null;
}

async function fetchRole(): Promise<string | null> {
  const res = await fetch("/api/flow/state?path=%2Ffeed", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { role?: string | null };
  return typeof data.role === "string" ? data.role : null;
}

export async function syncRoleForPath(): Promise<string | null> {
  const session = hasSessionCookie();
  if (!session) {
    invalidateFlowRole();
    return null;
  }
  if (cachedSession === true && cachedRole !== null) return cachedRole;
  if (inflight) return inflight;
  inflight = fetchRole()
    .then((role) => {
      cachedSession = true;
      cachedRole = role;
      return role;
    })
    .catch(() => {
      inflight = null;
      return null;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/flow/client-role.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: The hook**

Create `src/hooks/useFlowRole.ts`:

```ts
"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { syncRoleForPath } from "@/lib/flow/client-role";

export function useFlowRole(): { role: string | null; loading: boolean } {
  const pathname = usePathname();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void syncRoleForPath().then((next) => {
      if (cancelled) return;
      setRole(next);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return { role, loading };
}
```

Add to `src/hooks/index.ts`:

```ts
export { useFlowRole } from "./useFlowRole";
```

- [ ] **Step 6: Typecheck + lint + unit**

Run: `npm run typecheck && npm run lint && npx vitest run src/lib/flow/client-role.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/flow/client-role.ts src/lib/flow/client-role.test.ts src/hooks/useFlowRole.ts src/hooks/index.ts
git commit -m "feat(upload-gate): session-aware useFlowRole hook with fail-closed default"
```

---

### Task 4: Nav gating — BottomNav + SideNav

**Files:**
- Modify: `src/components/navigation/BottomNav.tsx`

**Interfaces:**
- Consumes: `useFlowRole` (Task 3), `isCreatorRole` (`src/lib/flow/state.ts` — pure module, already imported nowhere in this file; add import).
- Produces: `canCreate = isCreatorRole(role)` controls both the `sh-nav-create` primary item (mobile) and the `sh-sidenav-create` footer link (desktop/tablet).

- [ ] **Step 1: Gate the two renderings**

In `src/components/navigation/BottomNav.tsx`:

- Add imports:
```ts
import { isCreatorRole } from "@/lib/flow/state";
import { useFlowRole } from "@/hooks";
```
- In `SideNav()`, after the unread-count line, add:
```ts
const { role } = useFlowRole();
const canCreate = isCreatorRole(role);
```
- Replace the unconditional footer create link:
```tsx
{canCreate && (
  <Link href="/upload" className="sh-sidenav-create" onClick={() => haptics.toggle()}>
    <Plus size={17} strokeWidth={2.4} style={{ marginRight: 7 }} />
    Create
  </Link>
)}
```
- In `BottomNav()`, add the same two lines (`useFlowRole` + `canCreate`) and wrap the primary `<li>`:
```tsx
{canCreate && primary && (
  <li className="sh-nav-li sh-nav-li--primary">
    ...
  </li>
)}
```
(Restructure the `items.map` so the primary branch returns `null` when `!canCreate` — e.g. `if (primary) return canCreate ? (<li>…</li>) : null;` — keeping the non-primary branch untouched.)

Fail-closed: while `loading`, `role` is `null` → `isCreatorRole(null)` is `false` → hidden until resolved.

- [ ] **Step 2: Typecheck + lint**

Run: `npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 3: Manual smoke (three states)**

Dev server, three browsers/sessions:
1. **Guest** (`/offline`, mobile viewport) → bottom nav has **5 items**, no `+`.
2. **USER** → no `+` in bottom nav; no "Create" in sidebar.
3. **CREATOR** (use `setUserRole` from the deals plan helper, or promote via SQL: `update "User" set role='CREATOR' where id='…'`) → `+` appears after boot (AppBoot warms the endpoint; expect no visible flash).

Also: log out of the creator session → navigate to `/discover` → `+` gone (cookie-flip invalidation).

- [ ] **Step 4: Commit**

```bash
git add src/components/navigation/BottomNav.tsx
git commit -m "feat(upload-gate): Create button renders for creators only"
```

---

### Task 5: E2E + visual baseline + completion gate

**Files:**
- Modify: `tests/e2e/helpers.ts` (add `setUserRole` + `lastE2eUserId` if not already added by the deals plan — if that plan ran first, skip creation and just import)
- Create: `tests/e2e/upload-gate.spec.ts`
- Update: `visual/auth-pages.visual.spec.ts-snapshots/visual-offline-1-mobile-win32.png` (the ONE legitimate baseline change)

**Interfaces:**
- Consumes: `loginAsFreshUser`, `cleanupE2eUser` (helpers.ts), `setUserRole`/`lastE2eUserId` (helpers, shared with deals plan).
- Produces: e2e proof of all three layers.

- [ ] **Step 1: Helpers (skip if deals plan already added them)**

In `tests/e2e/helpers.ts`, ensure these exist (exact code also appears in the deals plan Task 9 — implement once):

```ts
export function lastE2eUserId(): string | null {
  return lastCreatedUserId;
}

export async function setUserRole(userId: string, role: "USER" | "CREATOR" | "BRAND" | "ADMIN"): Promise<void> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;
  try {
    const admin = createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await admin.from("User").update({ role }).eq("id", userId);
  } catch {}
}
```

- [ ] **Step 2: Write the spec**

Create `tests/e2e/upload-gate.spec.ts`:

```ts
import { expect, test } from "@playwright/test";
import { loginAsFreshUser, cleanupE2eUser, lastE2eUserId, setUserRole } from "./helpers";

test.describe("Creator-only upload gate", () => {
  test.describe.configure({ timeout: 60_000 });

  test.afterEach(async () => {
    await cleanupE2eUser();
  });

  test("guest does not see the Create button", async ({ page }) => {
    await page.goto("/offline", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-create")).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator(".sh-nav-link")).toHaveCount(5);
  });

  test("plain USER has no Create button and /upload redirects to the funnel", async ({ context, page }) => {
    await loginAsFreshUser(context);
    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-create")).toHaveCount(0, { timeout: 15_000 });

    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/become-creator/, { timeout: 15_000 });
  });

  test("CREATOR sees the Create button and reaches /upload", async ({ context, page }) => {
    await loginAsFreshUser(context);
    const userId = lastE2eUserId();
    expect(userId).toBeTruthy();
    await setUserRole(userId!, "CREATOR");

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator(".sh-nav-create")).toBeVisible({ timeout: 20_000 });

    await page.goto("/upload", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/upload/, { timeout: 15_000 });
    expect(page.url()).not.toMatch(/become-creator/);
  });
});
```

- [ ] **Step 3: Run the spec**

Run: `npx playwright test tests/e2e/upload-gate.spec.ts`
Expected: PASS (3 tests). Note: `CREATOR` test reloads after `setUserRole` because the cached role from the first `/feed` load predates the role flip (spec §3 Layer 1 stale-role edge — reload is the honest simulation of a real creator's session).

- [ ] **Step 4: Run the full e2e regression**

Run: `npx playwright test tests/e2e/`
Expected: PASS — especially `guards.spec.ts` (guest `/upload` → `/login`) and `audit-screenshots.spec.ts` (screenshots only; `/upload` guest → login page renders, already the pre-change behavior).

- [ ] **Step 5: Visual gate — the one reviewed baseline**

Run: `npm run test:visual`
Expected: FAIL on exactly one test: `visual: /offline @ mobile`.

Run: `npm run test:visual:update`
Inspect `visual/auth-pages.visual.spec.ts-snapshots/visual-offline-1-mobile-win32.png` (open the PNG): confirm **5 nav items** (Home, Discover, Saved, Activity, Profile), **no orange `+`**, even spacing, no layout gap where Create was. Run `git status visual/` — exactly one modified PNG. Any second PNG ⇒ STOP, investigate as a regression instead.

- [ ] **Step 6: Completion gate**

```powershell
npm run typecheck
npm run lint
npm run test
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm run test:visual
cd apps/admin; npm run typecheck; npm run lint; cd ..
```
All PASS (visual passes against the updated offline baseline).

- [ ] **Step 7: Production build (temp copy)**

```powershell
robocopy "C:\Users\venug\OneDrive\Desktop\SHRISTY" "C:\Users\venug\AppData\Local\Temp\opencode\buildcheck" /MIR /XD .next node_modules .git visual playwright-report test-results /NFL /NDL /NJH /NJS
cmd /c mklink /J "C:\Users\venug\AppData\Local\Temp\opencode\buildcheck\node_modules" "C:\Users\venug\OneDrive\Desktop\SHRISTY\node_modules"
cd C:\Users\venug\AppData\Local\Temp\opencode\buildcheck
npm run build
```
Expected: build succeeds.

- [ ] **Step 8: Commit code + baseline together**

```bash
git add tests/e2e/helpers.ts tests/e2e/upload-gate.spec.ts visual/auth-pages.visual.spec.ts-snapshots/visual-offline-1-mobile-win32.png
git commit -m "feat(upload-gate): e2e coverage and updated offline nav baseline"
```
The baseline PNG MUST land in the same commit as the code that changed it (completion-gate rule — forgetting it breaks CI for the next run).
