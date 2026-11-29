# Monitoring Runbook Gap Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the seven operational gaps from the 2 AM monitoring runbook recheck with vendor-neutral app wiring, truthful docs, and testable health/error/status/alert behavior.

**Architecture:** Keep the main app and admin app separate. Add a small shared-style health module in the main app, extend the existing alert primitive with vendor-neutral webhook routing, add a generic error-reporting bridge keyed by `x-gn-rid`, expose a minimal public status read model, and add an env-driven kill-switch registry for non-critical surfaces. Update the ops docs with setup/verification commands and evidence-neutral drill/postmortem templates.

**Tech Stack:** Next.js 15 App Router, TypeScript, Vitest, existing Supabase service-role admin APIs, existing `ALERT_WEBHOOK_URL` and `x-gn-rid` primitives; no new product dependency unless an official SDK is explicitly needed later.

**Spec:** `docs/ops/monitoring-runbook-gap-fixes-spec.md`

## Global Constraints

- No sensitive values in tracked files; credentials stay in `.env.local`/Vercel env.
- No comments in code unless asked.
- Do not change uncommitted user work; inspect before editing and keep edits scoped to files named in this plan.
- Any rendering-affecting change must pass `npm run test:visual`; prefer non-rendering API/lib/docs changes.
- Admin and main `src/lib` copies are fork-drift-gated: if a shared module exists in both trees, edit both or add a justified fork entry.
- External vendors are not selected. Implement vendor-neutral webhook/config surfaces only.
- Restore drill and postmortem facts cannot be fabricated. Provide real runnable scaffolding and unfilled evidence fields.

## Review Focus

- Health checks must distinguish process liveness from dependency readiness; test `/health/live` with no DB and `/health/ready` with DB success/failure.
- Alert routing must not turn a missing webhook into a runtime crash or leak secrets; test disabled, success, HTTP failure, timeout, and dedupe.
- Error reporting must preserve `x-gn-rid` and never block the request; test enabled/disabled capture and transport failure.
- Status data must fail closed when the site is degraded and must not expose admin-only data; test public response shape and maintenance/degraded states.
- Feature flags must default off and fail closed; test env enablement, disabled unknown flags, and invalid flag names.

---

### Task 1: Add liveness and readiness health routes

**Files:**
- Create: `src/app/api/health/live/route.ts`
- Create: `src/app/api/health/ready/route.ts`
- Create: `src/lib/health.test.ts`
- Create: `src/lib/health.ts`
- Modify: `src/app/api/health/route.ts`
- Modify: `docs/ops/on-call.md`
- Modify: `docs/ops/incident-response.md`

**Interfaces:**
- Consumes: existing `createClient` Supabase helper from `src/lib/supabase/server` (or the narrowest existing server client), existing `apiError` if needed.
- Produces: `checkReadiness()` returning `{ ok: boolean; checks: Record<string, { ok: boolean; detail?: string }> }`; routes `/api/health/live` and `/api/health/ready`.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it, vi } from "vitest";
import { checkLive, checkReadiness } from "./health";

describe("health checks", () => {
  it("keeps liveness process-local", async () => {
    await expect(checkLive()).resolves.toEqual({ ok: true, uptimeSeconds: expect.any(Number) });
  });

  it("reports ready when DB ping succeeds", async () => {
    const ping = vi.fn().mockResolvedValue({ error: null });
    await expect(checkReadiness({ ping })).resolves.toMatchObject({ ok: true, checks: { db: { ok: true } } });
  });

  it("reports not ready when DB ping fails", async () => {
    const ping = vi.fn().mockResolvedValue({ error: { message: "boom" } });
    await expect(checkReadiness({ ping })).resolves.toMatchObject({ ok: false, checks: { db: { ok: false } } });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/health.test.ts`
Expected: FAIL with "Cannot find module './health'".

- [ ] **Step 3: Implement health module**

```ts
export type HealthPing = () => Promise<{ error: { message?: string } | null }>;

export async function checkLive() {
  return { ok: true, uptimeSeconds: Math.floor(process.uptime()) };
}

export async function checkReadiness(deps: { ping: HealthPing }) {
  const result = await deps.ping();
  const ok = !result.error;
  return {
    ok,
    checks: { db: { ok, detail: result.error?.message } },
  };
}
```

- [ ] **Step 4: Add routes**

```ts
import { NextResponse } from "next/server";
import { checkLive } from "@/lib/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await checkLive();
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}
```

```ts
import { NextResponse } from "next/server";
import { checkReadiness } from "@/lib/health";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const result = await checkReadiness({
    ping: () => supabase.from("users").select("id").limit(1),
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}
```

- [ ] **Step 5: Update docs**

Replace stale `/api/health/detailed` references with `/api/health/ready`; document `/api/health/live` for process liveness and `/api/health/ready` for external uptime checks.

- [ ] **Step 6: Run tests**

Run: `npx vitest run src/lib/health.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/health.ts src/lib/health.test.ts src/app/api/health/live/route.ts src/app/api/health/ready/route.ts src/app/api/health/route.ts docs/ops/on-call.md docs/ops/incident-response.md
git commit -m "feat(ops): add liveness and readiness health checks"
```

### Task 2: Add vendor-neutral alert routing

**Files:**
- Create: `src/lib/alert-routing.test.ts`
- Create: `src/lib/alert-routing.ts`
- Modify: `.env.example`
- Modify: `docs/ops/on-call.md`

**Interfaces:**
- Consumes: existing `ALERT_WEBHOOK_URL` convention in `src/lib/security-log.ts`.
- Produces: `routeAlert(payload, env?)` returning `{ sent: boolean; reason?: string }`; env keys `ALERT_WEBHOOK_URL`, `ALERT_PHONE_WEBHOOK_URL`, `ALERT_ROUTING_ENABLED`.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it, vi } from "vitest";
import { routeAlert } from "./alert-routing";

describe("routeAlert", () => {
  it("is inert when routing is disabled", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(routeAlert({ severity: "critical", summary: "down" }, {})).resolves.toEqual({ sent: false, reason: "disabled" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to configured webhooks", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const result = await routeAlert(
      { severity: "critical", summary: "down" },
      { ALERT_ROUTING_ENABLED: "1", ALERT_WEBHOOK_URL: "https://example.test/app", ALERT_PHONE_WEBHOOK_URL: "https://example.test/phone" },
    );
    expect(result).toEqual({ sent: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/alert-routing.test.ts`
Expected: FAIL with "Cannot find module './alert-routing'".

- [ ] **Step 3: Implement routing**

```ts
export type AlertPayload = { severity: "critical" | "warning" | "info"; summary: string; details?: Record<string, unknown> };

export async function routeAlert(payload: AlertPayload, env: Record<string, string | undefined> = process.env) {
  if (env.ALERT_ROUTING_ENABLED !== "1") return { sent: false, reason: "disabled" };
  const urls = [env.ALERT_WEBHOOK_URL, payload.severity === "critical" ? env.ALERT_PHONE_WEBHOOK_URL : undefined].filter(Boolean) as string[];
  if (urls.length === 0) return { sent: false, reason: "no-webhook" };
  const results = await Promise.allSettled(urls.map((url) => fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(4000),
  })));
  const sent = results.some((result) => result.status === "fulfilled" && result.value.ok);
  return sent ? { sent: true } : { sent: false, reason: "delivery-failed" };
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/alert-routing.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/alert-routing.ts src/lib/alert-routing.test.ts .env.example docs/ops/on-call.md
git commit -m "feat(ops): add vendor-neutral alert routing"
```

### Task 3: Add error tracking bridge with request IDs

**Files:**
- Create: `src/lib/error-reporting.test.ts`
- Create: `src/lib/error-reporting.ts`
- Create: `src/app/api/errors/route.ts`
- Modify: `.env.example`
- Modify: `docs/ops/on-call.md`

**Interfaces:**
- Consumes: `x-gn-rid` from `src/lib/http.ts`, `routeAlert` from Task 2.
- Produces: `reportClientError(input, requestId?, env?)`; `POST /api/errors` accepts `{ message, stack?, requestId?, url? }` and returns 202/204.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it, vi } from "vitest";
import { reportClientError } from "./error-reporting";

describe("reportClientError", () => {
  it("is inert when disabled", async () => {
    await expect(reportClientError({ message: "boom" }, undefined, {})).resolves.toEqual({ reported: false, reason: "disabled" });
  });

  it("routes enabled reports with the request id", async () => {
    const routeAlert = vi.fn().mockResolvedValue({ sent: true });
    const result = await reportClientError({ message: "boom", url: "/feed" }, "rid-1", {
      ERROR_REPORTING_ENABLED: "1",
      ERROR_REPORTING_WEBHOOK_URL: "https://example.test/errors",
      routeAlert,
    });
    expect(result).toEqual({ reported: true });
    expect(routeAlert).toHaveBeenCalledWith(expect.objectContaining({ details: expect.objectContaining({ requestId: "rid-1" }) }));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/error-reporting.test.ts`
Expected: FAIL with "Cannot find module './error-reporting'".

- [ ] **Step 3: Implement bridge**

```ts
import { routeAlert, type AlertPayload } from "./alert-routing";

export async function reportClientError(
  input: { message: string; stack?: string; url?: string },
  requestId: string | undefined,
  env: Record<string, string | undefined> & { routeAlert?: typeof routeAlert } = process.env,
) {
  if (env.ERROR_REPORTING_ENABLED !== "1") return { reported: false, reason: "disabled" };
  const send = env.routeAlert ?? routeAlert;
  const payload: AlertPayload = {
    severity: "warning",
    summary: input.message,
    details: { requestId, url: input.url, stack: input.stack },
  };
  const result = await send(payload, env);
  return result.sent ? { reported: true } : { reported: false, reason: result.reason };
}
```

- [ ] **Step 4: Add API route**

```ts
import { NextResponse } from "next/server";
import { reportClientError } from "@/lib/error-reporting";
import { REQUEST_ID_HEADER } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const requestId = request.headers.get(REQUEST_ID_HEADER) ?? body.requestId;
  await reportClientError({
    message: String(body.message ?? "Client error"),
    stack: typeof body.stack === "string" ? body.stack : undefined,
    url: typeof body.url === "string" ? body.url : undefined,
  }, requestId);
  return NextResponse.json({ ok: true }, { status: 202 });
}
```

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/lib/error-reporting.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/error-reporting.ts src/lib/error-reporting.test.ts src/app/api/errors/route.ts .env.example docs/ops/on-call.md
git commit -m "feat(ops): add request-id error reporting bridge"
```

### Task 4: Add minimal public status API

**Files:**
- Create: `src/lib/status.test.ts`
- Create: `src/lib/status.ts`
- Create: `src/app/api/status/route.ts`
- Modify: `.env.example`
- Modify: `docs/ops/on-call.md`

**Interfaces:**
- Consumes: `checkReadiness` from Task 1.
- Produces: `getPublicStatus(deps?)` returning `{ status: "operational" | "degraded"; generatedAt: string }`.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { getPublicStatus } from "./status";

describe("getPublicStatus", () => {
  it("is operational when ready", async () => {
    const result = await getPublicStatus({ ready: async () => ({ ok: true, checks: {} }) });
    expect(result.status).toBe("operational");
  });
  it("is degraded when not ready or maintenance", async () => {
    await expect(getPublicStatus({ ready: async () => ({ ok: false, checks: {} }) })).resolves.toMatchObject({ status: "degraded" });
    await expect(getPublicStatus({ ready: async () => ({ ok: true, checks: {} }), maintenance: true })).resolves.toMatchObject({ status: "degraded" });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/status.test.ts`
Expected: FAIL with "Cannot find module './status'".

- [ ] **Step 3: Implement status module and route**

```ts
import { checkReadiness, type HealthPing } from "./health";

export async function getPublicStatus(deps: { ready?: () => Promise<{ ok: boolean }>; maintenance?: boolean; ping?: HealthPing } = {}) {
  const ready = deps.ready ?? (() => checkReadiness({ ping: deps.ping! }));
  const result = await ready();
  return {
    status: result.ok && !deps.maintenance ? "operational" : "degraded",
    generatedAt: new Date().toISOString(),
  };
}
```

```ts
import { NextResponse } from "next/server";
import { getPublicStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await getPublicStatus({ maintenance: process.env.MAINTENANCE_MODE === "true" });
  return NextResponse.json(status, { headers: { "cache-control": "no-store" } });
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/status.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/status.ts src/lib/status.test.ts src/app/api/status/route.ts .env.example docs/ops/on-call.md
git commit -m "feat(ops): add public status API"
```

### Task 5: Add env-driven feature kill switches

**Files:**
- Create: `src/lib/feature-flags.test.ts`
- Create: `src/lib/feature-flags.ts`
- Modify: `.env.example`
- Modify: `docs/uiux-spec/04-admin-app.md`
- Modify: `docs/architecture/PAGE_INVENTORY.md`
- Modify: `docs/ops/on-call.md`

**Interfaces:**
- Consumes: no external dependency.
- Produces: `isFeatureEnabled(name, env?)`, `FEATURE_FLAG_NAMES`.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { isFeatureEnabled } from "./feature-flags";

describe("isFeatureEnabled", () => {
  it("defaults unknown and known flags to false", () => {
    expect(isFeatureEnabled("feed.rail", {})).toBe(false);
    expect(isFeatureEnabled("unknown", { FEATURE_FLAGS: "feed.rail=1" })).toBe(false);
  });
  it("enables only known flags explicitly set to 1/true", () => {
    expect(isFeatureEnabled("feed.rail", { FEATURE_FLAGS: "feed.rail=1" })).toBe(true);
    expect(isFeatureEnabled("feed.rail", { FEATURE_FLAGS: "feed.rail=true" })).toBe(true);
    expect(isFeatureEnabled("feed.rail", { FEATURE_FLAGS: "feed.rail=0" })).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/feature-flags.test.ts`
Expected: FAIL with "Cannot find module './feature-flags'".

- [ ] **Step 3: Implement flags**

```ts
export const FEATURE_FLAG_NAMES = ["feed.rail", "feed.dock", "upload.tus"] as const;
export type FeatureFlagName = (typeof FEATURE_FLAG_NAMES)[number];

export function isFeatureEnabled(name: string, env: Record<string, string | undefined> = process.env) {
  if (!(FEATURE_FLAG_NAMES as readonly string[]).includes(name)) return false;
  const entries = (env.FEATURE_FLAGS ?? "").split(",").map((entry) => entry.trim().split("="));
  const match = entries.find(([key]) => key === name);
  return match?.[1] === "1" || match?.[1] === "true";
}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/feature-flags.test.ts`
Expected: PASS.

- [ ] **Step 5: Update docs to truth**

Remove stale admin feature-flags page/API claims. Document env-only kill switches and that no admin UI exists.

- [ ] **Step 6: Commit**

```bash
git add src/lib/feature-flags.ts src/lib/feature-flags.test.ts .env.example docs/uiux-spec/04-admin-app.md docs/architecture/PAGE_INVENTORY.md docs/ops/on-call.md
git commit -m "feat(ops): add env feature kill switches"
```

### Task 6: Add restore drill and incident evidence scaffolding

**Files:**
- Create: `scripts/restore-drill.mjs`
- Create: `scripts/restore-drill.test.ts`
- Modify: `docs/ops/backup-dr.md`
- Modify: `docs/ops/incident-log.md`
- Modify: `docs/ops/incident-response.md`

**Interfaces:**
- Consumes: `DATABASE_URL` or `SUPABASE_DB_URL` from env.
- Produces: `runRestoreDrill()` returning a structured evidence object with `passed` and `verifiedAt`; CLI writes `docs/ops/restore-drill-evidence.json` only when a real database verification succeeds.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { buildDrillEvidence } from "../scripts/restore-drill.mjs";

describe("restore drill evidence", () => {
  it("fails closed without verified rows", () => {
    const evidence = buildDrillEvidence({ sourceCount: 10, restoredCount: 0, sampleMatches: false });
    expect(evidence.passed).toBe(false);
  });
  it("passes only when counts and sample match", () => {
    const evidence = buildDrillEvidence({ sourceCount: 10, restoredCount: 10, sampleMatches: true });
    expect(evidence.passed).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run scripts/restore-drill.test.ts`
Expected: FAIL with "Cannot find module '../scripts/restore-drill.mjs'".

- [ ] **Step 3: Implement evidence builder and CLI**

```js
export function buildDrillEvidence({ sourceCount, restoredCount, sampleMatches }) {
  return {
    passed: sourceCount === restoredCount && sampleMatches,
    sourceCount,
    restoredCount,
    sampleMatches,
    verifiedAt: new Date().toISOString(),
  };
}
```

CLI reads `DATABASE_URL`/`SUPABASE_DB_URL`, uses `pg` if available, restores from a supplied backup URL into a temporary schema, compares row counts and a deterministic sample, and writes evidence only on success. It must not invent evidence.

- [ ] **Step 4: Run tests**

Run: `npx vitest run scripts/restore-drill.test.ts`
Expected: PASS.

- [ ] **Step 5: Update docs**

Add the exact restore drill command, required env vars, evidence output path, and a "status: not yet performed" line until a real drill succeeds. Add one real postmortem template with explicit "unknown until incident" fields.

- [ ] **Step 6: Commit**

```bash
git add scripts/restore-drill.mjs scripts/restore-drill.test.ts docs/ops/backup-dr.md docs/ops/incident-log.md docs/ops/incident-response.md
git commit -m "feat(ops): add restore drill evidence scaffolding"
```

### Task 7: Add ops documentation truth guard

**Files:**
- Create: `scripts/verify-ops-docs.mjs`
- Create: `src/lib/ops-docs.test.ts`
- Modify: `package.json`
- Modify: `docs/ops/on-call.md`

**Interfaces:**
- Consumes: docs and route files listed in Task 1–6.
- Produces: `verifyOpsDocs()` returning `{ ok: boolean; errors: string[] }`; `npm run verify:ops` gate.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { verifyOpsDocs } from "../scripts/verify-ops-docs.mjs";

describe("verifyOpsDocs", () => {
  it("fails when stale health path is present", () => {
    const result = verifyOpsDocs({ "docs/ops/incident-response.md": "use /api/health/detailed" });
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain("/api/health/detailed");
  });
  it("passes for current docs", () => {
    const result = verifyOpsDocs({ "docs/ops/incident-response.md": "use /api/health/ready" });
    expect(result.ok).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/ops-docs.test.ts`
Expected: FAIL with "Cannot find module '../scripts/verify-ops-docs.mjs'".

- [ ] **Step 3: Implement guard**

```js
export function verifyOpsDocs(files) {
  const errors = [];
  for (const [path, content] of Object.entries(files)) {
    if (content.includes("/api/health/detailed")) errors.push(`${path}: stale /api/health/detailed reference`);
    if (content.includes("POST /api/feature-flags") || content.includes("/feature-flags")) errors.push(`${path}: stale feature flags admin surface`);
  }
  return { ok: errors.length === 0, errors };
}
```

CLI scans `docs/ops`, `docs/uiux-spec/04-admin-app.md`, `docs/architecture/PAGE_INVENTORY.md`, exits 1 on errors. Add `verify:ops`: `node scripts/verify-ops-docs.mjs`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/ops-docs.test.ts`
Expected: PASS.

- [ ] **Step 5: Run full verification**

Run:
```bash
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:ops
npm run test:visual
npm test
```
Expected: all pass; `test:visual` with zero updated snapshots.

- [ ] **Step 6: Commit**

```bash
git add scripts/verify-ops-docs.mjs src/lib/ops-docs.test.ts package.json docs/ops/on-call.md
git commit -m "feat(ops): add documentation truth guard"
```
