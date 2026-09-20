# TEST RESULTS — Getnayi Audit & Implementation

Date: 2026-09-20
Environment: local dev server (`npm run dev`, port 3000) + live Supabase project.

## Gate summary

| Gate | Command | Result |
|---|---|---|
| Typecheck (main) | `npm run typecheck` | 0 errors in tracked files (5 pre-existing errors in untracked WIP `src/lib/notification-feed.ts`) |
| Typecheck (admin) | `npm run typecheck:admin` | PASS (0 errors) |
| Lint | `npm run lint` | PASS (0 errors, 20 pre-existing warnings) |
| Unit tests | `npx vitest run` | 261 passed, 1 failed (pre-existing WIP `notification-feed.test.ts`) |
| E2E (new guards) | `npx playwright test audit-guards` | 4/4 PASS |
| E2E (regression) | `npx playwright test` | known pre-existing failures in `feed.spec.ts` (see below) |
| CSS gate | `npm run verify:css` | PASS — 23 stylesheets clean |
| Illustration gate | `npm run verify:illustrations` | PASS — 679 files clean |
| Token gate | `npm run verify:tokens` | PASS — 20 stylesheets token-clean |
| Production build | `npm run build` (temp copy) | PASS — 72/72 pages, `/api/r/affiliate` absent |

## New tests — `tests/e2e/audit-guards.spec.ts`

| Test | Expected | Actual | Result |
|---|---|---|---|
| admin earnings API is gone | 401/403/404 | 404 | PASS |
| affiliate tracking route is gone | 404 | 404 | PASS |
| creator API response carries no earnings field | no `"earnings"` key | none present | PASS |
| rejects unauthenticated push subscribe | 401 | 401 | PASS |

## Pre-existing failures (NOT caused by this work)

Proven by stashing all changes and re-running at the clean baseline.

### `feed.spec.ts` — 5–6 failures at baseline
Root cause: server log `SyntaxError: Unexpected end of JSON input` originating in
`/api/products/[id]/clicks` (a route untouched by this work). At the clean baseline
the suite failed **6** tests; with this work applied it failed **5** — i.e. no
regression, if anything slightly fewer.

The feed suite also asserts selectors (`.snap-container`, `section.snap-item`) and
copy ("No videos yet") that do not match the current feed markup, and clicks a tab
blocked by an overlay. These are pre-existing test/maintenance issues.

### `src/lib/notification-feed.test.ts` — 1 failure
Pre-existing untracked WIP file (`src/lib/notification-feed.ts` also has 5 typecheck
errors: `Cannot find name 'type'`, invalid `NotificationKind` value, actor-shape
mismatch). Not part of this work; left untouched. It is the sole cause of the
production-build failure when present, and the build passes once it is excluded.

## Blocked tests

| Test | Blocker |
|---|---|
| Admin auth chain E2E (gate → session → MFA → idle timeout) | Needs a seeded admin user with `totpEnabled` and `ADMIN_ACCESS_KEY` set; not available in this environment. Verified statically in `docs/audit/ADMIN_AUTH.md`. |
| Razorpay webhook integration | Requires live provider signature; unit coverage exists (`src/app/api/webhooks/razorpay/route.test.ts`, 13 tests PASS). |

## Commands actually executed

```
npm run typecheck            -> tsc --noEmit (errors only in untracked WIP file)
npm run typecheck:admin      -> PASS
npm run lint                 -> 0 errors
npx vitest run               -> 261 passed / 1 failed (WIP)
npx playwright test audit-guards --reporter=list   -> 4 passed
npx playwright test feed --reporter=line           -> 5 failed (baseline: 6) — pre-existing
npm run verify:css           -> PASS
npm run verify:illustrations -> PASS
npm run verify:tokens        -> PASS
npm run build (temp copy)    -> PASS (72/72), fails only if the untracked WIP file is included
```

No failing test was weakened, skipped, or deleted.
