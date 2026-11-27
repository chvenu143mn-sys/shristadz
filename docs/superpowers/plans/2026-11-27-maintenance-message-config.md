# Configured Maintenance Message Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render the operator-configured `maintenance_message` on the public `/maintenance` page instead of hard-coded copy, falling back to that same copy when the setting is missing, empty, or unreadable.

**Architecture:** A new server-only module `src/lib/maintenance-message.ts` reads the `AppSetting` row `maintenance_message` through the service-role client and normalizes it, returning a module-level default on any failure. `/maintenance` becomes an async server component that awaits the helper and renders the string as ordinary React text (escaped), and it opts out of static prerendering so a rewrite during maintenance cannot serve a build-time snapshot of the copy forever.

**Tech Stack:** Next.js 15 App Router (main app), TypeScript, Supabase service-role client, Vitest + `@testing-library/react` (happy-dom).

**Spec:** `docs/superpowers/specs/2026-11-27-ops-and-user-flow-fixes-design.md` (Stage 3 → "Maintenance message").

## Global Constraints

- The page must render the configured message as text. Never use `dangerouslySetInnerHTML`: the value is operator-editable free text, and the page is unauthenticated.
- The fallback copy is exactly the sentence currently rendered: `We are making improvements. Please try again in a little while  -  your videos and saves are safe.` Keep it byte-identical so removing the setting changes nothing.
- The admin contract is fixed: `apps/admin/src/app/api/maintenance/route.ts` writes `AppSetting.key = "maintenance_message"` with `value` sliced to 500 characters. The reader must tolerate the empty string (the admin route allows it) and must not exceed 500 characters when rendering.
- The page must not be statically prerendered. `src/middleware.ts:699-707` rewrites any non-API, non-asset request to `/maintenance` while maintenance mode is on; a static page would cache the copy from build time.
- Do not change the middleware, the admin API, or the admin maintenance screen.
- Preserve every pre-existing working-tree change; never stage or revert unrelated files.
- No comments in code unless requested.
- Completion gate: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual`. This plan changes rendering, so `npm run test:visual` is mandatory; it must pass with zero updated snapshots unless the user explicitly approves a redesign.
- Do not commit until the user authorizes implementation.

## Review Focus

- Operator sets a message, then enables maintenance: expected the message they typed, on the very next request, not the build-time copy.
- Operator clears the message to an empty string: expected the fallback sentence, not an empty paragraph.
- `AppSetting` read fails (service role missing, network, permissions): expected the fallback sentence and a 200 page, not a 500 or a stack trace.
- Value contains markup (`<img src=x onerror=...>`, `<script>`): expected literal text on the page and no element created — this page is public and unauthenticated.
- Value is very long or contains newlines: expected a single trimmed paragraph capped at 500 characters, so the layout in `src/app/maintenance/page.tsx` does not break and does not contradict the admin's own limit.
- Value is only whitespace: expected the fallback sentence.
- Value contains non-Latin script or emoji: expected it rendered verbatim (no ASCII filtering).
- Direct visit to `/maintenance` with maintenance mode OFF: expected the same page (it is a normal route), with the configured message.

---

### Task 1: Pin the reader's fallback and normalization rules

**Files:**
- Create: `src/lib/maintenance-message.test.ts`
- Create: `src/lib/maintenance-message.ts` (Task 2)

**Interfaces:**
- Consumes: `createAdminClient` from `@/lib/supabase/admin` (existing, returns a client with `.from("AppSetting").select("value").eq("key", key).maybeSingle()`).
- Produces:
  - `DEFAULT_MAINTENANCE_MESSAGE: string`
  - `MAX_MAINTENANCE_MESSAGE_LENGTH: 500`
  - `getMaintenanceMessage(): Promise<string>` — never throws, always returns a non-empty string ≤ 500 chars.

- [ ] **Step 1: Create the failing test file with this exact content**

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  state: {
    data: null as { value: string | null } | null,
    error: null as unknown,
    throws: false,
    fromTable: "",
    selectedKey: "",
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (h.state.throws) throw new Error("service role unavailable");
    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.eq = (column: string, value: string) => {
      h.state.selectedKey = value;
      return query;
    };
    query.maybeSingle = async () => ({ data: h.state.data, error: h.state.error });
    return {
      from: (table: string) => {
        h.state.fromTable = table;
        return query;
      },
    };
  },
}));

import {
  DEFAULT_MAINTENANCE_MESSAGE,
  MAX_MAINTENANCE_MESSAGE_LENGTH,
  getMaintenanceMessage,
} from "./maintenance-message";

describe("getMaintenanceMessage", () => {
  beforeEach(() => {
    h.state.data = null;
    h.state.error = null;
    h.state.throws = false;
    h.state.fromTable = "";
    h.state.selectedKey = "";
  });

  it("reads the maintenance_message key from AppSetting", async () => {
    await getMaintenanceMessage();

    expect(h.state.fromTable).toBe("AppSetting");
    expect(h.state.selectedKey).toBe("maintenance_message");
  });

  it("returns the stored message trimmed", async () => {
    h.state.data = { value: "  Back at 6pm IST.  " };

    await expect(getMaintenanceMessage()).resolves.toBe("Back at 6pm IST.");
  });

  it("collapses internal whitespace into one line", async () => {
    h.state.data = { value: "Back at 6pm.\n\nThanks   for waiting." };

    await expect(getMaintenanceMessage()).resolves.toBe("Back at 6pm. Thanks for waiting.");
  });

  it("caps the message at the admin's 500-character limit", async () => {
    h.state.data = { value: "x".repeat(900) };

    const message = await getMaintenanceMessage();

    expect(message).toHaveLength(MAX_MAINTENANCE_MESSAGE_LENGTH);
  });

  it("falls back when the stored value is empty", async () => {
    h.state.data = { value: "" };

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the stored value is whitespace only", async () => {
    h.state.data = { value: "   \n\t " };

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the row is missing", async () => {
    h.state.data = null;

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the query reports an error", async () => {
    h.state.error = { message: "permission denied for table AppSetting" };

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("falls back when the client cannot be constructed", async () => {
    h.state.throws = true;

    await expect(getMaintenanceMessage()).resolves.toBe(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("keeps non-Latin text and emoji verbatim", async () => {
    h.state.data = { value: "अभी रखरखाव चल रहा है 🛠️" };

    await expect(getMaintenanceMessage()).resolves.toBe("अभी रखरखाव चल रहा है 🛠️");
  });

  it("exposes the current fallback copy verbatim", () => {
    expect(DEFAULT_MAINTENANCE_MESSAGE).toBe(
      "We are making improvements. Please try again in a little while  -  your videos and saves are safe."
    );
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

```powershell
npx vitest run src/lib/maintenance-message.test.ts
```

Expected: FAIL — `Failed to resolve import "./maintenance-message"`. That is the correct failure: the module does not exist yet.

---

### Task 2: Implement the reader

**Files:**
- Create: `src/lib/maintenance-message.ts`
- Test: `src/lib/maintenance-message.test.ts`

**Interfaces:**
- Consumes: `createAdminClient` from `@/lib/supabase/admin`; `AppSetting` row type `{ value: string }` (`src/types/database.types.ts:143-156`).
- Produces: the three exports declared in Task 1; no other module may import anything else from this file.

- [ ] **Step 1: Create the module with this exact content**

```ts
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const DEFAULT_MAINTENANCE_MESSAGE =
  "We are making improvements. Please try again in a little while  -  your videos and saves are safe.";

export const MAX_MAINTENANCE_MESSAGE_LENGTH = 500;

function normalize(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const collapsed = value.replace(/\s+/g, " ").trim();
  if (!collapsed) return null;
  return collapsed.slice(0, MAX_MAINTENANCE_MESSAGE_LENGTH);
}

export async function getMaintenanceMessage(): Promise<string> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("AppSetting")
      .select("value")
      .eq("key", "maintenance_message")
      .maybeSingle();

    if (error) return DEFAULT_MAINTENANCE_MESSAGE;
    return normalize(data?.value) ?? DEFAULT_MAINTENANCE_MESSAGE;
  } catch {
    return DEFAULT_MAINTENANCE_MESSAGE;
  }
}
```

- [ ] **Step 2: Run the reader test**

```powershell
npx vitest run src/lib/maintenance-message.test.ts
```

Expected: `11 passed` (11 `it()` blocks — the file above has eleven, not twelve).

---

### Task 3: Pin the page contract with a failing page test

**Files:**
- Create: `src/app/maintenance/page.test.tsx`
- Read-only: `src/app/maintenance/page.tsx`

**Interfaces:**
- Consumes: `MaintenancePage` default export (`() => Promise<JSX.Element>` after Task 4) and `dynamic` named export; mocked `getMaintenanceMessage`.
- Produces: the contract for Task 4 — configured text rendered, markup inert, `dynamic === "force-dynamic"`.

- [ ] **Step 1: Create the test file with this exact content**

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  state: { message: "Back at 6pm IST." },
}));

vi.mock("@/lib/maintenance-message", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/maintenance-message")>();
  return { ...actual, getMaintenanceMessage: async () => h.state.message };
});

import MaintenancePage, { dynamic } from "./page";

describe("/maintenance", () => {
  beforeEach(() => {
    h.state.message = "Back at 6pm IST.";
  });

  it("renders the configured message", async () => {
    render(await MaintenancePage());

    expect(screen.getByText("Back at 6pm IST.")).toBeInTheDocument();
  });

  it("renders injected markup as text and creates no elements", async () => {
    h.state.message = '<img src=x onerror="alert(1)">';

    const { container } = render(await MaintenancePage());

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText('<img src=x onerror="alert(1)">')).toBeInTheDocument();
  });

  it("opts out of static prerendering so the copy is read per request", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("keeps the maintenance heading and both recovery links", async () => {
    render(await MaintenancePage());

    expect(screen.getByRole("heading", { name: "Getnayi is under maintenance" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/feed");
    expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute("href", "/");
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

```powershell
npx vitest run src/app/maintenance/page.test.tsx
```

Expected: FAIL.
- `renders the configured message` fails because the page renders fixed copy, not the mocked string.
- `renders injected markup as text` fails for the same reason (`getByText` finds nothing).
- `opts out of static prerendering` fails because `dynamic` is not exported.
- `keeps the maintenance heading...` may already pass; it pins what must not change.

---

### Task 4: Wire the page to the reader

**Files:**
- Modify: `src/app/maintenance/page.tsx:1-25`
- Test: `src/app/maintenance/page.test.tsx`

**Interfaces:**
- Consumes: `getMaintenanceMessage` from `@/lib/maintenance-message`.
- Produces: `export const dynamic = "force-dynamic"`, `export const revalidate = 0`, and `export default async function MaintenancePage()`.

- [ ] **Step 1: Add the import and route-segment config**

At the top of `src/app/maintenance/page.tsx`, after `import { colors } from "@/design-system";`, add:

```ts
import { getMaintenanceMessage } from "@/lib/maintenance-message";

// The middleware rewrites live traffic here while maintenance mode is on. A
// static page would freeze the operator's message at build time, so this must
// be rendered per request.
export const dynamic = "force-dynamic";
export const revalidate = 0;
```

- [ ] **Step 2: Make the component async and read the message**

Replace:

```tsx
export default function MaintenancePage() {
  return (
```

with:

```tsx
export default async function MaintenancePage() {
  const message = await getMaintenanceMessage();

  return (
```

- [ ] **Step 3: Render the message as text**

Replace the fixed paragraph:

```tsx
        <p style={{ margin: 0, maxWidth: 320, fontSize: 15, lineHeight: 1.6, color: "rgba(255,255,255,.72)" }}>
          We are making improvements. Please try again in a little while  -  your videos and saves are safe.
        </p>
```

with:

```tsx
        <p style={{ margin: 0, maxWidth: 320, fontSize: 15, lineHeight: 1.6, color: "rgba(255,255,255,.72)" }}>
          {message}
        </p>
```

Do not touch the heading, links, footer line, metadata, or styles.

- [ ] **Step 4: Run the page test**

```powershell
npx vitest run src/app/maintenance/page.test.tsx
```

Expected: `4 passed`.

- [ ] **Step 5: Run both new test files together**

```powershell
npx vitest run src/lib/maintenance-message.test.ts src/app/maintenance/page.test.tsx
```

Expected: `15 passed` (11 reader + 4 page).

---

### Task 5: Prove the change end to end and run the gate

**Files:**
- Read-only: all of the above.

- [ ] **Step 1: Typecheck and lint the main app**

```powershell
npm run typecheck
npm run lint
```

Expected: both exit 0.

- [ ] **Step 2: Run the structural gates**

```powershell
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
```

Expected: all exit 0. (`verify:illustrations` matters because this page uses a Lucide `<Wrench>`; Lucide is explicitly allowed.)

- [ ] **Step 3: Run the visual suite**

```powershell
npm run test:visual
```

Expected: PASS with zero updated snapshots. `/maintenance` is not in `visual/`, so the fallback copy is not covered there; the new page test covers it instead. If any snapshot differs, treat it as a regression and fix the code — do not update baselines.

- [ ] **Step 4: Verify the live behavior against a dev server**

```powershell
npm run dev
```

In a second shell, with the service-role env set in `.env.local`:

```powershell
# 1. Read the current stored value
node -e "const{createClient}=require('@supabase/supabase-js');const c=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);c.from('AppSetting').select('value').eq('key','maintenance_message').maybeSingle().then(r=>console.log(r.data,r.error))"
```

Then open `http://localhost:3000/maintenance` and confirm the page body matches the stored value (or the fallback sentence when the value is empty). Do not enable maintenance mode in production to test this; direct navigation is sufficient because `/maintenance` is an ordinary route.

- [ ] **Step 5: Record the observed result in the hand-off note**

State the stored value you saw, the rendered text you saw, and whether the fallback was exercised. If you could not read the setting, say so explicitly rather than claiming the configured path was verified.

- [ ] **Step 6: Commit (only after the user authorizes implementation)**

```powershell
git add src/lib/maintenance-message.ts src/lib/maintenance-message.test.ts src/app/maintenance/page.tsx src/app/maintenance/page.test.tsx
git commit -m "feat(maintenance): render the configured maintenance message"
```

The pre-commit hook must pass. Never use `--no-verify`.

---

## Self-Review

- **Spec coverage:** Stage 3's requirements — server-only helper with fallback, text rendering, force-dynamic, tests for fallback and render safety — map to Tasks 1–4.
- **Placeholder scan:** none.
- **Type consistency:** `getMaintenanceMessage` is declared in Task 1 and implemented identically in Task 2; the page mock in Task 3 returns a `Promise<string>` matching it; `MAX_MAINTENANCE_MESSAGE_LENGTH` matches the admin route's 500-character slice.
- **Review Focus:** every listed input class has a test — configured value, empty, whitespace, missing row, query error, thrown client, markup, over-length, non-Latin/emoji, and per-request rendering (`dynamic`).
