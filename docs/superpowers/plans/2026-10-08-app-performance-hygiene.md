# SP2 — App Performance & Hygiene Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate the measured causes of the reported 15–30s loads/freezes app-wide (local dev cache corruption, blocking-dialog dead-ends, per-mount request storms, production 500s/hydration errors), wire every dead control, fix every logged bug, and land it all behind the full completion gate with a single push.

**Architecture:** Evidence-first campaign: every fix maps to an ID in the master ledger (`.superpowers/sdd/2026-10-08-perf-hygiene/progress.md` — ground truth, read FIRST). Fixes cluster by file-ownership into 7 waves; subagents own disjoint file sets per wave (2–3 concurrent, RPM-aware), the controller is the only ledger writer and re-verifies each closure. DB changes are additive-only, hand-authored migrations applied via the safe runner (one logged exception: the JWT-leak scrub).

**Tech Stack:** Next.js 15.5.26 (App Router, `force-dynamic` everywhere — never add `force-static`), TypeScript, Tailwind, Supabase (PostgREST RPCs + RLS), Upstash rate limiting, vitest (`npm run test`), Playwright (`test:e2e`, `test:visual`), Next.js 16 proxy in `apps/admin`.

**Spec:** `docs/superpowers/specs/2026-10-08-app-performance-hygiene-design.md` (clusters A–H) — the plan argues from the spec; executors read both.

## Global Constraints (verbatim from the spec — every task implicitly obeys these)

1. Never cite Bunny CDN as a performance cause; no video-pipeline work (subscription lapsed — upload fails fast, by design).
2. Conservative refactor only: zero-referenced code may be removed; verbose logic compressed only when the result is identical; readability over line count.
3. No severity skipping: every ledger ID ends `FIXED(evidence)` or `WAIVED(reason)` — updated by the controller only.
4. Evidence only: claims cite file:line, probe output, or SQL. UNCERTAIN findings are verified before fixing.
5. Phase-1 rules: no checkout/cart/payments (external links only); tokens only (no raw hex); no custom illustrations; server components by default; no comments in code unless asked.
6. Prod DB: additive-only via safe runner (SQL editor/MCP). ONE logged exception: `user_agreement_acceptances` JWT scrub (UPDATE of 2 columns, deletes nothing, no schema change).
7. Consent gating semantics unchanged: `consent-gate.ts` logic, blocking behavior, and PUM/PreferencesDialog deferral are exactly as-is (spec §2, ledger Decision CTRL-FLOW-001). Fixes may add error/retry/offline states INSIDE the blocking overlay only.
8. `export const dynamic = "force-dynamic"` stays in `src/app/layout.tsx` (CSP nonce requirement, layout.tsx:22-29). No `force-static` anywhere.
9. FONT INVARIANT: `next/font/google` import + `html className geistSans.variable` + `typography.fontFamily.sans[0]==var(--font-geist-sans)` — removing `Geist_Mono` does NOT touch this (only `geistSans` is pinned).
10. Responsive system: breakpoints 768/1024 only; two desktop measures (960px/720px); never reintroduce 1120px/5-col grids.
11. Commits: explicit paths only, conventional style (`fix(sp2): …`, `perf(sp2): …`, `refactor(sp2): …`, `db(sp2): …`), commit per green fix/cluster. Probe `*.tmp.mjs` files are NEVER staged. ONE `git push` at the very end (Task 26).
12. Concurrency: max 2–3 subagents per wave; each reads the ledger first; each edits only files assigned to it; reports evidence back; never writes the ledger.
13. Visual gate: `npm run test:visual` must pass with ZERO updated baselines (`test:visual:update` is forbidden this campaign).
14. Secrets: `docs/security/GITHUB-PUSH-GUIDELINES.md` read before staging; no `.env*`, no keys, no credentials in any commit or doc.
15. Local dev/build: OneDrive repo `.next` is junctioned out-of-tree after Task 1 (script no-ops elsewhere); release build runs in the temp copy (`C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`).

## Review Focus (failure modes no single task's checks fully exercise)

1. **Middleware parallelization (Task 6, PERF-UI-004) must never let a request proceed before maintenance + rate-limit resolve.** Expected: all three rounds fully awaited before the response, ordering of the rate-limit decision preserved. Pin: Task 6 step includes a forced rate-limit request check (loop a limited endpoint past its cap → expect 429, not passthrough).
2. **AppBoot FlowState prop (Task 6, PERF-UI-003) must not weaken flow enforcement.** Expected: identical enforcement on document load (prop present) AND when the prop is absent/stale (fallback fetch still runs `getFlowState`). Pin: Task 6 probe step asserts `/api/flow/state` count = 0 with prop present, = 1 on fallback, and an authenticated request to a gated route still redirects when flow demands it.
3. **Legal migration (Task 17) must leave ZERO JWT-bearing rows and must not break acceptance.** Expected: post-apply, `count(*) WHERE ip_address LIKE '{%'` = 0 and a live accept round-trip (probe user) returns 200. Pin: Task 17 validation queries + post-apply probe.
4. **Alerts migration + routes (Task 16) must match the existing client contract exactly.** Expected: GET returns `{alerts:[{id,productLink,alertType,createdAt,…}]}`-shaped rows per `AlertsClient.tsx:13,27,54,127`; POST body per `ProductCta.tsx:59-62`; duplicate POST → 200 (not 500). Pin: Task 16 live round-trip with disposable account.
5. **Consent dialogs (Task 5) must behave byte-identically on the happy path.** Expected: PreferencesDialog still blocks until accept; PUM still defers/supersedes; only NEW states are failure/offline inside PUM. Pin: `npm run test` (PreferencesDialog.test.tsx + consent e2e) + `test:visual` zero-diff.
6. **Feed rendering changes (Tasks 11–13) must be pixel-identical at all three breakpoints.** Expected: virtualization/windowing changes what mounts, never what is visible. Pin: `test:visual` zero-diff + feed interaction probe (scroll/like/share/product dock) after wave sync.

## Wave & file-ownership map (edit ONLY your assigned files)

| Wave | Task | Owner | Files (exclusive) | IDs |
|------|------|-------|-------------------|-----|
| 0 | 1 | controller | `scripts/ensure-next-cache.mjs`, `package.json`, `apps/admin/package.json`, AGENTS.md deploy note | CTRL-ENV-001/002/003 |
| 1 | 2 | agent A1 server-core | `src/lib/flow/server.ts`, `src/lib/entitlements.ts`, `src/app/api/feed/**`, `src/features/feed/loadFeed.ts`, `src/app/api/suggestions/route.ts`, `src/app/api/me/route.ts` | PERF-001, 005, 007, 009, 013 (code), 014 |
| 1 | 3 | agent A2 server-web | `src/app/api/events/**`, `src/lib/validation/events-validate.ts`, `src/app/api/legal/status/**`, `src/app/api/legal/consent/**`, `src/lib/supabase/actions.ts`, `src/app/api/billing/**`, `src/lib/account-purge.ts`, `src/lib/rate-limit.ts` (+ its consumers), `src/components/VitalsReporter.tsx`, `src/lib/vitals.ts`, `src/app/api/vitals/route.ts` | PERF-002, 003, 006, 008, 015, 017, 018, 004, CTRL-PERF-001 |
| 1 | 4 | agent A3 admin | `apps/admin/**` (session, counts, push-health, settings, layout) | PERF-010, 011, 012, 016, CTRL-BUG-003(admin) |
| 2 | 5 | agent B1 legal client | `src/providers/consent-provider.tsx`, `src/features/legal/PreferencesDialog.tsx`, `src/features/legal/PolicyUpdateManager.tsx`, `src/features/legal/consent-gate.ts` (read-only) | PERF-UI-001, 002, FLOW-001 |
| 2 | 6 | agent B2 chrome | `src/middleware.ts`, `src/lib/supabase/middleware.ts`, `src/components/flow/AppBoot.tsx`, `src/app/(main)/layout.tsx`, `src/lib/flow/**` (read-only except AppBoot contract) | PERF-UI-003, 004 |
| 2 | 7 | agent B3 unread/nav | `src/hooks/useUnreadCount.ts`, `src/components/navigation/**`, `src/components/pwa/AppBadge.tsx`, `src/app/(main)/layout.tsx` (provider slot), `src/providers/**` (new provider file) | PERF-UI-005, F-PERF-004, F-DEAD-003 |
| 3 | 8 | agent C1 settings | `src/app/(main)/settings/**`, `src/lib/account-paths.ts`, `src/lib/session.ts`, `src/lib/routes.ts`, `src/features/settings/MfaClient.tsx` | PERF-UI-006, 011, BUG-001, BUG-002, BUG-007, DEAD-002, REFACTOR-001, 002, CTRL-BUG-002/006 |
| 3 | 9 | agent C2 search/profile | `src/features/search/SearchNext.tsx`, `src/app/(main)/search/**`, `src/app/(main)/u/[username]/**` | PERF-UI-007, 008, BUG-005, FLOW-003 |
| 3 | 10 | agent C3 activity/misc | `src/app/(main)/activity/**`, `src/app/(main)/saved/**`, `src/app/api/notifications/route.ts`, `src/app/(main)/profile/followers/**`, `following/**`, `src/components/pwa/PullToRefresh.tsx`, `src/components/pwa/SplashScreen.tsx`, `src/store/app-store.tsx`, `src/components/ui/Toast.tsx` | BUG-003, 004, 006, 009, DEAD-001, FLOW-002, PERF-UI-009 |
| 4 | 11 | agent D1 feed chrome | `src/features/feednext/components/ProductDock.tsx`, `FeedDesktopSide.tsx`, `src/features/feednext/*` (geometry, interactions, FeedNextClient), `src/features/feed/useFeedRuntime.ts` **lines 1-270 only**, `FeedSnap.tsx` (shell edits only) | F-PERF-001, 002, 007, 008, F-BUG-001, 002, F-REFACTOR-001 |
| 4 | 12 | agent D2 video core | `src/features/feednext/components/VideoSurface.tsx`, `src/app/(main)/video/[id]/**` (player surfaces, VideoPlayerPageClient) | F-PERF-005, 006, F-FLOW-006 |
| 4 | 13 | agent D3 comments/deals/hashtag | `src/features/comments/**` or comment surfaces (CommentsClient/CommentsBody/useComments/CommentRow), `src/features/deals/**`, `src/app/(main)/deals/**`, `src/features/hashtags/**` (HashtagExploreNext), `src/features/feed/mappers.ts` | F-FLOW-002, 003, 004, F-BUG-003, 005, 006, F-DEAD-001, 002, 004, F-REFACTOR-002, PERF-UI-010 |
| 4 | 14 | agent D4 auth | `src/app/(auth)/login/**`, `signup/**`, `reset-password/**`, `src/lib/supabase/actions.ts` (read-only for redirect contracts) | F-BUG-004, F-FLOW-001, F-FLOW-005 |
| 5 | 15 | agent E feed realtime/virtualize | `src/features/feed/useFeedRuntime.ts` **lines 271-end only** (runs after Task 11 lands), `FeedSnap.tsx` (composition windowing) | F-PERF-003, F-PERF-009 |
| 6 | 16 | controller | `supabase/migrations/20261008…alerts…sql` + `src/app/api/alerts/route.ts` + `src/app/api/alerts/[id]/route.ts` | CTRL-BUG-001, PERF-019 |
| 6 | 17 | controller | `supabase/migrations/20261008…legal…sql` (function replace + one-time scrub) | CTRL-BUG-010 |
| 6 | 18 | controller | `supabase/migrations/20261008…perf-indexes…sql` (after live row-count verify) | PERF-013 (index), PERF-011 (index) |
| 6 | 19 | controller | `src/app/layout.tsx` (Geist_Mono removal) | CTRL-BUG-003 (main) |
| 6 | 20 | controller | investigations: logged-out 401, reticle CSP/boot noise, prefetch aborts, first-view transfer | CTRL-BUG-004, CTRL-BUG-007, CTRL-PERF-004, CTRL-PERF-005 |
| 7 | 21 | controller | probe suite + flow verification (incl. CTRL-BUG-009 retest) | G2/G6 evidence |
| 7 | 22 | controller | full completion gate | G7 |
| 7 | 23 | controller | ledger closure, AGENTS/DESIGN doc updates, probe cleanup, single push, post-push canary | G5 |

Wave 4 runs as two sub-waves: {11, 12, 13} first, then {14, 15} (5 tasks, max 3 concurrent). Task 11 owns `useFeedRuntime.ts` lines 1-270 (hydration + IO deps); Task 15 owns lines 271-end (realtime channels) — different sub-waves, so the file is never contended. Task 13 owns `DealsClient.tsx` incl. the PERF-UI-010 ticker. Agents edit only files in their row; the controller syncs the temp dev + runs gates per wave.

---

## Wave 0 — environment (controller, run FIRST: it makes every later local verification safe)

### Task 1: OneDrive `.next` junction remedy (CTRL-ENV-001/002/003)

**Files:**
- Create: `scripts/ensure-next-cache.mjs`
- Modify: `package.json` (add `predev`/`prebuild`), `apps/admin/package.json` (add `predev`/`prebuild`), `AGENTS.md` (one deploy-note line)

**Interfaces:**
- Consumes: nothing (zero-dep Node script).
- Produces: `npm run dev` / `npm run build` in the OneDrive repo automatically run `.next` through a NTFS junction to `%LOCALAPPDATA%\getnayi\next-cache\{root|admin}`; no-op on POSIX/non-OneDrive machines. Later tasks (21–23) rely on running dev/build from the repo dir safely.

- [ ] **Step 1: Write `scripts/ensure-next-cache.mjs`** (complete file):

```js
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

if (process.platform !== "win32") process.exit(0);

const cwd = process.cwd();
if (!cwd.includes("\\OneDrive\\")) process.exit(0);

const isAdmin = cwd.replace(/[\\/]+$/, "").endsWith(path.join("apps", "admin"));
const targets = isAdmin
  ? [{ dir: ".next", cache: path.join("admin") }]
  : [{ dir: ".next", cache: "root" }, { dir: path.join("apps", "admin", ".next"), cache: "admin" }];

const cacheBase = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "getnayi", "next-cache");

function healthCheck(abs) {
  if (!fs.existsSync(abs)) return true;
  const walk = (dir, depth) => {
    if (depth > 2) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith(".json")) {
        JSON.parse(fs.readFileSync(path.join(dir, e.name), "utf8"));
      } else if (e.isDirectory() && !e.name.startsWith(".")) {
        walk(path.join(dir, e.name), depth + 1);
      }
    }
  };
  try { walk(abs, 0); return true; } catch { return false; }
}

for (const t of targets) {
  const abs = path.resolve(cwd, t.dir);
  const cacheDir = path.join(cacheBase, t.cache);
  let stat = null;
  try { stat = fs.lstatSync(abs); } catch {}

  if (stat?.isSymbolicLink()) {
    try {
      fs.statSync(abs);
    } catch {
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.rmSync(abs, { recursive: true, force: true });
      execSync(`mklink /J "${abs}" "${cacheDir}"`);
      console.log(`[ensure-next-cache] repaired dangling junction ${t.dir} -> ${cacheDir}`);
    }
    continue;
  }

  if (stat?.isDirectory()) {
    let installed = false;
    for (let attempt = 0; attempt < 3 && !installed; attempt++) {
      try {
        if (fs.existsSync(cacheDir)) fs.rmSync(cacheDir, { recursive: true, force: true });
        fs.mkdirSync(path.dirname(cacheDir), { recursive: true });
        fs.renameSync(abs, cacheDir);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        execSync(`mklink /J "${abs}" "${cacheDir}"`);
        installed = true;
        console.log(`[ensure-next-cache] moved ${t.dir} -> ${cacheDir} + junction`);
      } catch (err) {
        if (attempt === 2) {
          console.warn(`[ensure-next-cache] ${t.dir} is locked (dev server running?) — will retry next run. Health check follows.`);
        } else {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }
    if (installed) continue;
    if (!healthCheck(abs)) {
      console.error(`[ensure-next-cache] CORRUPT build cache at ${abs} (unparseable JSON).\n  Stop the dev server, then:  Remove-Item -Recurse -Force "${abs}"\n  and re-run npm run dev.`);
      process.exit(1);
    }
    continue;
  }

  if (!stat && fs.existsSync(cacheDir)) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    execSync(`mklink /J "${abs}" "${cacheDir}"`);
    console.log(`[ensure-next-cache] created junction ${t.dir} -> ${cacheDir}`);
  }
}
process.exit(0);
```

**Amendment (rollout 2026-10-08, controller):** the shipped `scripts/ensure-next-cache.mjs` is v3, evolved from this sketch by two observed failures — (a) Node realpath-resolves the `.next` junction, so bare `require()` from build output walks up from %LOCALAPPDATA% and never reaches the repo `node_modules` (`Cannot find module 'react/jsx-runtime'`) → a `node_modules` back-link is required at the cache root; (b) `next dev` wipes `distDir\node_modules` at webpack-compiler creation (observed: link present at predev, gone at first request) → build output moved to `cacheDir\build` and the back-link placed at `cacheDir` (an ancestor, outside distDir). Layout: `.next` → `...\next-cache\{root|admin}\build`, back-link `...\next-cache\{root|admin}\node_modules`. Verified across two cold boots.

- [ ] **Step 2: Wire pre-hooks**

`package.json` scripts, insert before `"build"`:
```json
"predev": "node scripts/ensure-next-cache.mjs",
"prebuild": "node scripts/ensure-next-cache.mjs",
```
`apps/admin/package.json` scripts, insert before `"build"`:
```json
"predev": "node ../scripts/ensure-next-cache.mjs",
"prebuild": "node ../scripts/ensure-next-cache.mjs",
```

- [ ] **Step 3: Rollout against the user's running dev server**

Run (PowerShell): `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where CommandLine -like "*next*dev*" | Select ProcessId,CommandLine` — record the :3000 server PID; `Stop-Process -Id <pid> -Force`; then in repo root `node scripts/ensure-next-cache.mjs` (expect `moved .next -> … + junction`); verify: `(Get-Item .next).LinkType` prints `Junction`.

- [ ] **Step 4: Verify dev boots healthy through the junction**

Run: `npm run dev` (detached window, repo root, :3000). Expected: `predev` prints the junction line or silent no-op, then `GET /login` → 200, `GET /settings` → 200 warm (no `InvariantError`, no `text/plain` chunk 404s). Probe: `Invoke-WebRequest http://localhost:3000/login -UseBasicParsing | Select StatusCode` → 200.

- [ ] **Step 5: Verify no-op safety elsewhere**

Run in temp dev copy (`C:\Users\venug\AppData\Local\Temp\opencode\dev`): `node ../...` is not applicable — instead `node <repo>\scripts\ensure-next-cache.mjs` with cwd = temp dir → exits 0 silently (no `\OneDrive\` in path). Expected: no output, exit 0.

- [ ] **Step 6: AGENTS.md deploy-note line**

Append under `## Deploy notes`:
```
- OneDrive `.next` is junctioned to `%LOCALAPPDATA%\getnayi\next-cache` by `scripts/ensure-next-cache.mjs` (predev/prebuild, win32+OneDrive only). If `.next` is ever a real dir again, re-run the script with the dev server stopped; if it reports CORRUPT, `Remove-Item -Recurse -Force .next` and restart.
```

- [ ] **Step 7: Commit**

```bash
git add scripts/ensure-next-cache.mjs package.json apps/admin/package.json AGENTS.md
git commit -m "fix(sp2): junction .next out of OneDrive (predev health guard)"
```

---

## Wave 1 — server/API perf (3 concurrent agents)

**Wave gate (controller, after Tasks 2–4 report):** `npm run typecheck:all` → `npm run lint` → `npm run test` → sync temp dev (`robocopy <repo> <temp> /MIR /XD .next node_modules .git .superpowers`) → start :3001 → smoke `GET /api/feed`, `/api/me`, `/login`, admin `:3001/dashboard`-ish gated route (expect 401/404 not 500) → stop → ledger status updates → commit wave if uncommitted.

### Task 2: server-core perf (agent A1)

**Files:**
- Modify: `src/lib/flow/server.ts` (:93-300 getFlowState + :200-260 getRemainingVideoQuota), `src/lib/entitlements.ts` (:65-90), `src/app/api/feed/route.ts` (:1-40), `src/features/feed/loadFeed.ts` (:85-135), `src/app/api/suggestions/route.ts` (:1-80), `src/app/api/me/route.ts` (:1-90)

**Interfaces:**
- Consumes: Supabase RPCs `get_my_flow_state`, `get_my_mfa_state`, `hasCreatorCapability`, `get_my_following_ids` (migration `202609200006`); `getCurrentUser`/session helpers.
- Produces (signatures later tasks rely on): `getFlowState(pathname?)` return shape UNCHANGED; `getRemainingVideoQuota(subscription?: Subscription)` gains an optional first arg — **Task 8 (PERF-UI-006) will start passing its pre-fetched row**; `loadFeed` accepts a pre-resolved `viewer` (Task 2 owns both ends of that contract).

- [ ] **Step 1: PERF-001 — parallelize `getFlowState` (flow/server.ts:105-280)**

Read the function. Today: `auth` → `get_my_flow_state` → entitlements (`getSubscription` at :209) → `get_my_mfa_state` (:240) → `hasCreatorCapability` (:278), strictly sequential, each timeout-wrapped 5s. Restructure to: (1) auth round; (2) `Promise.all([flowRpc, mfaRpc, capabilityRpc])` + `Promise.all([entitlementsRpc…])` started in the SAME tick (capability needs only `role` — fetch role in the same query batch or pass `authUserId` if the RPC takes it; read `hasCreatorCapability`'s signature first and wire accordingly). Keep every existing timeout wrapper and keep the final assembled return object byte-identical (field order/content). Expected: rounds 5 → 3, degraded-DB worst case 25s → 15s.

- [ ] **Step 2: PERF-009 — stop re-resolving the subscription (entitlements.ts:73, flow/server.ts:208)**

Change `getRemainingVideoQuota` to `getRemainingVideoQuota(subscription?: Subscription)`: when the arg is supplied, skip the internal `getSubscription` call; when absent, behave exactly as today (back-compat for all existing callers — grep call sites before editing and pass the row where one is already in hand, e.g. inside `getFlowState`). No behavior change to quota math.

- [ ] **Step 3: PERF-005 — resolve viewer once in `/api/feed`**

`api/feed/route.ts:9` resolves the viewer; `loadFeed.ts:97` calls `getCurrentUser` again (2nd `getUser` + profile RPC via session.ts:30). Add an optional `viewer` param to `loadFeed`'s options; route passes its resolved value; `getCurrentUser` runs only when `viewer === undefined`. Keep SSR callers (`feed/page.tsx:71`) working unchanged (they don't pass `viewer` — verify).

- [ ] **Step 4: PERF-013 — bound the following-feed query (loadFeed.ts:106-110)**

Replace the full `Follow` select with `supabase.rpc("get_my_following_ids")` (read its exact signature in `supabase/migrations/202609200006*` first) → build a `Set<string>` for the isFollowing flag; ensure the query feeding it carries an explicit `.limit` (page size, e.g. 100). Row-count/EXPLAIN check for the composite index belongs to Task 18 — do NOT create indexes here.

- [ ] **Step 5: PERF-014 — cache logged-in suggestions (`api/suggestions/route.ts`)**

Read the route: anon path already cached; logged-in path = 3 sequential rounds, no cache. (a) `Promise.all` the three rounds; (b) add a module-level `Map<string, {value, expires}>` (TTL 45_000ms, key = userId) holding the serialized JSON; serve from it before hitting the DB; keep `no-store` response headers as-is.

- [ ] **Step 6: PERF-007 — parallelize `/api/me` (`api/me/route.ts:30`)**

Rounds today: auth → Redis GET → RPC fn → Redis SET. Start the Redis GET in the same tick as `requireAuth`/`getUser` (`await Promise.all([session, redisGet])`), then RPC, then fire-and-forget the Redis SET (`void …catch(()=>{})` — nothing awaits it today). Keep the response body byte-identical (AnalyticsTracker.tsx:36 contract) and keep any short-TTL in-memory memo of the serialized body (max 30s, keyed by user) if it falls out naturally — skip the memo if response is `no-store` per-user sensitive; document the choice in the report.

- [ ] **Step 7: Verify**

Run: `npm run typecheck` → expect 0 errors. Run: `npm run lint` → expect 0 new warnings in touched files. Run: `npm run test` → expect all suites pass (flow/quota behavior must stay green — if a suite asserts sequential call counts, update the assertion ONLY if it documents internals, not behavior; report if you do).

- [ ] **Step 8: Commit**

```bash
git add src/lib/flow/server.ts src/lib/entitlements.ts src/app/api/feed/route.ts src/features/feed/loadFeed.ts src/app/api/suggestions/route.ts src/app/api/me/route.ts
git commit -m "perf(sp2): flow/feed/me/suggestions serial rounds -> parallel + bounded"
```

### Task 3: server-web perf + vitals (agent A2)

**Files:**
- Modify: `src/app/api/events/batch/route.ts`, `src/lib/validation/events-validate.ts`, `src/app/api/legal/status/route.ts`, `src/app/api/legal/consent/route.ts`, `src/lib/supabase/actions.ts` (:117-200 login), `src/app/api/billing/cancel/route.ts`, `checkout`, `plan-change` routes, `src/lib/account-purge.ts` (:30-90), `src/lib/rate-limit.ts` + selected hot consumers, `src/components/VitalsReporter.tsx`, `src/lib/vitals.ts`, `src/app/api/vitals/route.ts`

**Interfaces:**
- Consumes: `rateLimit(key, limit, window)` helper; `acceptLegalVersion` RPC (Task 17 later replaces its SQL body — do not touch SQL here).
- Produces: `sendVitalsBatch`/pagehide beacon contract used by `vitals.ts` + `/api/vitals` route (both ends owned by this task); rateLimit semantics unchanged for every caller.

- [ ] **Step 1: PERF-002 — pipeline the events/batch rate-limit stages (`api/events/batch/route.ts:62` + `events-validate.ts:121-125,152-170,226-237,269-281,307-319`)**

Today: 6 sequential awaited rate-limit stages (per-item consumes inside loops). (a) Start the independent pre-parse stages concurrently (`await Promise.all([...])`); (b) batch the per-item `consume` calls into ONE round: `rate-limit` exports — read `src/lib/rate-limit.ts` first; if it has no batch API, add `consumeMany(keys: string[], n: number)` using a single Upstash pipeline/`EVAL`-style multi-key call, falling back to `Promise.all` of REST calls (still better than serial). Validation ORDER between stages that depend on each other (validate-then-consume) must be preserved: never consume before its own validation passes.

- [ ] **Step 2: PERF-006 — `/api/legal/status` parallel + bounded (`api/legal/status/route.ts:21`)**

Two sequential DB rounds → `Promise.all`. Acceptances select: add `.limit(100)` (newest first — verify current ordering, keep it). Add a 30s module-level cache keyed by `userId` for the serialized body (route is force-dynamic; do NOT cache across users).

- [ ] **Step 3: PERF-008 — `/api/legal/consent` parallel GET + batched POST (`api/legal/consent/route.ts:10`)**

GET: `Promise.all([requireAuth, createClient])` then the reads (3 → 2 rounds). POST: today the client persists per purpose ×2 (consent-provider.tsx:26-33) → add support for a `purposes: string[]` body (server loops the RPC calls inside ONE request, `Promise.all` the RPCs) and update `src/providers/consent-provider.tsx` **only in its `persist()` call signature** — Task 5 owns the rest of that file; keep the change to a single call-site edit and note it in the handoff so Task 5 rebases cleanly (if Task 5 has already edited the file, coordinate: the controller will sequence Task 5 after Task 3 lands if conflicts appear).

- [ ] **Step 4: PERF-015 — login action parallel (`src/lib/supabase/actions.ts:117`)**

`get_my_account_status` / `recordLoginDevice` / `get_my_mfa_state` → fire `recordLoginDevice` fire-and-forget (`void … .catch(() => {})`) and `Promise.all` the two awaited ones (status + MFA), preserving the decision tree (MFA redirect still evaluated before respond).

- [ ] **Step 5: PERF-017 — billing rate-limits parallel**

`api/billing/cancel/route.ts:23` (2 rate-limit REST + auth serial), plus checkout (:158/:176) and plan-change (:25/:54) — `await Promise.all([rateLimit(a), rateLimit(b), requireAuth])`, then business logic. Rate-limit decision still fully awaited before any mutation (Review Focus #1's sibling rule).

- [ ] **Step 6: PERF-018 — batch account-purge (`src/lib/account-purge.ts:45`)**

Per-row UPDATEs (cap 10/loop) → group keys by table + identical SET shape into `.in("id", [...])` batch updates; keep the queue cap and per-user FK ordering constraints (read the loop first — do NOT reorder across users if FKs demand it; batch only within the same user/stage).

- [ ] **Step 7: PERF-004 — hot-path rate-limit sweep**

Grep `await rateLimit(` in `src/app/api/**/route.ts` (83 sites). Transform ONLY sites where the key is request-IP-based and no body has been parsed yet: hoist into `Promise.all` with the auth/client-creation await (pattern already exists at `users/[id]/follow`). Do NOT touch sites whose key derives from parsed bodies or session (order matters). Cap the sweep at the top ~20 hot routes (videos/[id], feed, search, events, comments, products) if 83 proves too broad for one pass — list remaining sites in the report (the rest stay OPEN with a note, still ledgered).

- [ ] **Step 8: PERF-003 / CTRL-PERF-001 — one vitals beacon per page**

(a) `src/lib/vitals.ts` + `VitalsReporter.tsx`: buffer measurements (`TTFB/FCP/LCP/CLS/longtask`) in a module array; flush ONCE via `navigator.sendBeacon("/api/vitals", blob)` on `visibilitychange:hidden` + `pagehide` + route-change (keep the existing route-change flush trigger); de-dup by metric name (keep the FIRST TTFB/FCP, latest LCP — same semantic as today's dedupe minus the `entryTime` embedding bug at vitals.ts:33-35). (b) `api/vitals/route.ts:21`: drop the per-POST rate-limit round (route only `console.log`s today — nothing persisted, Agent A note); keep a cheap in-body sanity check (drop payloads > 8KB).

- [ ] **Step 9: Verify**

Run: `npm run typecheck` → 0 errors. Run: `npm run lint` → 0 new issues in touched files. Run: `npm run test` → pass (consent e2e runs against dev — if `tests/e2e/consent.spec.ts` breaks because of the `purposes[]` batch body, fix the client/server contract together, not the test).

- [ ] **Step 10: Commit**

```bash
git add src/app/api/events src/lib/validation/events-validate.ts src/app/api/legal src/lib/supabase/actions.ts src/app/api/billing src/lib/account-purge.ts src/lib/rate-limit.ts src/components/VitalsReporter.tsx src/lib/vitals.ts src/app/api/vitals/route.ts src/providers/consent-provider.tsx
git commit -m "perf(sp2): events/legal/billing/vitals serial rounds -> pipelined + one beacon"
```

### Task 4: admin app perf + admin font (agent A3)

**Files:**
- Modify: `apps/admin/src/lib/session.ts` (:60-110), `apps/admin/src/app/api/counts/route.ts`, `apps/admin/src/app/api/push-health/route.ts` (:20-90), `apps/admin/src/app/api/settings/route.ts` (:20-70), `apps/admin/src/app/layout.tsx` (:1-30)

**Interfaces:**
- Consumes: `createAdminClient()` (service-role, server-only) — unchanged.
- Produces: identical JSON shapes for admin dashboard/analytics/health/settings routes (admin panel client consumes them — do not rename fields).

- [ ] **Step 1: PERF-010 — parallel admin session (`apps/admin/src/lib/session.ts:73`)**

`rateLimit → getUser → profile RPC` sequential → `Promise.all([rateLimit, getUser])` then profile RPC, plus `React cache()` memoization mirroring the main app's `src/lib/session.ts:23` pattern (same-request dedupe). Next.js 16: confirm `cache` import path from `react` (not `server-only` variants) matches what the main app does.

- [ ] **Step 2: PERF-011 — counts via SQL aggregate (`counts/route.ts:30`)**

(a) Replace "download ALL PUBLISHED rows then sum viewCount client-side" with a single PostgREST aggregate: `.from("Video").select("viewCount", { count: "exact", head: true }).eq("status","PUBLISHED")` does NOT sum — use an RPC-free approach only if supported; otherwise write the aggregation as an inline `select` via `rpc` ONLY if a suitable function exists — **read the file first**: if no aggregate path exists without SQL, keep the row scan but (i) `Promise.all` the 3 sequential batches, (ii) request ONLY `viewCount` (verify it already does), and (iii) defer the true aggregate to Task 18's migration ONLY if it adds a function — additive RPC `admin_video_stats()` is allowed (new function = additive). Decide per what you read; document the choice.

- [ ] **Step 3: PERF-011b — admin indexes (code half)**

Confirm which index columns the routes actually filter/sort (`Video(status, createdAt)`) and note them for Task 18 in the report — do not write SQL here.

- [ ] **Step 4: PERF-012 — push-health parallel + count (`push-health/route.ts:31`)**

5 sequential trips → `Promise.all` the independent ones (subscriptions page + last-seen aggregates); replace the 5000-row sample with `count: "exact", head: true` for the totals; keep the 50-row page fetch. Response shape unchanged.

- [ ] **Step 5: PERF-016 — settings upsert (`settings/route.ts:35`)**

Loop of ≤6 single-row upserts → one `.upsert(rowsArray, { onConflict: "key" })` call (read the AppSetting unique key first).

- [ ] **Step 6: CTRL-BUG-003 (admin half) — remove `Geist_Mono`**

`apps/admin/src/app/layout.tsx`: delete the `Geist_Mono` import member, the `geistMono` const (:13), and `${geistMono.variable}` from the html className (:19). Zero consumers verified by controller (grep evidence in ledger). `geistSans.variable` stays (FONT INVARIANT).

- [ ] **Step 7: Verify**

Run: `npm run typecheck:admin` → 0 errors. Run: `npm run lint` → pass (admin included in root eslint). Run: `npm run test` → pass (admin vitest config included in `npm run test`).

- [ ] **Step 8: Commit**

```bash
git add apps/admin/src/lib/session.ts apps/admin/src/app/api/counts/route.ts apps/admin/src/app/api/push-health/route.ts apps/admin/src/app/api/settings/route.ts apps/admin/src/app/layout.tsx
git commit -m "perf(sp2): admin session/counts/push-health/settings + drop unused admin mono font"
```

---

## Wave 2 — chrome/legal client perf (3 concurrent agents)

**Wave gate (controller, after Tasks 5–7 report):** `npm run typecheck:all` → `npm run lint` → `npm run test` → sync temp dev → smoke: load `/settings` logged-in → assert network counts (see Task 21 probe list) → ledger updates → commit.

### Task 5: legal client dedupe + PUM failure/offline states (agent B1)

**Files:**
- Modify: `src/providers/consent-provider.tsx`, `src/features/legal/PreferencesDialog.tsx`, `src/features/legal/PolicyUpdateManager.tsx`
- Test: `src/features/legal/PreferencesDialog.test.tsx` (update), `src/features/legal/PolicyUpdateManager.test.tsx` (create)

**Interfaces:**
- Consumes: `GET /api/legal/status` response shape (read `src/app/api/legal/status/route.ts` first — BOTH dialogs already consume it, so the shape is the union of their current reads); the `purposes[]` batch body Task 3 added to `POST /api/legal/consent` (persist at consent-provider :26-33).
- Produces: `useConsent()` context value gains `legalStatus: StatusPayload | undefined` — PreferencesDialog and PolicyUpdateManager BOTH read status from it (no more per-mount fetches). `consent-gate.ts` untouched.

- [ ] **Step 1: PERF-UI-001/002 — single fetches in ConsentProvider**

(a) In `consent-provider.tsx`, replace the standalone consent effect (:73 area) with one effect that runs `Promise.all([fetchConsent, fetchLegalStatus])` and stores both in state; expose `legalStatus` through the context value. Guard: module-level `let inflight: Promise<…> | null` so a remount reuses the in-flight promise (never two parallel status fetches for one document). (b) `PreferencesDialog.tsx`: delete its status-fetch effect (:67-74) + local state; read `legalStatus` from context; derive `policyUpdatePending = Boolean(legalStatus?.status?.hasBlockingReacceptance)` exactly as today (:74) and keep `shouldShowPreferences` inputs identical (`consent-gate.ts:58-67` read-only). (c) `PolicyUpdateManager.tsx`: delete its status fetch (:97 area), read the same context field. Both components must render exactly as before when `legalStatus` is still `undefined` (initial state mirrors their current pre-fetch state).

- [ ] **Step 2: FLOW-001 — PUM failure/offline states (keep blocking semantics)**

Read `PolicyUpdateManager.tsx` fully first. Add an `acceptError: null | "offline" | "failed"` state set by the accept handler (:127-185): non-ok response or thrown error → `navigator.onLine === false ? "offline" : "failed"`; success path unchanged. Render inside the existing overlay (above the buttons): `failed` → "We couldn't save your acceptance. Your changes weren't recorded." + a `Retry` button re-invoking the same accept handler; `offline` → "You're offline — connect to the internet to accept and continue." + Retry (also re-check `navigator.onLine`). DO NOT change: `handleDismiss` early-return for blocking (:184), Dismiss button visibility (:220), the escape link (:204), or anything in `consent-gate.ts` — the overlay remains blocking in every state (spec §2 / Global Constraint 7).

- [ ] **Step 3: Write the failing tests first for the new behavior, then make them pass**

`PolicyUpdateManager.test.tsx` (create): (1) mock `global.fetch` → first POST returns 500 → expect error text + Retry button in the document; (2) click Retry with next POST 200 → expect overlay unmounted; (3) `Object.defineProperty(navigator,"onLine",{value:false})` + failing POST → expect offline copy. `PreferencesDialog.test.tsx` (update): wrap with a ConsentProvider fixture supplying `legalStatus`; assert NO fetch to `/api/legal/status` happens from the dialog (spy on fetch, expect zero calls with that URL) while blocking behavior (Accept-all button present) is unchanged.

Run: `npx vitest run src/features/legal` → FAIL first (Step 3 before Step 1-2 edits if the file doesn't exist yet — write test skeleton first, run, then implement). Expected after implementation: PASS.

- [ ] **Step 4: Verify**

Run: `npm run typecheck` → 0. Run: `npm run lint` → 0 new. Run: `npm run test` → all green (consent e2e `tests/e2e/consent.spec.ts` included — it must pass UNMODIFIED; if it fails, your happy path changed — fix the code, not the test).

- [ ] **Step 5: Commit**

```bash
git add src/providers/consent-provider.tsx src/features/legal/PreferencesDialog.tsx src/features/legal/PolicyUpdateManager.tsx src/features/legal/PreferencesDialog.test.tsx src/features/legal/PolicyUpdateManager.test.tsx
git commit -m "perf(sp2): one legal status+consent fetch per document + PUM failure/offline states"
```

### Task 6: middleware parallelization + AppBoot cold-start skip (agent B2)

**Files:**
- Modify: `src/middleware.ts` (:295-420), `src/components/flow/AppBoot.tsx` (:54-58), `src/app/(main)/layout.tsx` (:24 — one attribute)
- Test: new `src/components/flow/AppBoot.test.tsx`

**Interfaces:**
- Consumes: `refreshAuthSession` (src/lib/supabase/middleware.ts:26), `maintenanceEnabled()` (30s in-memory cache), `rateLimit({key,...})`, `ipKey`, `enforceFlow` (returns void — NOT used for the prop; see Step 2 rationale).
- Produces: middleware response precedence UNCHANGED (maintenance 503/rewrite > MFA 403 > rate-limit 429, evaluated at the same control-flow points as today); `AppBoot` skips `/api/flow/state` iff the document carries the flow-guarded marker.

- [ ] **Step 1: PERF-UI-004 — start the three network rounds in one tick (middleware.ts:295-417)**

Current serial order: `:315` `await refreshAuthSession` → `:354` (api) OR `:391` (pages) `await maintenanceEnabled()` → `:401` `await rateLimit`. Change to:

```ts
const maintenanceP = maintenanceEnabled();
const rateLimitP = rateLimit({ key: `proxy:${ipKey(request)}`, ...PROXY });
const authCookies = await refreshAuthSession(request, requestHeaders);
```
then REPLACE each await with the pre-started promise at the exact same control-flow position: `:354` → `if (await maintenanceP)`, `:391` → `if (await maintenanceP)`, `:401` → `const result = await rateLimitP;` (leave `logSecurityEvent` + blocked response as-is). Also grep every `maintenanceEnabled()` call site in middleware.ts — if any request can evaluate it twice, hoist to one `const maintenance = await maintenanceP;` before both branches and reuse. Keep `const key = ipKey(request)` (used by the log) — compute once, reuse for the rateLimit key.

Accepted micro-differences to REPORT (not fix): OPTIONS and configured `/admin*` early-returns now also consume proxy rate-limit budget (promise already in flight); maintenance-mode responses still count. Response precedence is identical because awaits stay at their original positions.

- [ ] **Step 2: PERF-UI-003 — AppBoot cold-start skip via server marker (refined design — the spec's "prop" is INFEASIBLE: AppBoot mounts in root `Providers` (providers/index.tsx:14) while `enforceFlow` runs in `(main)/layout:21` — different subtree levels, props cannot cross; ledger note updated by controller)**

(a) `(main)/layout.tsx:24`: `<div className="sh-root" data-flow-guarded="1">` — presence in the SSR DOM proves this document already passed authoritative server enforcement. (b) `AppBoot.tsx` effect (:54-58), immediately after `ran.current = true;`:

```ts
if (document.querySelector("[data-flow-guarded]")) {
  setPhase("ready");
  return;
}
```
Everything else (fallback fetch, retries, failure overlay for non-(main) cold starts) stays byte-identical — Review Focus #2: enforcement unchanged (marker exists only where the server ALREADY enforced; absent → fetch exactly as today). No prop, no context, no effect-ordering dependency (SSR DOM read).

- [ ] **Step 3: dev-only boot timeout scaling (CTRL-BUG-007 second half — `[boot] resolution failed: signal is aborted without reason` is the 6s soft-abort firing while `next dev` is still compiling; observed only on local dev)**

In `AppBoot.tsx:26-28`, scale by env:
```ts
const IS_DEV = process.env.NODE_ENV === "development";
const REQUEST_TIMEOUT_MS = IS_DEV ? 30_000 : 6_000;
const RETRY_TIMEOUT_MS = IS_DEV ? 30_000 : 3_000;
const HARD_TIMEOUT_MS = IS_DEV ? 45_000 : 9_000;
```
Production values unchanged (do NOT touch prod timing — the (main) marker already removes the slow-device path; ledger records the residual non-(main) 9s window as accepted).

- [ ] **Step 4: Write the failing test, then pass it**

`AppBoot.test.tsx` (create): (1) render AppBoot with `document.body.innerHTML = '<div data-flow-guarded="1"></div>'` in jsdom → expect `fetch` NEVER called (spy) and no overlay; (2) without marker → expect exactly one `fetch("/api/flow/state?…")`. Run `npx vitest run src/components/flow/AppBoot.test.tsx` → FAIL → implement Step 2 → PASS.

- [ ] **Step 5: Verify (includes Review Focus #1 rate-limit pin)**

Run: `npm run typecheck` → 0. `npm run lint` → 0. `npm run test` → green. Then, against local dev (synced temp copy or junctioned repo): find a proxy/limited endpoint constant (`PROXY` in middleware, e.g. `src/lib/constants`) and fire `limit + 2` requests → expect at least one **HTTP 429** (not a passthrough) — proves the promise-hoist did not bypass the gate. Record the numbers in the report.

- [ ] **Step 6: Commit**

```bash
git add src/middleware.ts src/components/flow/AppBoot.tsx src/components/flow/AppBoot.test.tsx "src/app/(main)/layout.tsx"
git commit -m "perf(sp2): middleware 3 serial rounds -> one tick + AppBoot skips flow fetch when server enforced"
```

### Task 7: single unread-count store + dead nav props (agent B3)

**Files:**
- Create: `src/providers/unread-count-provider.tsx`
- Modify: `src/providers/index.tsx` (mount it), `src/hooks/useUnreadCount.ts` (become context consumer), `src/hooks/useUnreadCount.test.ts` (re-target at provider), `src/components/pwa/AppBadge.tsx`, `src/components/navigation/**` (BottomNav consumers + F-DEAD-003 deletions)
- Test: `src/hooks/useUnreadCount.test.ts`

**Interfaces:**
- Consumes: today's hook internals (RPC `get_unread_notification_count`, `auth.getUser`, 60s interval, realtime channel — move, don't rewrite).
- Produces: `useUnreadCount(): { count: number }` — SAME return shape (AppBadge.tsx:7 and BottomNav.tsx:50/:97 keep destructuring `{ count }`); `UnreadCountProvider` mounted inside `Providers` (must wrap `children` AND `PersistentChrome` — verified: both are inside `Providers`, layout.tsx:195-200).

- [ ] **Step 1: F-DEAD-003 first (smaller, same file) — delete the ignored props + per-route probe**

`BottomNav.tsx:95` currently destructures `variant: _variant, safeBottom: _safeBottom` (both unused): delete the two props from the component signature; `PersistentChrome.tsx:79` passes them: delete from the call; `PersistentChrome.tsx:38-45` creates/removes a probe `div` on EVERY route change to compute `safeBottom` (no `hidden` gate) while its sibling publish effect (:48-73) IS gated: delete the probe effect + any `safeBottom` state feeding the deleted prop. Keep everything else (hidden logic, publish effect) untouched. Result: per-route DOM probe gone, zero visual change.

- [ ] **Step 2: move the polling into one provider**

Create `src/providers/unread-count-provider.tsx` (`"use client"`): two contexts — `UnreadCountContext` (`{count}`) and `UnreadCountSubscribeContext` (subscribe/unsubscribe fn). Provider holds `count`, `subscriberCount` (ref), one `auth.getUser()` + one `get_unread_notification_count` fetch on first subscriber, ONE 60s interval, ONE realtime channel — all torn down when `subscriberCount` drops to 0. Then rewrite `useUnreadCount.ts`: register a mount/unmount subscription in an effect, return `useContext(UnreadCountContext) ?? { count: 0 }`. Consumers (AppBadge, both BottomNav exports) UNCHANGED. Mount `<UnreadCountProvider>` in `src/providers/index.tsx` wrapping `<ConsentProvider>{children}</ConsentProvider>`'s content (i.e., wrap `children` + `PersistentChrome` — put it as the innermost wrapper so all three consumers are inside).

- [ ] **Step 3: re-target the test as a regression pin**

`useUnreadCount.test.ts`: render ONE provider with THREE consumer hooks → assert `fetch`/RPC called exactly ONCE (this is the F-PERF-004/PERF-UI-005 pin); assert interval started once; assert count propagates to all three. Run `npx vitest run src/hooks/useUnreadCount.test.ts` → FAIL against Step 2's provider → PASS after.

- [ ] **Step 4: Verify (dormant-fetcher guard)**

`npm run typecheck` → 0; `npm run lint` → 0; `npm run test` → green (watch `BottomNav.test` — C noted it mocks `useUnreadCount`; if the mock breaks because the hook now needs a provider, wrap the render in the real provider with a stubbed fetch, do not delete the mock). Grep check: `useUnreadCount(` appears ONLY in AppBadge + BottomNav (plus tests) — no third consumer introduced.

- [ ] **Step 5: Commit**

```bash
git add src/providers/unread-count-provider.tsx src/providers/index.tsx src/hooks/useUnreadCount.ts src/hooks/useUnreadCount.test.ts src/components/navigation src/components/pwa/AppBadge.tsx
git commit -m "perf(sp2): one unread-count fetch/interval/channel per document + drop dead nav props"
```

---

## Wave 3 — page-level bugs & dead controls (3 concurrent agents)

**Wave gate (controller, after Tasks 8–10 report):** `npm run typecheck:all` → `npm run lint` → `npm run test` → sync temp dev → smoke: `/settings` (no `pageerror`), `/settings/notifications` (React #418 gone — dev console), `/search/results?q=x` (q preserved) → ledger updates → commit.

### Task 8: settings surface — dup fetches, hydration #418, dead rows, requireAuth collapse (agent C1)

**Files:**
- Modify: `src/app/(main)/settings/page.tsx`, `settings/layout.tsx`, `settings/security/page.tsx`, `settings/notifications/NotificationsSettingsClient/index.tsx`, `settings/billing/BillingClient.tsx`, `src/app/(main)/settings/SettingsClient.tsx`, `src/lib/account-paths.ts`, `src/lib/session.ts`, `src/lib/routes.ts`, `src/features/settings/MfaClient.tsx`
- Plus the ≤4 layout files that import `requireAuth` from `@/lib/routes` (import-line updates only — exclusively Task 8's this wave; list them in the report)

**Interfaces:**
- Consumes: `getRemainingVideoQuota(subscription?)` — the optional-param signature Task 2 already shipped.
- Produces: `requireAuthOrRedirect` (renamed export of `routes.ts`'s redirect-flavored guard); `getCurrentUser()` return shape — if extended to expose raw auth data for PERF-UI-011, the field is ADDITIVE (60+ files depend on the current shape — never rename/remove fields).

- [ ] **Step 1: PERF-UI-006 — /settings resolves subscription once (`settings/page.tsx:16-20,40-41`)**

Delete the standalone `await getSubscription(:17)` and the redundant `:20` prop pass. Sequence becomes: fetch subscription ONCE → `getRemainingVideoQuota(subscription)` → pass `quota` (+ any props `SettingsClient.tsx:68` actually destructures-and-renders) to `SettingsClient`; DELETE the `subscription`/`entitlements` props (:40-41) that SettingsClient never renders (verify by reading :68+ first — only `quota` survives today). Expected: /settings pre-byte chain loses 2 DB rounds (getSubscription + 2nd getSubscription inside entitlements).

- [ ] **Step 2: REFACTOR-002 — drop page-level requireAuth (`settings/page.tsx:10`)**

`settings/layout.tsx:6` already guards via `routes.ts` (redirect flavor) and `getCurrentUser` is request-cached (`session.ts:23`). Delete the `page.tsx` `requireAuth` call/import; keep every other page line intact. Same pattern check for `settings/security`/`settings/billing`/`settings/notifications` pages: if they ALSO call session.ts `requireAuth` redundantly with their layout, drop those too — report each (same reasoning: layout guard already authoritative, zero RTT either way).

- [ ] **Step 3: REFACTOR-001 — rename the redirect-flavored guard (`routes.ts:13`)**

`routes.ts` exports `requireAuth` that REDIRECTS to `/login`; `session.ts:77` exports `requireAuth` that THROWS (→500). Rename the routes.ts one to `requireAuthOrRedirect` (4 layouts import it — update their import lines; these files are exclusively yours this wave). Do NOT touch session.ts's export name (60+ files). After rename: grep `requireAuth` — every import must resolve unambiguously; no behavior change.

- [ ] **Step 4: CTRL-BUG-002/006 (= BUG-001) — fix React #418 hydration (`NotificationsSettingsClient/index.tsx:71-72,168,231,233`)**

Root cause (reproduced in dev): `useState(isPushSupported)` and `useState(getPermissionState)` lazy initializers run during SSR (false / "unsupported") but on client give true / real permission → `permissionLabel` + "Unsupported"/"Enable" text diverge. Fix: initialize BOTH to the server-safe values (`false`, `"unsupported"`) and resolve the real values inside the EXISTING mount effect (:80-105 — read it first; it already has the right lifecycle). Ensure every read of those two states after :80 still ends up correct (the effect must set all four consumers: label, supported flag, permission state, button visibility).

- [ ] **Step 5: PERF-UI-011 — kill the unconditional 2nd `getUser` (`settings/security/page.tsx:13`)**

`getCurrentUser()` (:9) already issued `auth.getUser()` and auth-js never caches (`GoTrueClient.js` proof in ledger). Read what the page needs from the second call. Minimal fix, pick by evidence: (a) if it needs `data.user`/session — destructure from what `getCurrentUser` returns (extend its return with an ADDITIVE field if it doesn't expose it), or (b) if it needs MFA/session state — derive from the RPC the page already calls. Either way: ONE GoTrue round on this page.

- [ ] **Step 6: BUG-002 — billing refetch loop (`BillingClient.tsx:145-189,1242`)**

(a) `onSubmitted` is a dep of the mount effect (:189) but the parent passes an inline arrow (:1242) → every parent re-render re-runs the effect → refetches `/api/creator/application` + `/api/categories`. Wrap the handler in `useCallback` at the call site. (b) `setCategories(json.categories ?? [])` (:180) always installs a new array → bail when unchanged: compare `JSON.stringify(prev) === JSON.stringify(next)` (categories lists are tiny) and keep `prev` on equality.

- [ ] **Step 7: BUG-007 — MfaClient stale-response guard (`MfaClient.tsx:35-52`)**

`load()` sets `state`/`loading` with no cancellation: add the standard local `cancelled` flag (set in effect cleanup / at the start of each `load`), return early if cancelled before any `setState`. Preserves latest-wins on route change or double load.

- [ ] **Step 8: DEAD-002 — non-interactive rows where there is no target (`SettingsClient.tsx:74-81,185` + `account-paths.ts:18,22,28,40`)**

Rows render `<button>`+chevron with `onClick → router.push(href)`; the ACCOUNT "Personal" row has no href, and `brandState`/`creatorPathState` return `href: undefined` for ACTIVE BRAND (:22,28) and SUSPENDED (:40). Fix BOTH halves: (a) where a canonical page unambiguously exists (verify with `glob` that the route directory exists — e.g. a `/brand` dashboard for ACTIVE BRAND), set that href in `account-paths.ts`; (b) for any remaining `href: undefined`, render the row as a NON-interactive element: no `onClick`, no chevron, no `cursor-pointer` styling (keep typography/dimensions identical). Result: no visibly-clickable row can ever do nothing.

- [ ] **Step 9: Verify**

Run: `npm run typecheck` → 0. `npm run lint` → 0 new. `npm run test` → green (settings/account-paths suites if present). Dev-console check (synced temp dev): load `/settings/notifications` → NO `pageerror` (React #418 gone) — paste the console excerpt in the report.

- [ ] **Step 10: Commit**

```bash
git add "src/app/(main)/settings" src/lib/account-paths.ts src/lib/session.ts src/lib/routes.ts src/features/settings/MfaClient.tsx <import-site layout files>
git commit -m "perf(sp2): settings dup fetches/#418 hydration/dead rows + requireAuth split"
```

### Task 9: search + profile (agent C2)

**Files:**
- Modify: `src/features/search/SearchNext.tsx`, `src/app/(main)/search/page.tsx`, `src/app/(main)/search/results/page.tsx`, `src/app/(main)/u/[username]/ProfileClient.tsx`

**Interfaces:**
- Consumes: Next 15 page props (`searchParams: Promise<...>`); existing search skeleton component (locate via grep for the skeleton used by search results/loading states).
- Produces: none consumed by other tasks.

- [ ] **Step 1: PERF-UI-007 — stop the observer-fetch burst (`SearchNext.tsx:489-509`)**

Current: observer effect deps omit `page`, include `loading` (:509) → every loading flip rebuilds the observer; a fresh observer re-reports `isIntersecting` → `setPage(p=>p+1)` (:501) → sequential fetch burst while the sentinel stays visible (bounded only by `hasNext=false`). Fix: add an `inFlightRef` — set `true` when a page advance fires, reset when that page's fetch settles (or `hasNext` flips false); gate the `setPage` advance with it (one intersection ⇒ at most one advance). Also drop `loading` from the effect deps so the observer is not rebuilt per flip (keep deps to the sentinel element + `hasNext`/`disabled`).

- [ ] **Step 2: PERF-UI-008 — profile short-circuit + parallel feed (`ProfileClient.tsx:48-74`)**

Server already supplies `initialUser` (:32) yet the client always refetches `/api/users/by-username` (:50) and only THEN chains `/api/feed?creatorId=` (:60) — 2 extra serial RTTs. Fix: when `initialUser` is present, skip the profile fetch entirely (use it for the `creatorId`) and fire only the feed fetch. When absent, keep profile→feed order (feed needs the id). Expected: happy path 2 RT → 1 RT.

- [ ] **Step 3: BUG-005 — preserve `?q=` on search deep links (`search/page.tsx:4-5`)**

`typeof window === "undefined" ? "" : window.location.search` is ALWAYS `""` on the server (RSC is never hydrated) → `redirect("/search/results" + qs)` drops `?q=` from every deep link. Fix: read the page's `searchParams` prop (Next 15 — it's a Promise: `const { q } = await searchParams;`) and forward it: `redirect(q ? \`/search/results?q=${encodeURIComponent(q)}\` : "/search/results")`. Delete the window read.

- [ ] **Step 4: FLOW-003 — skeleton instead of blank search results (`search/results/page.tsx:5`)**

`<Suspense fallback={null}>` = fully blank page for the whole RSC read. Locate the existing search skeleton (grep `Skeleton` under `src/features/search` / `src/app/(main)/search`, or a `loading.tsx`) and pass it as the fallback. No new styling — reuse the existing component verbatim.

- [ ] **Step 5: Verify + commit**

Run: `npm run typecheck` → 0. `npm run lint` → 0. `npm run test` → green. Manual probe (dev): `GET /search/results?q=getnayi` with no prior nav → page shows results for `getnayi` (not an empty query).

```bash
git add src/features/search src/app/\(main\)/search "src/app/(main)/u/[username]/ProfileClient.tsx"
git commit -m "perf(sp2): search observer gate + q-preservation + profile initialUser short-circuit"
```

### Task 10: activity/saved/misc page bugs (agent C3)

**Files:**
- Modify: `src/app/(main)/activity/ActivityClient.tsx`, `src/app/api/notifications/route.ts`, `src/app/(main)/profile/followers/page.tsx`, `src/app/(main)/profile/following/page.tsx`, `src/app/(main)/saved/page.tsx`, `src/components/pwa/PullToRefresh.tsx`, `src/components/pwa/SplashScreen.tsx`, `src/store/app-store.tsx`, `src/components/ui/Toast.tsx`

**Interfaces:**
- Consumes: the existing (currently unreachable) `markAllRead: true` PATCH branch in `api/notifications/route.ts:84-94`; the saved-page error pattern (`saved/page.tsx:93-101`) reused by followers/following.
- Produces: PATCH `{markAllRead: true}` becomes the LIVE contract (client + server both owned here).

- [ ] **Step 1: BUG-003 + DEAD-001 (paired — wire mark-all-read end to end)**

(a) `ActivityClient.tsx:144,149`: today it optimistically sets EVERY item `isRead: true` (:144) but PATCHes only `unread.slice(0,50)` (:149) — items past 50 silently revert on refresh while the nav badge is already cleared. Replace the id-list body with `{ markAllRead: true }`. (b) `api/notifications/route.ts:84-94`: the `markAllRead: true` branch already exists but is unreachable — READ it first and verify it updates by `user_id` for ALL unread (not capped); if it returns a count, keep the response shape the client expects. Do NOT delete the branch; make it live. Both files are yours — the contract must round-trip.

- [ ] **Step 2: BUG-004 — followers/following failure ≠ empty (`followers/page.tsx:85-99,162-169`, identical `following/page.tsx`)**

`.catch(() => {})` swallows failures then renders "No followers yet" — outage indistinguishable from empty. Add an `error` flag set in the catch; on error render the SAME "Something went wrong + Retry" block the saved page already has (`saved/page.tsx:93-101` — copy its structure/classes, swap the label to Followers/Following). Retry re-runs the load. Apply identically to both files.

- [ ] **Step 3: BUG-006 — PullToRefresh timeout leak (`PullToRefresh.tsx:97-100` vs cleanup :107-113)**

`window.setTimeout(...,650)` in `onTouchEnd` is never stored/cleared → `setRefreshing(false)` can fire after unmount. Hold the id in a ref; `clearTimeout` it in the existing cleanup.

- [ ] **Step 4: BUG-009 — memoize provider values (`app-store.tsx:58-64`, `Toast.tsx:64`)**

Context values built inline re-render every consumer: wrap the value object in `useMemo` (deps = the state pieces it exposes) and the recreated actions (`signIn`/`continueAsGuest`/`signOut` at :58-61, toast functions) in `useCallback`. LOW-impact fix — keep it mechanical, no logic changes.

- [ ] **Step 5: FLOW-002 — saved empty state gets a CTA (`saved/page.tsx:102-107`)**

Empty state currently = title + sentence. Add one primary link "Find videos to save" → `/discover` (verify the route exists via glob first; if the app's canonical browse route is `/feed`, use that instead and say so). Reuse the EXACT element/styling of the Retry control already in the error branch (:98-100) — no new design tokens, no new button variant.

- [ ] **Step 6: PERF-UI-009 — splash holds ~1400ms floor (`SplashScreen.tsx:18-35`)**

First load per session keeps the full-screen overlay for a hard 1400ms (:35) + 420ms fade (:30-33) regardless of how fast the page rendered (sessionStorage flag :18 = once per session — KEEP that). Fix: dismiss on `window load` OR a ~400ms minimum floor, whichever is LATER (i.e. `const floor = setTimeout(dismiss, 400)`; `window.addEventListener("load", ...)` → once load has fired, dismiss as soon as the floor elapsed — schedule remaining time). Keep the existing fade transition and the once-per-session semantics; prod-visible timing change is intended (G1) — do not touch the fade duration.

- [ ] **Step 7: Verify + commit**

Run: `npm run typecheck` → 0. `npm run lint` → 0. `npm run test` → green. Live-contract probe (local dev + real DB): login via disposable-account pattern → seed/find >50 unread notifications is NOT required for the API check — `PATCH /api/notifications` with `{markAllRead: true}` via the logged-in cookie → expect 200 + subsequent GET shows 0 unread. Record the JSON in the report.

```bash
git add "src/app/(main)/activity" src/app/api/notifications/route.ts "src/app/(main)/profile/followers" "src/app/(main)/profile/following" "src/app/(main)/saved" src/components/pwa/PullToRefresh.tsx src/components/pwa/SplashScreen.tsx src/store/app-store.tsx src/components/ui/Toast.tsx
git commit -m "fix(sp2): mark-all-read round-trip, followers error state, splash floor, store memo"
```

---

## Wave 4 — feed/video/auth surfaces (two sub-waves; max 3 concurrent)

**Sub-wave 4a = Tasks 11, 12, 13 (parallel). Sub-wave 4b = Tasks 14, 15 (after 4a reports — Tasks 14/15 are file-disjoint from 4a but the cap is 3).**

**Wave gate (controller, after both sub-waves):** `npm run typecheck:all` → `npm run lint` → `npm run test` → **`npm run test:visual` with ZERO baseline updates** (FeedSnap/geometry/VideoSurface changes touch rendering — Review Focus #6) → sync temp dev → feed interaction probe (scroll 10 slides, like, share sheet, product dock tap on 390px viewport, mute/unmute on `/video/[id]`) → ledger → commit.

### Task 11: feed chrome — product-dock fan-out, rail, observers, hydration (agent D1)

**Files:**
- Modify: `src/features/feednext/components/ProductDock.tsx`, `src/features/feednext/components/FeedDesktopSide.tsx`, `src/features/feednext/FeedNextClient/index.tsx`, `src/features/feednext/geometry.ts` (or wherever `geometry.ts` lives — grep `deriveFeedGeometry`), `src/features/feednext/interactions.ts`, `src/features/feed/useFeedRuntime.ts` (**lines 1–270 only**), `src/features/feed/FeedSnap.tsx` (only if a shell edit is required — report before touching)

**Interfaces:**
- Consumes: `FeedGeometryInput` type fields; `interactions` object contract consumed by FeedNextClient.
- Produces: `FeedGeometryInput` **loses its `dockHeight` field** (one caller, `useFeedRuntime:103`) — no other consumer exists (verify with grep before removing); `interactions.shareVideo` member disappears (zero call sites).

- [ ] **Step 1: F-PERF-001 — gate the dock click-counter on `active` (`ProductDock.tsx:29-54`)**

The fetch effect deps are `[video.id]` only (the impression effect at :69-70 already gates on `active`): every mounted slide with a product fires `GET /api/products/:id/clicks` (Upstash hop + DB round, `no-store`) — 10–20 per feed mount. Fix: `if (!active) return;` as the effect's first line + deps `[video.id, active]`. One dock active ⇒ one fetch.

- [ ] **Step 2: F-PERF-002 — desktop rail effects must not run below 1024px (`FeedDesktopSide.tsx:28-53`)**

The rail is always mounted (`FeedNextClient/index.tsx:272-280`) and only CSS-hidden <1024px (`feednext.css:1639-1641,1651-1655`) — `display:none` does NOT stop React effects, so phones/tablets pay click-fetches + impressions anyway. Fix INSIDE both effects (SSR-safe, no render changes, zero visual risk): first line of each `if (!window.matchMedia("(min-width: 1024px)").matches) return;`. Do not conditionally unmount the rail (hydration-mismatch risk — the server renders it).

- [ ] **Step 3: F-PERF-007 — delete the diagnostic body observer (`geometry.ts:336-365`, `useFeedRuntime.ts:94-104`)**

A `document.body` subtree MutationObserver + ResizeObserver runs on every feed mount to measure `.fn-dock` height that geometry deliberately ignores (`geometry.ts:332-335` "diagnostics only"; fixed `c.dockHeight` at :158; input "Ignored on purpose" at :101-105) — yet the value flows into `geomInput` (`useFeedRuntime:94-104`) causing geometry recomputes on every page mutation. Delete: the observer setup/cleanup, the `dockHeight` state, the `dockHeight` field on `FeedGeometryInput`, and its single caller. Grep `dockHeight` afterwards → only legitimate fixed-constant uses remain (report them).

- [ ] **Step 4: F-PERF-008 — stop re-registering the feed keydown listener (`FeedNextClient/index.tsx:162`, `interactions.ts:346-354`)**

The listener effect lists `interactions` (a fresh object literal every render, `interactions.ts:346-354`) in its deps → add/remove per commit. Fix: keep the object shape; store it in a ref updated after each render (`useEffect(() => { interactionsRef.current = interactions; })` — no deps), have the listener read `interactionsRef.current`, and reduce the effect deps to only genuinely-stable values it closes over (`router`, `pathname` — read the body first and keep EXACT behavior; the handler must still see the latest interactions on each keypress).

- [ ] **Step 5: F-BUG-001 — hydration-unsafe `sessionStorage` read (`useFeedRuntime.ts:40-55`)**

The `mergedVideos` useMemo reads `nayi:feed-cache` whenever `typeof window !== "undefined"` → warm cache at hard reload = server HTML ≠ first client render → hydration mismatch + recovery re-render (same defect class as CTRL-BUG-006). Fix: keep the useMemo computing from `initialVideos` ONLY (SSR-identical), move the cache merge into a `useEffect` on mount (same merge function, same result, one paint later). Preserve all downstream selectors/`areSlidePropsEqual` behavior. Note the residual UX: cached items appear one render after hydration — same content, no mismatch.

- [ ] **Step 6: F-BUG-002 — re-observe the feed IO when nodes are replaced (`useFeedRuntime.ts:175-190`)**

Observer effect deps are `[slideCount]` (:190): a refresh that replaces nodes at the same count leaves it attached to detached elements → `liveIndex` stale → wrong active slide, impressions/dock gating/pagination stall. Change deps to `[videos]` (array identity — the state that owns the rendered nodes; `loadInitialFeed`/pull-to-refresh both replace it). Keep options/`rootMargin` identical; the per-rebuild cost is one `observe` call.

- [ ] **Step 7: F-REFACTOR-001 — delete dead `interactions.shareVideo` (`interactions.ts:97,307,352`)**

Type member + implementation + return-object entry — grep `\.shareVideo\(` under `src/` → zero call sites (the `shareVideo` hits in FeedNextClient are an unrelated `useState` variable shadowing it; real sharing flows through `onShareVideo` + ShareSheet). Remove all three. Do not touch `onShareVideo`.

- [ ] **Step 8: Verify + commit**

Run: `npm run typecheck` → 0. `npm run lint` → 0 (exhaustive-deps: if it now flags `videos`/ref patterns, comply rather than disable). `npm run test` → green.

```bash
git add src/features/feednext/components/ProductDock.tsx src/features/feednext/components/FeedDesktopSide.tsx src/features/feednext src/features/feed/useFeedRuntime.ts src/features/feed/FeedSnap.tsx
git commit -m "perf(sp2): dock/rail fan-out gated, body observer gone, feed hydration-safe"
```

### Task 12: video surfaces — HLS rebuffer, player re-render, page error states (agent D2)

**Files:**
- Modify: `src/features/feednext/components/VideoSurface.tsx`, `src/app/(main)/video/[id]/VideoPlayerPageClient.tsx`, `src/app/(main)/video/[id]/VideoPlayerClient/index.tsx` (progress plumbing), `src/app/(main)/video/[id]/PlayerSurface.tsx`

**Interfaces:**
- Consumes: hls.js attach/destroy lifecycle (`hlsRef`); `onTimeUpdate` contract between PlayerSurface and VideoPlayerClient.
- Produces: `onTimeUpdate` may become an imperative callback (no parent state) — both ends owned here; visible behavior (bar position, time label, seeking) unchanged.

- [ ] **Step 1: F-PERF-005 — mute/unmute must not rebuffer (`VideoSurface.tsx:165-259,171,193,261-268`)**

The heavy mount effect's dep array includes `effectiveSoundOn` (:165) → a sound toggle re-runs it → cleanup `hlsRef.current.destroy()` (:171) + full re-attach (:193) = rebuffer of the playing video. The cheap path already exists (:261-268 sets `video.muted` directly). Fix: remove `effectiveSoundOn` from the heavy effect's deps AND from anything it reads for non-audio purposes (if it reads it to set initial `muted`, move that read into the cheap path — audio state must be handled exclusively by :261-268). Keep `:261-268`. If lint flags other accidental deps, fix per lint without changing behavior.

- [ ] **Step 2: F-PERF-006 — kill the ~4×/s full-player re-render (`PlayerSurface.tsx:63-66` → `VideoPlayerClient/index.tsx:203`)**

`onTimeUpdate` writes `progress` into parent state → the ENTIRE player tree (controls, rails, sheets) re-renders every tick. Fix (ref + direct DOM update): the progress bar + time label become ref-driven — `onTimeUpdate` callback updates `barRef.current.style.width` (and label `textContent`), rAF-throttled, with ZERO setState in the parent. Any state that must exist (e.g. `duration` known once, `scrubbing` while dragging) stays as state but never updates per tick. Read the consumer at index.tsx:203 first and enumerate what `progress` drives; every visible output must be preserved (seek-by-click behavior included). If seeking math needs "current time" on drag start, read it from the same ref.

- [ ] **Step 3: F-FLOW-006 — 404 ≠ transient failure (`VideoPlayerPageClient.tsx:36-44,60-71`)**

Non-ok responses AND thrown errors both `setVideo(null)` → permanent "Video not found" with only "Back to feed" (:67). Fix: three states — `r.status === 404` → existing not-found panel (unchanged); other failures/network error → NEW error state with the actual reason ("We couldn't load this video — check your connection.") + a `Retry` button that re-runs the fetch (extract it into a `useCallback`/`retry()` the effect and button both call, with an attempt counter in deps). Keep "Back to feed" on the 404 panel only.

- [ ] **Step 4: Verify + commit**

Run: `npm run typecheck` → 0. `npm run lint` → 0. `npm run test` → green. Manual probe on local dev: open `/video/[id]` → toggle mute 5× → video must NOT rebuffer (playback position continues); progress bar advances while playing; network tab shows no `flow/state`-style bursts.

```bash
git add src/features/feednext/components/VideoSurface.tsx "src/app/(main)/video"
git commit -m "perf(sp2): sound toggle keeps HLS alive, player ticks without re-render, video error+retry"
```

### Task 13: comments/deals/hashtag (agent D3)

**Files:**
- Modify: comment surfaces (`CommentsClient.tsx`, `CommentsBody.tsx`, `useComments.ts`, `CommentRow.tsx`, `CommentsSheet.tsx` — locate via grep), `src/app/api/comments/route.ts` (cursor support for F-FLOW-004), `src/features/deals/**`, `src/app/(main)/deals/**`, `HashtagExploreNext.tsx` (locate via glob), `src/features/feed/mappers.ts`

**Interfaces:**
- Consumes: comments API response fields (read the route to confirm the like-count field name before mapping); deals server props from `deals/page.tsx`.
- Produces: `CommentsBody` gains `error?: boolean` + optional `onRetry`; deals page passes an `error` flag; `mappers.ts` loses `apiComment` (zero-referenced) unless F-FLOW-004 adopts it — decide and record.

- [ ] **Step 1: F-BUG-006 + F-DEAD-002 (paired) — real like counts make "Top" sort work (`CommentsClient.tsx:97,113-116`, `CommentRow.tsx:45`)**

The mapper hardcodes `likes: 0` for every fetched comment (:97) → every row shows 0 (CommentRow:45 renders `comment.likes + (liked?1:0)`) and the "Top" sort (:113-114) is a no-op while "New" works. Fix: read `src/app/api/comments/route.ts` (or whatever serves the list) to confirm the actual field name (likely `likeCount`), map it into `likes`. Sort then works with zero further changes. Add a unit check if a mapper test file exists (`npx vitest run <that file>`).

- [ ] **Step 2: F-BUG-005 — no side effects inside state updaters (`useComments.ts:44-46`)**

`setLoadError(true)` is called from INSIDE the `setComments(prev => ...)` updater — impure (double-run under StrictMode) and hides the transition. Move it to the outer `.catch` alongside `setComments`.

- [ ] **Step 3: F-FLOW-002 — comment failures need an error state + retry (`CommentsClient.tsx:40,161-170`, `CommentsBody.tsx:8-36`)**

`loadError` is fetched but never passed down; `loading=false` on error → "No comments yet / Be the first to share" (:31-36) for an outage. Fix: add `error?: boolean` + `onRetry?: () => void` props to CommentsBody; on error render the app's standard error pattern (title + body + Retry button calling `onRetry` — reuse the saved-page error block structure). Pass `loadError` + the hook's reload from CommentsClient (:161-170). Also wire Retry into the FEED sheet error branch (`CommentsSheet.tsx:110-112` — it shows an error but has no retry).

- [ ] **Step 4: F-FLOW-004 — paginate comment threads past 50 (`useComments.ts:40`, `api/comments/route.ts`)**

Today: `?limit=50`, no load-more → threads >50 silently truncated. Fix: (a) route: accept a cursor (`?after=<createdAt>_<id>` or whatever its ordering key is — read the route's ORDER BY and follow it) and return `{comments, nextCursor}` while preserving the current response for non-cursor calls (back-compat); (b) hook: keep `limit=50` first page, store `nextCursor`, expose `loadMore()` appending results; (c) CommentsBody: a "Load more comments" button at thread bottom when `nextCursor` exists (spinner state while loading, error state with retry — same pattern as Step 3). Decide on `mappers.ts:183 apiComment`: either adopt it for the new mapping (delete the inline duplication) or delete it as zero-referenced — record the choice; either satisfies F-REFACTOR-002's intent.

- [ ] **Step 5: F-BUG-003 + F-DEAD-001 — hashtag double-fetch/race + dead "Try again" (`HashtagExploreNext.tsx:178-182,185-216,353-359,413-419`)**

(a) The reset effect (sets `page→1`, clears results, :178-182) races the fetch effect (deps `[debouncedQuery, page]`, :185-216) with no cancellation → query change while `page>1` fires the append fetch with stale page, then page 1 — slow response wins → stale-append; 2 requests where 1 would do. Fix: inside the fetch effect, the standard `let cancelled = false` + `return () => { cancelled = true; }`, checked before `setState` (and before the append); clear `page` in the SAME tick as the query change (or derive page from the query key). (b) The failure panels' "Try again" (:353-359, :413-419) call `setPage(1)` while page IS 1 → React bails → dead button. Fix: extract the fetch body into `doFetch()` (or add a `retryToken` state to the effect deps); both buttons call it — initial-load failures then actually refetch.

- [ ] **Step 6: F-FLOW-003 + F-DEAD-004 — deals failure state (`deals/page.tsx:12-20`, `DealsClient.tsx:82`, `loadDeals.ts:13,31`)**

Server catch substitutes `{items:[], categories:[], hasDeals:false}` (:12-19) → chips hidden (:82, no re-fetch path) and the page shows genuine-empty for an outage. Fix: add `error: true` in the catch (and `false` on success); DealsClient renders an error block with Retry (re-runs the initial `load()` — read what initial load calls) when `error`, keeping the true-empty state for `!items.length && !error`. DELETE `hasDeals` from `loadDeals.ts` + `deals/page.tsx` (zero-referenced after the error flag exists — grep to confirm; the error flag supersedes it).

- [ ] **Step 7: PERF-UI-010 — stop pointless 30s list re-renders (`DealsClient.tsx:43-46`)**

The 30s `setInterval` force-re-renders the deals list unconditionally. Fix: (a) compute the relative-time strings the tick would change; skip `setState` when nothing visible changes; (b) pause the interval while `document.visibilityState === "hidden"` (clear + restart on `visibilitychange` — the ledger's visibilitychange option). Keep tick cadence while visible & content actually ages.

- [ ] **Step 8: Verify + commit**

Run: `npm run typecheck` → 0. `npm run lint` → 0. `npm run test` → green (any mapper/comments suites). Manual probe: `/video/[id]` with comments → switch New→Top→New (order visibly changes when likes differ); feed sheet comments open; `/deals` loads (empty or not — no console errors).

```bash
git add <comment surface files> src/app/api/comments src/features/deals "src/app/(main)/deals" src/features/feed/mappers.ts <HashtagExploreNext path>
git commit -m "fix(sp2): comment likes/top-sort/retry/pagination, hashtag race+retry, deals error state"
```

### Task 14: auth forms — OAuth silence, stuck Google button, reset confirmation (agent D4)

**Files:**
- Modify: `src/app/(auth)/login/LoginForm.tsx` (locate exact path via glob), `src/app/(auth)/signup/CreateAccount.tsx`, `src/app/(auth)/reset-password/page.tsx` (read-only — its redirect target is the contract)

**Interfaces:**
- Consumes: `signInWithGoogle` redirect contracts — `/login?error=rate` (actions.ts:423, OAuth rate-limit), `/login?error=google` (:436, provider error), `/login?message=password-updated-sign-in` (reset-password:72). `actions.ts` is READ-ONLY here — the redirects already exist; only the consumer changes.

- [ ] **Step 1: F-BUG-004 — Google button never gets stuck (`LoginForm.tsx:126-129`, `CreateAccount.tsx:100-109`)**

`setGoogleLoading(true); await signInWithGoogle(...)` has no `try/finally` — a same-route param redirect (`/login?error=rate`) preserves the component tree, leaving the button spinning forever. Wrap BOTH call sites: `try { await ... } finally { setGoogleLoading(false); }`. (If the awaited call always redirects, the finally runs during unmount — harmless; it fixes the param-redirect case.)

- [ ] **Step 2: F-FLOW-001 — surface OAuth failures (`LoginForm.tsx:37-44`)**

The searchParams effect reads only `error=mfa_expired` and `verified=1` — `error=rate`/`error=google` render a silent form (button appears dead). Extend the effect: `error=rate` → `setErrors({ form: "Too many attempts. Please wait a minute and try again." })`; `error=google` → `setErrors({ form: "Google sign-in didn't complete. Please try again." })`. Match the exact error-render path the form already uses for validation errors (same element/classes — no new UI).

- [ ] **Step 3: F-FLOW-005 — post-reset confirmation (`LoginForm.tsx:37-44`)**

`reset-password/page.tsx:72` redirects to `/login?message=password-updated-sign-in` but the effect never reads `message` → no confirmation. In the same effect, `message=password-updated-sign-in` → show "Password updated — sign in with your new password." Use the form's existing notice/error slot (if the component has a neutral/notice variant use it; otherwise reuse the `errors.form` slot with this copy — report which you used).

- [ ] **Step 4: Verify + commit**

Run: `npm run typecheck` → 0. `npm run lint` → 0. `npm run test` → green. Manual probe: `GET /login?error=rate` → message visible; `/login?error=google` → message visible; `/login?message=password-updated-sign-in` → confirmation visible.

```bash
git add "src/app/(auth)/login" "src/app/(auth)/signup"
git commit -m "fix(sp2): OAuth failure + reset-confirmation messages, Google button finally-reset"
```

### Task 15: feed realtime + composition windowing (agent E — runs in sub-wave 4b, after Task 11 lands)

**Files:**
- Modify: `src/features/feed/useFeedRuntime.ts` (**lines 271–end only** — Task 11 owns 1–270), `src/features/feed/FeedSnap.tsx`

**Interfaces:**
- Consumes: `areSlidePropsEqual` memo comparator; the `*` Video channel's existing event handling (:332-350).
- Produces: one fewer realtime channel (INSERT PUBLISHED removed — the `*` channel already sees inserts); `FeedSnap` renders slide shells within a window while SSR/scroll semantics stay identical.

- [ ] **Step 1: F-PERF-009 — drop the duplicate platform-wide refetch trigger (`useFeedRuntime.ts:294-302,329-351`)**

Two channels exist: `Video INSERT status=eq.PUBLISHED` (:294-299) AND unfiltered `Video *` (:329-351), plus `useOnLive` (:302) — every publish ANYWHERE triggers `checkFresh` (:274-288) → throttled-20s full `GET /api/feed?viewerRequired=1` per open feed tab. The `*` handler already sees INSERT events and runs the same freshness check. Fix: DELETE the INSERT PUBLISHED channel (:294-299 + its cleanup/unsubscribe), keeping the `*` channel + `useOnLive` exactly as-is. Verify by reading :332-350 that INSERT events are handled there before deleting. Result: one channel, one checkFresh path, zero behavior loss.

- [ ] **Step 2: F-PERF-003 — window slide composition (`FeedSnap.tsx:66-89`)**

The whole (unbounded) `videos` array maps to `VideoSlide`s — only `<video>` is windowed (`shouldMount` ±1, :72) so DOM/commit cost grows for the whole session. Fix: render slide SHELLS + overlays only for `|i - liveIndex| <= 2` (k=2: covers snap-scroll neighbors ±1 plus one preload shell); outside the window render a placeholder with the same outer box (poster image + correct aspect/height — the scroll geometry must not change). Keep `areSlidePropsEqual`, keep snap positions identical, keep `shouldMount` logic untouched. **Do NOT trim the `videos` array** — windowing bounds the DOM; trimming would shift scroll anchoring (record this variant decision in the report: DOM bounded by window, array memory accepted).

- [ ] **Step 3: Verify + commit**

Run: `npm run typecheck` → 0. `npm run lint` → 0. `npm run test` → green. **Run: `npm run test:visual` → must pass with ZERO updated baselines** (if a feed snapshot diffs, your windowing changed visible pixels — fix the window/placeholder, never the baseline).

```bash
git add src/features/feed/useFeedRuntime.ts src/features/feed/FeedSnap.tsx
git commit -m "perf(sp2): one feed realtime trigger + windowed slide composition"
```

---

## Wave 6 — controller: DB migrations, fonts, investigations (serial — run AFTER agent waves so all code-side reports exist)

**Precondition:** every agent wave gate green. DB applies use the safe runner (Supabase SQL editor / MCP `execute_sql` — additive-only except the logged CTRL-BUG-010 scrub).

### Task 16: alerts stack end-to-end — migration + 3 routes (CTRL-BUG-001 / PERF-019)

**Files:**
- Create: `supabase/migrations/202610080001_saved_product_alerts_contract.sql`
- Modify: `src/app/api/alerts/route.ts`, `src/app/api/alerts/[id]/route.ts`

**Interfaces:**
- Consumes: real schema `saved_product_alerts(id bigint, user_id text, product_link_id text, alert_type CHECK(price_drop|new_video|doubt_answered), active, created_at, UNIQUE(user_id,product_link_id,alert_type))` — NO target_price, NO FK to ProductLink; client contract: POST `ProductCta.tsx:59-62` sends `{productId, targetPrice}`, GET/DELETE consumer `AlertsClient.tsx:13,27,54,127` expects `{id, productId, targetPrice, createdAt, ProductLink:{id,title,price,imageUrl}}`.
- Produces: `target_price` column + user index + (conditionally) FK — all additive; routes match the client contract exactly.

- [ ] **Step 1: pre-validate types (read-only)**

Via safe runner: `SELECT a.atttypid::regtype::text FROM pg_attribute a WHERE a.attrelid = '"ProductLink"'::regclass AND a.attname='id' AND NOT a.attisdropped;` and the same for `saved_product_alerts.product_link_id`. Record both. ALSO confirm `ProductLink.id` values the client sends (productId) are same-typed (uuid vs text).

- [ ] **Step 2: write the migration (hand-authored, additive)**

```sql
-- SP2 CTRL-BUG-001/PERF-019: saved_product_alerts client-contract columns
ALTER TABLE public.saved_product_alerts ADD COLUMN IF NOT EXISTS target_price text;
CREATE INDEX IF NOT EXISTS idx_saved_alerts_user_created
  ON public.saved_product_alerts (user_id, created_at DESC);
-- FK ONLY if Step 1 types match (uuid→uuid or text→text). If they do NOT match,
-- SKIP the constraint (log the decision) and enforce existence in POST via a
-- ProductLink select instead — never alter a live column type to force an FK.
ALTER TABLE public.saved_product_alerts
  ADD CONSTRAINT fk_saved_alerts_product_link
  FOREIGN KEY (product_link_id) REFERENCES public."ProductLink"(id)
  ON DELETE CASCADE;
```
(Adjust/omit the FK per Step 1 evidence.)

- [ ] **Step 3: apply via safe runner**

Execute the migration file's SQL. Expected: statements succeed or fail cleanly BEFORE partial application (run column+index first, constraint second). No data touched.

- [ ] **Step 4: rewrite GET/POST to the client contract (`alerts/route.ts`)**

- GET: select `id, product_link_id, target_price, created_at, ProductLink(id,title,price,imageUrl)` (FK now exists for the embed — if Step 1 skipped the FK, select ProductLink rows separately and join in JS) → MAP to `{id, productId, targetPrice, createdAt, ProductLink}` for `AlertsClient`.
- POST: insert `{user_id, product_link_id: productId, alert_type: "price_drop", target_price}`; on unique violation (23505) return 200 with the existing row (not 500).
- WIDEN the error guard: match `PGRST204`, `42703`, AND `Could not find the` (PostgREST's wrong-column message never matched the old `does not exist` guard — that's exactly why prod 500'd).

- [ ] **Step 5: fix DELETE (`alerts/[id]/route.ts`)**

`.eq("userId", …)` → `.eq("user_id", user.id)` (also `.select()` the deleted row so the 404-vs-204 path still works).

- [ ] **Step 6: live round-trip (disposable-account pattern — approvals ⑫)**

Local dev (junctioned or temp copy): service-role `createUser` → set `onboardingCompletedAt` → `signInWithPassword` → cookie `sb-<ref>-auth-token` = `base64-`+base64url(session JSON) → POST `/api/alerts` `{productId, targetPrice}` → expect 200 + row; GET → expect the mapped shape with `ProductLink`; duplicate POST → 200 (existing row); DELETE `/api/alerts/{id}` → 204; DELETE again → 404. Paste all five responses in the report. **Purge the account** (AuditLog/UsageCounter/User/auth user) per the established pattern.

- [ ] **Step 7: Commit (code only — migrations are repo files too)**

```bash
git add supabase/migrations/202610080001_saved_product_alerts_contract.sql src/app/api/alerts
git commit -m "db(sp2): saved_product_alerts contract columns + routes match client (fixes prod 500)"
```

### Task 17: JWT leak — function replacement + one-time scrub (CTRL-BUG-010)

**Files:**
- Create: `supabase/migrations/202610080002_accept_legal_no_header_blob.sql`

**Interfaces:**
- Consumes: live function body = `supabase/migrations/202608150008_accept_legal_role_guard.sql` (last `CREATE OR REPLACE` wins; signature `(uuid,uuid,text,text)`; leak at :48: `NULLIF(current_setting('request.headers', true), '')` into `ip_address`; REVOKE/GRANT at :70-71).
- Produces: same function signature (no caller changes), `ip_address` = bare IP or NULL, `user_agent` = real UA or NULL; ZERO `LIKE '{%'` rows remain.

- [ ] **Step 1: pre-validate (read-only — abort rather than half-apply)**

```sql
SELECT count(*) FROM public.user_agreement_acceptances WHERE ip_address LIKE '{%';
SELECT ip_address::jsonb ? 'cf-connecting-ip' AS has_cf, ip_address::jsonb ? 'x-forwarded-for' AS has_xff,
       ip_address::jsonb ? 'user-agent' AS has_ua
FROM public.user_agreement_acceptances WHERE ip_address LIKE '{%' LIMIT 1;
SELECT count(*) FROM public.user_agreement_acceptances
WHERE ip_address LIKE '{%' AND jsonb_typeof(ip_address::jsonb) <> 'object';
```
Gate: total > 0, sample confirms key names (expect `cf-connecting-ip` + `user-agent`), non-object count = 0. Any non-object row ⇒ STOP, log, decide with the controller before proceeding.

- [ ] **Step 2: write the migration (full function body copied from `202608150008`, ONLY the INSERT's header handling changes)**

```sql
CREATE OR REPLACE FUNCTION public.accept_legal_version(...)
-- body verbatim from 202608150008_accept_legal_role_guard.sql, with:
--   DECLARE … v_headers text; v_ip text; v_ua text;  (inside a nested block)
--   BEGIN
--     v_headers := NULLIF(current_setting('request.headers', true), '');
--     v_ip := coalesce(nullif(v_headers::jsonb->>'cf-connecting-ip',''),
--                      nullif(v_headers::jsonb->>'x-forwarded-for',''));
--     v_ua := nullif(v_headers::jsonb->>'user-agent','');
--   EXCEPTION WHEN others THEN v_ip := NULL; v_ua := NULL;
--   END;   -- JSON cast can never abort an acceptance
--   INSERT … (…, ip_address, user_agent) VALUES (…, v_ip, v_ua)   -- user_agent column now written
-- then the REVOKE/GRANT lines from 202608150008:70-71 verbatim.

-- One-time scrub (LOGGED EXCEPTION to additive-only — touches ONLY these two columns,
-- deletes nothing, no schema change):
UPDATE public.user_agreement_acceptances a
SET ip_address = CASE
       WHEN a.ip_address::jsonb->>'cf-connecting-ip' IS NOT NULL
         THEN a.ip_address::jsonb->>'cf-connecting-ip'
       WHEN a.ip_address::jsonb->>'x-forwarded-for' IS NOT NULL
         THEN split_part(a.ip_address::jsonb->>'x-forwarded-for', ',', 1)
       ELSE NULL END,
    user_agent = coalesce(a.user_agent, a.ip_address::jsonb->>'user-agent')
WHERE a.ip_address LIKE '{%';
```
(function + UPDATE in the same file; apply in ONE execution — function replace then scrub, both or neither.)

- [ ] **Step 3: apply via safe runner**

Execute. Expected: function replaced; UPDATE rowcount = Step 1's total count.

- [ ] **Step 4: verify zero residue + live accept**

```sql
SELECT count(*) FROM public.user_agreement_acceptances WHERE ip_address LIKE '{%';   -- must be 0
SELECT count(*) FROM public.user_agreement_acceptances WHERE user_agent IS NULL;     -- record, not a gate
```
Then disposable-account live accept: sign in → `POST /api/legal/consent` grant flow (or the accept route) → expect 200 → row: `ip_address` = the IP, NOT a JSON blob; `user_agent` = UA. Purge the account.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/202610080002_accept_legal_no_header_blob.sql
git commit -m "db(sp2): accept_legal_version stops persisting request-header JWTs + scrub (CTRL-BUG-010)"
```

### Task 18: perf indexes after row-count verification (PERF-013 index half, PERF-011 index half)

**Files:**
- Create: `supabase/migrations/202610080003_perf_indexes.sql`

**Interfaces:**
- Consumes: Task 2's following-feed query shape (RPC `get_my_following_ids` / `.in()` pattern) + Task 4's admin report listing filter/sort columns (read its report; expect `Video(status, createdAt)`).
- Produces: `CREATE INDEX IF NOT EXISTS` only — no table/function changes.

- [ ] **Step 1: evidence first (read-only)**

```sql
SELECT reltuples::bigint FROM pg_class WHERE relname IN ('Follow','Video','Feed');  -- sizes
EXPLAIN (ANALYZE, BUFFERS) <the actual following-feed query text from loadFeed.ts / the RPC body>;  -- seq scan?
```
Only add an index whose target query shows a seq scan/miss on a table large enough to matter (or is trivially cheap to add — tables here are small; state the row counts in the report either way).

- [ ] **Step 2: write + apply (CONCURRENTLY where the table is >10k rows; plain otherwise)**

Expected candidates (verify against Step 1 + Task 4's report before writing):
```sql
CREATE INDEX IF NOT EXISTS idx_follow_followee_follower ON public."Follow" (followeeId, followerId);
CREATE INDEX IF NOT EXISTS idx_video_status_created ON public."Video" (status, "createdAt" DESC);
```
(column names MUST match real schema — check `information_schema.columns` first; quote-case matters.)

- [ ] **Step 3: re-EXPLAIN → expect index hit; record before/after timings**

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/202610080003_perf_indexes.sql
git commit -m "db(sp2): composite indexes for following-feed + admin video scans"
```

### Task 19: remove unused Geist_Mono from the main app (CTRL-BUG-003 main half)

**Files:**
- Modify: `src/app/layout.tsx` (:91-95 font import members, :175 `${geistMono.variable}`)

- [ ] **Step 1: remove `Geist_Mono` from the `next/font/google` import, delete the `geistMono` const, remove `${geistMono.variable}` from the html className**

`geistSans` and `${geistSans.variable}` stay EXACTLY as-is (FONT INVARIANT: `next/font/google` import + `html className geistSans.variable` + `typography.fontFamily.sans[0]==var(--font-geist-sans)`). Zero consumers of `--font-geist-mono` already proven (ledger); Tailwind `--font-mono` = system ui-monospace stack → pixel-identical.

- [ ] **Step 2: invariant + verify**

Run: `node -e "const t=require('fs').readFileSync('src/design-system/typography.ts','utf8'); if(!t.includes('var(--font-geist-sans)')) process.exit(1)"` → pass. `npm run typecheck` → 0. `npm run lint` → 0. Grep `geist-mono|Geist_Mono|geistMono` in `src/` → zero hits.

- [ ] **Step 3: Commit**

```bash
git add src/app/layout.tsx
git commit -m "perf(sp2): drop zero-consumer Geist_Mono preload from main app (CTRL-BUG-003)"
```

### Task 20: investigations with evidence-first outcomes (CTRL-BUG-004, CTRL-BUG-007 Reticle half, CTRL-PERF-004, CTRL-PERF-005)

**Files (as diagnosed):** candidates `src/middleware.ts` (`buildCsp`), `src/app/layout.tsx` (:191-193 ReticleDev), `src/app/api/me/route.ts` / whichever route 401s, nav link call sites.

- [ ] **Step 1: CTRL-BUG-004 — identify the logged-out 401s on `/login` (401 ×2 per probe)**

Run a logged-out probe (fresh context, no cookies): open `/login`, capture the EXACT URLs + statuses of every failing request (network log). For each 401-ing endpoint decide by evidence: (a) caller should not fire for anonymous users → gate the caller (e.g. skip when no session/no consent), or (b) endpoint should answer 200-with-null for anonymous (e.g. `/api/me` returning `{user:null}` instead of 401 IF its consumers treat null gracefully — read AnalyticsTracker:36 first). Choose the smaller correct change; NEVER weaken auth on a non-vanity endpoint (401 on genuinely protected APIs stays 401 — those are not this finding; the finding is red console errors for normal logged-out visitors). Record the diagnosis table in the report.

- [ ] **Step 2: CTRL-BUG-007 Reticle half — dev CSP allowlist + render gate**

(a) `buildCsp` (`src/middleware.ts`): when `process.env.NODE_ENV === "development"`, append `ws://localhost:4400 ws://127.0.0.1:4400` to `connect-src` (dev-only string concat — the prod CSP must be byte-identical when NODE_ENV is production; verify by reading the built CSP in both modes or unit-asserting the dev branch). (b) `src/app/layout.tsx:191-193`: render `<ReticleDev>` only when BOTH `RETICLE_TOKEN` and `RETICLE_ROOT` are set (optional chaining/guard — no crash when unset). The `[boot] resolution failed` half is already handled in Task 6 (dev timeout scaling).

- [ ] **Step 3: CTRL-PERF-004 — prefetch aborts: measure, act only with evidence**

~8–12 RSC prefetches/page, 4–6 `net::ERR_ABORTED` per nav. Hypothesis to test: aborted prefetches are standard Next viewport-culling (component unmount cancels in-flight prefetch — zero server work beyond what was already started) vs. genuinely wasted `force-dynamic` invocations. Method: local dev, load a page, capture server-side request logs for prefetch flights (`?_rsc=`), compare against the DOM's `<link rel=prefetch>` set and which navigations actually consume them. OUTCOME RULE: if aborts are normal cancellation of already-necessary prefetches → mark `CTRL-PERF-004 = WAIVED (standard Next prefetch lifecycle; no measurable waste)` with the numbers. Only if specific never-consumed dynamic prefetches prove costly, add `prefetch={false}` to those exact links (list them). Either outcome is acceptable; an evidence-free "fix" is not.

- [ ] **Step 4: CTRL-PERF-005 — first-view transfer (2.0–2.1MB / 63–69 resources)**

Parse the probe outputs (shell `.out` files for `liveprobe`/`perfprobe` — top resources by transfer size, plus the earlier `res=67 2094KB` sample). Classify each top contributor: (a) code waste (unused/oversized JS/CSS — cite bundle evidence from `next build` output or source), (b) content-by-design (imagery, fonts used, video posters — NOT Bunny: never attribute to CDN), (c) prefetch/optional (gated elsewhere). Cut ONLY class (a) with per-item evidence (e.g. a large library imported for one component → dynamic import). Target: measurable KB reduction on the settings-class first view; record final numbers. If everything lands in (b)/(c), the outcome is documented-as-designed — also acceptable with evidence.

- [ ] **Step 5: Verify + commit (only if code changed)**

`npm run typecheck` → 0; `npm run lint` → 0; dev CSP check: console shows NO `ws://localhost:4400` violation locally; production CSP unchanged (grep the built output or assert in a test).

```bash
git add <changed files only>
git commit -m "fix(sp2): logged-out 401 noise, dev reticle CSP, prefetch/transfer evidence outcomes"
```

---

## Wave 7 — verification, gate, closure (controller, serial)

### Task 21: probe suite + flow verification (all fix claims re-proven locally)

**Setup:** sync the temp dev copy (`robocopy <repo> C:\Users\venug\AppData\Local\Temp\opencode\dev /MIR /XD .next node_modules .git .superpowers /XF *.tmp.mjs`) — or run from the junctioned repo if Task 1's rollout completed — then start dev on :3001 (or :3000). Disposable account: create → measure → purge (approvals ⑫).

- [ ] **Step 1: network-count assertions (G3 evidence)** — logged-in load of `/settings`: capture request log and assert:
  - `/api/flow/state` → **0** (marker skip, Review Focus #2)
  - `/api/legal/status` → **1** (was 2); `/api/legal/consent` → **1**
  - `/api/vitals` → **≤1 total across the whole page session** (was 3–4)
  - `get_unread_notification_count`-backing requests → **1** (was 3)
  - `/api/me` → **≤1**
  Record before/after counts in the report.
- [ ] **Step 2: CTRL-BUG-009 retest at desktop viewport** — 1280×800, logged-in: click every `/settings` sidebar section link → all navigate (this clears the mobile false-positive caveat).
- [ ] **Step 3: bug-flow probes** — `/login?error=rate` shows message; `/login?error=google` shows message; `/login?message=password-updated-sign-in` shows confirmation; deep-link `/search/results?q=test` keeps `q`; saved empty state shows its CTA; `PATCH /api/notifications {markAllRead:true}` → 200 and unread=0 after refetch; alerts GET/POST/DELETE round-trip (if not already pasted in Task 16).
- [ ] **Step 4: feed/video interaction probe** — 390×844: scroll 10 slides, product dock tap → expect exactly **1** `GET /api/products/*/clicks` per active slide (was per mounted slide), **0** from the desktop rail; like, open comments, share sheet; `/video/[id]`: mute×5 → no rebuffer, progress bar advances, Top/New comment sort works with real likes.
- [ ] **Step 5: freeze-mechanism reproofs (G1/G2/G6)** —
  - logged-out + logged-in desktop cold nav across the 9 probe pages: no `pageerror` (React #418 gone, `[alerts]` 500 gone), no `[boot] resolution failed` in dev console, no `ws://localhost:4400` CSP violation;
  - consent flow: fresh no-consent session → PreferencesDialog still blocks until Accept (semantics UNCHANGED), after Accept every control clickable; PUM failure state: force a failing accept (dev: block the route via `page.route`) → overlay shows error + Retry (still blocking — no dismissal path added);
  - budget-device/cold-load pass (`perfprobe` settings): record wallLoad + round count vs the 14.2s / ~20-round baseline (G4).
- [ ] **Step 6: statuses** — controller writes `FIXED(evidence: …)` for every ID proven here; any failure → fix in place (same task) and re-probe; NEVER mark FIXED without pasted output.

### Task 22: full completion gate (G7 — no task is "done" without this)

Run in order, ALL must pass, `test:visual` with **ZERO** baseline updates:

```bash
npm run typecheck:all
npm run lint
npm run test
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm run test:visual          # zero updated snapshots — an unexpected diff is a regression
```
Plus the release build in the temp copy (OneDrive rule): `robocopy <repo> C:\Users\venug\AppData\Local\Temp\opencode\buildcheck /MIR /XD .next node_modules .git .superpowers /XF *.tmp.mjs` → junction `node_modules` → `npm run build` in `buildcheck` → expect exit 0.

- [ ] Any red → fix (do not touch baselines to silence a diff) → re-run the full list from the top.
- [ ] Record the complete pass output (or the fix+re-pass trail) in the report.

### Task 23: closure — ledger, docs, cleanup, SINGLE push, post-push canary

- [ ] **Step 1: ledger closure (controller is the only writer)** — every findings-table row ends `FIXED(evidence: …)` or `WAIVED(reason: …)`; apply the pre-decided waivers verbatim: `CTRL-BUG-008` = WAIVED (blocking consent dialog is the user's own consent workstream by design; accepting unfreezes — evidence in Decision section), `CTRL-FLOW-001` = logged decision (121/124 pending is correct product behavior), `BUG-008` = WAIVED (guard present :74, already updated), `CTRL-OBS-*` = noted. Add a final "SP2 completion" section: per-wave outcomes, G1–G7 measured results (before/after numbers from Task 21), the two accepted micro-differences from Task 6 Step 1, Task 15's windowing-only variant, and any remaining-open items with reasons (target: zero OPEN).
- [ ] **Step 2: docs** — AGENTS.md: one Deploy-notes line is already added by Task 1; add a one-line SP2 note under Commands or Deploy notes pointing at this campaign's spec (e.g. perf contract: `/api/flow/state` skipped on flow-guarded docs, one vitals beacon, one unread store). NO DESIGN.md changes (rendering is pixel-identical).
- [ ] **Step 3: cleanup** — delete probe scripts: `liveprobe.tmp.mjs`, `interact.tmp.mjs`, `consentprobe.tmp.mjs`, `swprobe.tmp.mjs`, `perfprobe.tmp.mjs` (repo root). `git status` must show NO stray untracked files beyond expected ones (no `.next_stale*`, no env files, no `*.tmp.mjs`).
- [ ] **Step 4: re-read `docs/security/GITHUB-PUSH-GUIDELINES.md`**, then stage EXPLICIT paths only (never `git add -A`): all committed tasks should already be committed individually; verify `git log --oneline origin/main..HEAD` lists the expected conventional commits and `git diff --stat origin/main..HEAD` contains no `.env*`, no keys, no probe scripts.
- [ ] **Step 5: single push** — `git push` (ONE push, per approvals ③; hook + gitleaks run automatically — if blocked, stop and remediate, never bypass).
- [ ] **Step 6: post-push canary (live, fast)** — logged-out desktop: `/login` loads clean (no red 401s if Task 20 fixed them, no `[alerts]` 500 anywhere); logged-in disposable account on `/settings`: `/api/flow/state` absent from the network log, `/api/legal/status` ×1, alerts page loads; production CSP has no dev-only reticle entries. Record timings. If a canary fails → fix forward as a NEW commit + push ONLY on red (the single-push rule covers the planned campaign; a hotfix is not a second planned push — log the judgment in the ledger).
- [ ] **Step 7: stop** — all goals met or every remainder ledgered with a reason. Report final G1–G7 table to the user.

---

## Coverage map (every ledger ID → owning task — controller checks this before Task 23 closes)

| Ledger IDs | Task | Ledger IDs | Task |
|---|---|---|---|
| CTRL-ENV-001/002/003 | 1 | F-BUG-001, F-BUG-002, F-PERF-001/002/007/008, F-REFACTOR-001 | 11 |
| PERF-001/005/007/009/013(code)/014 | 2 | F-PERF-005/006, F-FLOW-006 | 12 |
| PERF-002/003/004/006/008/015/017/018, CTRL-PERF-001 | 3 | F-FLOW-002/003/004, F-BUG-003/005/006, F-DEAD-001/002/004, F-REFACTOR-002, PERF-UI-010 | 13 |
| PERF-010/011/012/016, CTRL-BUG-003(admin) | 4 | F-BUG-004, F-FLOW-001/005 (F- prefix) | 14 |
| PERF-UI-001/002, B FLOW-001 | 5 | F-PERF-003, F-PERF-009 | 15 |
| PERF-UI-003/004, CTRL-BUG-007(AppBoot half) | 6 | CTRL-BUG-001, PERF-019 | 16 |
| PERF-UI-005, F-PERF-004, F-DEAD-003 | 7 | CTRL-BUG-010 | 17 |
| PERF-UI-006/011, BUG-001(≡CTRL-BUG-002/006), BUG-002, BUG-007, DEAD-002, REFACTOR-001/002 | 8 | PERF-013(index), PERF-011(index) | 18 |
| PERF-UI-007/008, BUG-005, B FLOW-003 | 9 | CTRL-BUG-003(main) | 19 |
| BUG-003/004/006/009, DEAD-001, B FLOW-002, PERF-UI-009 | 10 | CTRL-BUG-004, CTRL-BUG-007(Reticle), CTRL-PERF-004/005 | 20 |
| CTRL-BUG-009 retest → 21 · CTRL-BUG-008 / CTRL-FLOW-001 / BUG-008 / CTRL-OBS-* → pre-decided waivers in Task 23 · CTRL-PERF-006 → G4 measured in Task 21 · CTRL-PERF-002/003 ≡ PERF-UI-001/002/003 | 21/23 | | |

**Rule:** Task 23 Step 1 fails if any row in the ledger's findings tables has no owner above and no waiver.

## Plan self-review (writing-plans checklist)

- [ ] Header states goal/architecture/tech stack/spec/global constraints/review focus — ✓ (top of file; 15 constraints verbatim from spec §binding rules; 6 review-focus items each pinned to a task step).
- [ ] Every task has Files/Interfaces/Steps with checkboxes — ✓ (23 tasks); code given for non-trivial changes (Task 1 script, Task 6 marker + middleware sketch, Task 16/17 SQL); 1–3 line edits given as exact line-anchored change content (file:line + exact replacement instruction).
- [ ] No placeholders — ✓ (every step names exact files/lines from the ledger; findings whose internals must be read first instruct "read X first, pick by evidence" with the decision rule stated — no `TODO`, no "add code here").
- [ ] Global constraints obeyed — ✓ (force-dynamic untouched, consent semantics untouched, additive-only + one logged exception, Bunny never cited, pixel-identical rendering gates in Waves 4/7, Phase-1 rules).
- [ ] TDD where meaningful — ✓ (new behaviors: Task 5 PUM states, Task 6 AppBoot marker, Task 7 single-fetch pin — test-first steps; runtime-parallelization fixes verified by probes/round-count assertions instead).
- [ ] Review-focus pins — ✓ (6 items; each has a step number that produces its evidence).
- [ ] Ownership disjoint per wave; useFeedRuntime line-range split across sub-waves — ✓ (wave map + sub-wave rule).
- [ ] One push at end, explicit paths only, probe scripts never staged — ✓ (constraint 11, Task 23 Step 3–5).
- [ ] Execution handoff: method PRE-DECIDED by approvals ⑩ (parallel subagents, 2–3 cap, controller single-writer merges, controller re-verifies every closure) — invoke `subagent-driven-development` and run waves per this plan; no user review gate (user asleep, full autonomy granted).
