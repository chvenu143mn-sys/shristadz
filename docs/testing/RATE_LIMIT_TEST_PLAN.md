# Rate Limit Test Plan

Covers the two-app, method-aware rate-limiting system: unit tests, integration
tests, the route-coverage gate, and live end-to-end verification.

Companion docs: `docs/security/RATE_LIMITING.md` (architecture) and
`docs/security/ADMIN_RATE_LIMIT_MANAGEMENT.md` (operator guide).

## Scope

| Layer | What it proves |
| --- | --- |
| Unit — registry | Route inventory, key derivation, method matching, HEAD→GET, summaries |
| Unit — policy loaders | Resolution order, caching, failure fallback, validation bounds |
| Unit — scope/bucket | Scope → bucket-key mapping, namespace separation, method isolation |
| Integration | Enforcement end-to-end with a fake DB + fake store |
| Gate | Every route file on disk is classified and has a policy per method |
| E2E | Real dev servers: override → 429 → tighten → restore, with audit |

## 1. Automated suites

### Root app (`src/`)

```bash
npx vitest run src/lib/rate-limit-registry.test.ts
npx vitest run src/lib/main-rate-limit-policy.test.ts
npx vitest run src/lib/rate-limit.test.ts          # store / ip / response helpers
```

| File | Assertions |
| --- | --- |
| `rate-limit-registry.test.ts` | key derivation, `matchRoute` longest-pattern + exact-method precedence, HEAD→GET, `definitionsForKey` ordering, no duplicate `(app, key, method)`, summary counts |
| `main-rate-limit-policy.test.ts` | dev override ignored in production, DB row wins over default, `*` fallback, disabled row → default, DB error → default + 5 s failure cache, malformed row → default, cache invalidation |

### Admin app (`apps/admin/`)

```bash
cd apps/admin
npx vitest run --config vitest.config.ts
```

| File | Assertions |
| --- | --- |
| `rate-limit-config.test.ts` | registry adapter: one spec per key, `routeKeyFromPath` with/without method, method list per key, no stale legacy keys |
| `rate-limit-policy.test.ts` | two-app resolution, `listAllPolicies` filters, orphan detection, `validatePolicyInput` bounds (limit, window, scope, admin category, unknown key, unregistered method), upsert/delete branching per table |
| `rate-limit-scope.test.ts` | bucket-key shape for all four scopes × both identities, method in every key, `rl:admin:` namespace |
| `rate-limit-enforcement.integration.test.ts` | route policy enforced through `requireAdminWithRateLimit`, 429 headers, disabled row falls through to default |

Full-suite counts at last run are recorded in the Evidence section below; only the
commands above are re-runnable gates.

**Run the admin suite from the repo root too, not only from `apps/admin`.** The root
`package.json` `test` script is `vitest run && vitest run --config
apps/admin/vitest.config.ts`, so CI executes it with cwd = repo root. Any admin test
that resolves paths from `process.cwd()` silently reads the MAIN app's tree there —
this is exactly how `rate-limit-config.test.ts` failed in CI while passing locally
(fixed by probing both candidate roots; see the file). Verify both ways:

```bash
npx vitest run --config apps/admin/vitest.config.ts   # from repo root — CI's form
cd apps/admin && npx vitest run                       # developer's form
```

## 2. Route-coverage gate

```bash
npm run verify:rate-limits          # writes reports/rate-limits/coverage.{json,md}
node scripts/rate-limit-coverage.mjs --no-report   # CI / pre-commit form
```

Expected: `98 main + 62 admin route files fully classified (118 + 99 method policies)`.

**Negative test (must be re-run after any change to the gate):** add a throwaway route

```bash
# create src/app/api/zz-probe/route.ts exporting GET, then:
node scripts/rate-limit-coverage.mjs --no-report   # MUST fail: UNCLASSIFIED + NO POLICY
# delete the probe; re-run; MUST pass
```

The gate is also wired into the pre-commit hook (only when a staged change touches
`src/app/api/**`, `apps/admin/src/app/api/**`, or the registry) and into CI.

## 3. Live end-to-end verification

Three scripts, all against **real dev servers**, no mocks.

### Setup

```bash
# 1. Migration must be applied (creates main_rate_limit_policies + reconciles admin seeds)
#    Applied via Supabase SQL editor / MCP — never an ORM push.
#      supabase/migrations/202610300001_main_rate_limit_policies.sql
# 2. Env: root .env.local has UPSTASH_REDIS_REST_URL/TOKEN, NEXT_PUBLIC_SUPABASE_URL,
#    SUPABASE_SERVICE_ROLE_KEY. apps/admin/.env.local additionally has
#    ADMIN_ACCESS_KEY.
# 3. Admin dev server
cd apps/admin && npm run dev            # :3001
# 4. Main dev server (separate terminal, repo root)
npm run dev                             # :3000, inherits root .env.local / Upstash
```

On OneDrive, run the dev servers from the junctioned temp copy described in
`AGENTS.md` if `.next` corruption appears.

### 3a. `node scripts/verify-rl-e2e-method-aware.mjs`

Admin app, both namespaces.

| Step | Check |
| --- | --- |
| 3 | `GET /api/admin-rate-limits` reachable (200); `summary.main > 0` and `summary.admin > 0`; registry reports both apps |
| 4 | Cleanup: no leftover `users:GET` / `users-plan-grant:POST` overrides |
| 5 | Override `users:GET` → 2/min; hammer; ≤ 2 OK **and** a 429; 429 carries `Retry-After`, `X-RateLimit-Limit: 2`, `X-RateLimit-Policy: admin:users:GET` |
| 5 | A `POST /api/users` after the GET bucket is exhausted is **not** 429; Redis shows two DISTINCT buckets — `…rl:admin:users:GET` and `…rl:admin:users-plan-grant:POST:{userId}` (the admin app emits `X-RateLimit-*` only on the 429 path, so the store is the evidence, not a response header) |
| 6 | A `main` policy lands in `main_rate_limit_policies`; `admin_rate_limit_policies` has **no** `feed:GET` row; the row lists under `app=main` with `hasOverride` |
| 7 | `admin_audit_log` has `rate-limit.policy.upsert` for `admin:users:GET` with `resource_type` = table and `after.limitCount == 2` |
| 8 | DELETE removes both overrides and the main row; defaults return |

### 3b. `node scripts/verify-main-rl-e2e.mjs`

Main app enforcement through `src/middleware.ts`, target `/api/health` (key
`health`, GET, default 60/min IP).

| Step | Check |
| --- | --- |
| 1 | Baseline 60/min: ~60 OK, ≥ 5 × 429 of 70 requests |
| 2 | Write a `main` override (limit 3) — via the admin API when `ADMIN_COOKIE` is set, otherwise a direct DB row |
| 3 | After the 30 s TTL: ≤ 3 OK, ≥ 4 × 429; 429 carries `Retry-After`, `X-RateLimit-Limit: 3`, `X-RateLimit-Policy: main:health:GET` |
| 4 | Redis `SCAN *rl:main:health:GET*` returns only `rl:main:` keys, never `rl:admin:` |
| 5 | DELETE the override; after the TTL, 10/10 OK (default restored) |

Notes:
- Steps 1, 3 and 5 each wait ~31 s for the main app's 30 s policy cache TTL.
- **Fixed-window gotcha (learned the hard way — twice).** The Redis store is a
  fixed window aligned to the wall-clock minute
  (`rl:{minuteStartMs}:rl:main:{route}:{METHOD}:{scope}:{id}`), so a burst can
  straddle a boundary and have the counter reset mid-run.
  **Bounding concurrency does NOT prevent this** — `concurrency: 10` limits
  parallelism, not duration: 70 requests still take ~3.3 s, so a burst started in
  the last ~3.5 s of a minute splits across two windows. This was measured live
  on the same endpoint, same burst size:

  | Burst began | Result | Window key |
  | --- | --- | --- |
  | 40.5 s into the minute | 60 OK / 10 blocked (limit is 60) | 1 window, counter 70 |
  | 58.8 s into the minute | **70 OK / 0 blocked** | 1 window, counter **50** |

  The limiter was correct in both runs; only the second *measurement* was
  invalid. All three verifiers therefore call `alignToWindowStart(60)` — sleeping
  until the minute rolls over — before every burst. If you see an OK-count that is
  too high, check the burst's start offset inside the minute first; do not
  conclude the limit is weak. The admin app amplifies the effect: it answers in
  ~700 ms (proxy ~260 ms + app ~400 ms), so 70 sequential requests span ~49 s.
- Run against `localhost:3000`. Pointing it at production is possible but must be an
  explicit decision — it writes and deletes a real policy row.
- `UPSTASH` env must be present in the **root** `.env.local`; without it the main app
  falls back to in-memory counters and cross-request behaviour still works within one
  instance, but the gate aborts if the Redis REST URL is missing.

### 3c. `node scripts/verify-rl-e2e.mjs`

The original single-app flow (gate unlock → magiclink session → policy CRUD → hammer →
audit → restore). Kept as a regression check that the pre-existing admin path still
works after the method-aware rewrite. Target `/api/users`.

## 4. Browser verification (admin panel)

**Three parts. Part A was executed in the 2026-10-31 session; part B is a real
browser click-through against the running admin app; part C is the automated
component test that keeps the same assertions running in CI.**

### A. Gate + session gating (executed 2026-10-31, Chromium via the OpenCode browser)

Driven against the running admin app on `localhost:3001`:

1. Un-gated request to `/security/rate-limits` and `/login` → **404**. The panel
   is not disclosed at all before the gate cookie exists.
2. `POST /gate` with `Authorization: Bearer <key>` → **303** with a one-time,
   120 s, UA-bound token; `/gate/unlock` renders **200** meanwhile.
3. Consuming the token in the **browser** (same UA it was minted for) sets the
   HttpOnly `gn_admin_gate` cookie and lands on `/login`, which renders normally.
   This confirms the secret never needs to travel in a URL.
4. With the gate cookie but **no admin session**, `/security/rate-limits`
   redirects to `/login` — gate-passed ≠ authenticated. The panel never renders
   for a merely gate-cleared client.
5. The gate is **UA-bound**: a token minted for one User-Agent is rejected when
   presented by another, so the ticket cannot be replayed between clients.

### B. Console interaction — real browser click-through (executed 2026-10-31)

`node scripts/verify-rl-console-ui.mjs` — Chromium driven by Playwright against the
running admin app on `localhost:3001`, with a **real admin session** (magic-link OTP
via the service role) and a **real gate cookie** (Playwright `context.addCookies`,
which can set the HttpOnly `gn_admin_gate` and chunked `sb-*` cookies). Unlike an
HTTP-level script, every interaction here is a genuine click/select/fill in the
rendered UI, and each filter change is bound to the API response it triggers.

**Result: 20/20 PASS.** The checks, in order:

1. The console loads on the admin session (never `/login`) and renders its heading,
   plus **registry coverage** `98 main-app patterns / 118 method policies · 62 admin
   patterns / 99 method policies`.
2. **Application filter** → `main`; every rendered row's app cell is `main` and the
   request carried `app=main`.
3. **Method filter** → `DELETE`; every rendered row is `DELETE` and the request
   carried `method=DELETE`.
4. A multi-method route (`webhooks`, admin) renders **one row per method**
   (`GET` + `PATCH`) with the same route key.
5. Opening the `health`/`GET` row previews `60 req / 60s · scope ip · DB override`
   with `Hardcoded default: 60 req / 60s · scope ip`.
6. Editing the limit to `45` repaints the preview immediately (`45 req / 60s`);
   switching the override **off** falls back to `60 req / 60s · scope ip · hardcoded
   default`.
7. **Save** (limit `120`, note added) closes the sheet, the row reloads as **`DB
   Override`** with `120 req / 60s`, and the row is confirmed present in
   `main_rate_limit_policies` (`enabled=true`, `limit_count=120`, `window_seconds=60`,
   `scope=ip`).
8. **Reset** (confirm accepted) returns the row to `Default` / `60 req / 60s`,
   the reset button disappears, and the DB row is confirmed gone.
9. **Source filter** → `orphaned` sends `status=orphaned` and shows the empty state.

Cleanup is part of the script: a `finally` block issues the DELETE **through the real
API** (not a direct DB delete) and then re-reads the table. Final run:
`cleanup DELETE: status=200`, `main_rate_limit_policies` back to **0 rows**, and the
production tables re-verified clean afterwards (`admin_rate_limit_policies` 63 rows /
0 enabled, `main_rate_limit_policies` 0 rows).

Safety note: the edited policy is the main app's `/api/health` GET, whose default is
60/min; the temporary override written is **120/min — looser than the default**, so
even during the seconds it is live no caller can be newly blocked, and it is removed
within the same run.

> The **first** attempt at this script failed on three genuine test-harness bugs, all
> now fixed and worth recording because they are properties of the page, not of the
> script: (1) `DataTable` renders an empty `<table>` immediately, so waiting for a
> table does not mean the fetch resolved — the coverage line only appears after the
> GET returns, so the wait now targets that; (2) a filter change is a fetch, and a
> count-based wait can observe the **previous** app's rows, so the wait is now bound
> to the specific response; (3) the gate ticket is UA-bound, so the Node-side cleanup
> `fetch` must send the **same** User-Agent as the browser or the panel answers 404.

### C. Console interaction (automated component test — the CI-permanent form)

The same behaviours are asserted against the real page component by
`apps/admin/src/app/(panel)/security/rate-limits/page.test.tsx` — **16 tests**, run
by `npm test` and therefore CI. It mocks `fetch` and verifies: registry coverage for
both apps, app/method/source filters reaching the API with the right query params,
distinct rows per method, the effective-policy preview (including a live limit edit
and the override-off fallback), the exact POST body on Save, the
delete-old-method-on-move rule, reset (confirmed and declined), and the orphaned
label. The suite was **negative-tested**: disabling the method-move branch makes
exactly the method-move test fail.

> **The same behaviour is therefore covered twice, on purpose.** Part B proves the
> real stack end to end (real session, real gate cookie, real API, real DB) but needs
> a live admin session, so it stays a manual command. Part C mocks `fetch` and runs
> on every commit, so a regression is caught without a session.
>
> What remains genuinely manual-only is the *visual* rendering of the admin panel —
> there is no automated screenshot coverage for `apps/admin` (`test:visual` targets
> the main app only). Part B does capture screenshots under
> `reports/rate-limits/console-*.png` (gitignored) for eyeballing.

> The gate ticket is bound to the requesting `User-Agent`, so a cookie minted by a
> plain `node`/`curl` client is rejected by the browser (and vice versa). Mint the
> ticket with the same UA you will drive — and send that same UA on any Node-side
> request that carries the gate cookie (this is what the cleanup `fetch` in
> `verify-rl-console-ui.mjs` does).

## 5. Static gates

```bash
npm run typecheck && (cd apps/admin && npm run typecheck)
npm run lint && (cd apps/admin && npm run lint)
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm run verify:lib-fork          # registry + store copies byte-identical
npm run verify:rate-limits
npm run verify:crons
```

`test:visual` exercises the main app's static routes and has **no** admin-app
coverage; it is run as a completion gate and must pass with **zero** baseline
updates (see Evidence).

## 6. Regression checklist

- [ ] A route with an `enabled=false` row still enforces its registry default.
- [ ] A row for a removed key is reported as orphaned, and does not limit anything.
- [ ] `HEAD /api/x` consumes the **GET** counter of `/api/x`.
- [ ] `OPTIONS` is handled before route matching and is not counted.
- [ ] Deleting a route in code fails `verify:rate-limits` (stale registry entry).
- [ ] Adding a route in code fails `verify:rate-limits` (unclassified).
- [ ] Redis outage: requests still limited per instance; CRITICAL log emitted.
- [ ] Supabase outage on the main app: registry default applied, 5 s failure cache.
- [ ] A policy row cannot be written for an unknown key or unregistered method (400).
- [ ] `limitCount`/`windowSeconds` outside bounds are rejected (400).
- [ ] Webhook routes keep generous limits (Bunny 120/min IP, Razorpay 300/min IP).
- [ ] Payment routes keep their tight limits (checkout 3/min, cancel 5/h, plan-change 3/h).
- [ ] 429 body/headers contain no secrets and no internal identifiers beyond the
      route key the caller already reached.

## Evidence

Recorded at the time of the audit below. Re-run the commands to refresh; anything not
captured here was **not** executed and must not be reported as passing.

| Gate | Command | Result |
| --- | --- | --- |
| Route coverage | `npm run verify:rate-limits` | PASS — 98 main + 62 admin files, 118 + 99 policies |
| Coverage negative test | probe route added | FAIL as expected (UNCLASSIFIED + NO POLICY), PASS after removal |
| Root typecheck | `npm run typecheck` | PASS |
| Admin typecheck | `cd apps/admin && npm run typecheck` | PASS |
| Root lint | `npm run lint` | 0 errors (91 pre-existing warnings) |
| Admin lint | `cd apps/admin && npm run lint` | 0 errors, 1 pre-existing warning |
| CSS gate | `npm run verify:css` | PASS |
| Illustrations gate | `npm run verify:illustrations` | PASS |
| Tokens gate | `npm run verify:tokens` | PASS |
| lib-fork gate | `npm run verify:lib-fork` | PASS — 0 drifted |
| Root tests | `npm test` | PASS — 150 files / 1333 tests |
| Admin tests | `npm test` (runs the admin suite too) | PASS — 22 files / 240 tests |
| Middleware wiring guard | `npx vitest run src/lib/middleware-jwt-wiring.test.ts` | PASS — 5 tests; **negative-tested** (reintroducing `userId: claims?.userId` → 1 failed) |
| JWT verifier | `npx vitest run src/lib/jwt-verify.test.ts` | PASS — 9 tests |
| `.gitignore` scoping | `git check-ignore -v --no-index apps/admin/src/app/(panel)/reports/NEWFILE.tsx` | not ignored (anchored `/reports/` only ignores the root report dir) |
| CRLF churn | CR-byte scan over every touched file | 0 CR bytes across the change set |
| Visual gate | `npm run test:visual` | PASS — 8/8, **zero** baseline updates |
| Build (change set) | isolated temp-copy `npm run build` | PASS — `✓ Compiled successfully in 35.6s`, exit 0 (21 pre-existing ESLint warnings, none in the change set) |
| Main-app E2E | `node scripts/verify-main-rl-e2e.mjs` | PASS — 10/10 |
| Admin method-aware E2E | `node scripts/verify-rl-e2e-method-aware.mjs` | PASS — 25/25 |
| Admin legacy E2E | `node scripts/verify-rl-e2e.mjs` | PASS — 25/25 (real admin session; baseline 60 OK / 10 × 429) |
| Main-app 429 (browser) | Chromium `fetch` burst on `/api/health` | 429 with `Retry-After`, `X-RateLimit-*`; Redis counter **72 > 60** |
| Admin gate (browser) | ungated → gated transition | ungated `404`, gated `/login` renders; no session → `/security/rate-limits` redirects to `/login` |
| Admin console UI | `npx vitest run "src/app/(panel)/security/rate-limits/page.test.tsx"` (in `apps/admin`) | PASS — **16 tests**, all 8 console checks; **negative-tested** (disabling the method-move branch fails exactly 1 test) |
| Admin console (browser) | `node scripts/verify-rl-console-ui.mjs` | PASS — **20/20**; real Chromium + real admin session + real gate cookie against the live console; every filter/save/reset is a genuine UI action; DB rows asserted; `cleanup DELETE: status=200`, tables re-verified clean |

Exact pass counts and any environment caveats are in the completion report, not
duplicated here.

> **Visual-gate footnote (2026-10-31).** `/login/mfa` initially failed 4 %/15 %
> because the consent *preferences dialog* covered the OTP form. The baseline PNG
> was committed 2026-09-30 (`7c1424a4`), the dialog shipped 2026-10-06
> (`f43b292c`) and was reworked 2026-10-29 (`ed96d807`), so the baseline predated
> the overlay; the signed-in E2E account has no `user_consents` rows, so the
> dialog legitimately armed. The dialog is documented to hide on credential pages
> and `HIDDEN_EXACT` listed only `/login` (exact match), not the second-factor
> route - a blocking policy there cannot even be dismissed. Fixed by adding
> `/login/mfa` to `HIDDEN_EXACT` (`src/features/legal/consent-gate.ts`) plus an
> assertion in `consent-gate.test.ts`; the gate then passed **without touching any
> baseline**. This was outside the rate-limit change set and is called out in the
> completion report.
