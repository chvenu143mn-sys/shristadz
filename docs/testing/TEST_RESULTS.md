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

An earlier revision of this note claimed the feed suite also asserts the selectors
`.snap-container` / `section.snap-item`. It does not — no test anywhere in `tests/`
or `src/` references either class. They were dead CSS (defined in
`src/app/globals.css`, used by no component) and were removed on 2026-09-26, along
with the admin app's duplicate. The `"No videos yet"` assertion is valid: that copy
still exists (`src/features/feednext/components/FeedStates.tsx`). Clicking a tab
blocked by an overlay remains a pre-existing test/maintenance issue.

### `src/lib/notification-feed.test.ts` — 1 failure
Pre-existing untracked WIP file (`src/lib/notification-feed.ts` also has 5 typecheck
errors: `Cannot find name 'type'`, invalid `NotificationKind` value, actor-shape
mismatch). Not part of this work; left untouched. It is the sole cause of the
production-build failure when present, and the build passes once it is excluded.

## Admin auth runtime test — NOW EXECUTED (was blocked)

Executed 2026-09-20 against a live admin dev server (`apps/admin`, `next dev -p 3001`)
with a purpose-created test admin (`e2e.admin.test@getnayi.test`, `role=ADMIN`,
`isAdmin=true`, `totpEnabled=false`). Note: `ADMIN_ACCESS_KEY` is unset locally, so
the gate-ticket step is bypassed in dev by design; the session/role/MFA/idle chain
runs.

| Test | Expected | Actual | Result |
|---|---|---|---|
| anon GET `/dashboard` | redirect to `/login` | 307 → `/login` | PASS |
| anon GET `/` | redirect to `/dashboard` | 307 → `/dashboard` | PASS |
| anon GET `/login` | 200 | 200 | PASS |
| anon GET `/users` | redirect to `/login` | 307 → `/login` | PASS |
| anon GET `/api/counts` | redirect to `/login` (no data) | 307 → `/login` | PASS |
| anon GET `/api/users` | redirect to `/login` (no data) | 307 → `/login` | PASS |
| valid admin login | lands on `/dashboard` | `/dashboard` 200 | PASS |
| authenticated `/dashboard` | 200 | 200 | PASS |
| wrong password | stays on `/login` | `/login` | PASS |
| non-admin login | bounced to main site | redirected away | PASS |
| removed `/earnings` | not a 200 page | 404 | PASS |

**This is direct runtime proof that `apps/admin/src/proxy.ts` executes** — which
refutes the supplied audit's "dead code" claim.

## Blocked / not-automated tests

| Test | Status |
|---|---|
| Gate-ticket step (`ADMIN_ACCESS_KEY` set) | Not run locally — key is unset in `apps/admin/.env.local` (dev intentionally skips the gate). Set the key and `POST /gate` with an `Authorization: Bearer` header (then follow the `/gate?token=…` redirect) to exercise. |
| TOTP MFA challenge | Not run — the test admin has `totpEnabled=false`. Enroll TOTP on an admin to exercise `/login/mfa`. |
| Idle timeout expiry | Not run — requires waiting `ADMIN_IDLE_TIMEOUT_SECONDS`. Logic is in `proxy.ts` (verified by reading). |
| Razorpay webhook integration | Requires live provider signature; unit coverage exists (`src/app/api/webhooks/razorpay/route.test.ts`, 13 tests PASS). |

## Test accounts created for this run (NOT committed; delete when done)

| Email | Role | Purpose |
|---|---|---|
| `e2e.admin.test@getnayi.test` | ADMIN | Admin auth runtime test |
| `e2e.nonadmin.test@getnayi.test` | USER | Non-admin bounce test |

Passwords were generated at creation time and shared only in the session; they are
not stored in any repo file. Delete via Supabase dashboard → Authentication → Users,
or `admin.auth.admin.deleteUser(id)`.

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
# admin runtime (apps/admin dev on :3001)
curl anon /dashboard,/users,/api/counts,/api/users -> 307 -> /login
curl anon /login                                   -> 200
playwright admin login (valid)                     -> /dashboard 200
playwright admin login (wrong password)            -> stays /login
playwright non-admin login                         -> bounced away
```

No failing test was weakened, skipped, or deleted.
