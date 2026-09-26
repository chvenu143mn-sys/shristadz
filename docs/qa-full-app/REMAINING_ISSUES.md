# Remaining issues

Everything still open after this pass, with the evidence behind it and what each one
needs. Nothing here was "fixed" by weakening a gate.

---

## P0 — Bunny.net subscription expired (blocks most of the audit)

**Status: UNRESOLVED — REQUIRES USER ACTION (billing)**

All three zones return HTTP 403 `Domain suspended or not configured`:

| Zone | Host |
|---|---|
| Storage (optimizer) | `shristyz.b-cdn.net` (pull zone 6295025) |
| Storage | `onelasttry.b-cdn.net` (pull zone 6223755) |
| Stream | `vz-7dd18b9a-902.b-cdn.net` (pull zone 6223762) |

Confirmed by the owner as billing, not configuration. API probes return 401
(`BUNNY_STORAGE_API_KEY` / `BUNNY_STREAM_API_KEY` rejected), so zone status cannot
be read programmatically.

**Impact**: every avatar and cover image fails (`naturalWidth: 0`), production feed
media is dead, and **upload / playback / video QA cannot be exercised at all**.
Referer allowlists were ruled out (browser requests carry the correct referer and
still 403).

**Next step after renewal**: re-probe the three zones, re-run production feed media
verification, then run the upload flow end-to-end.

---

## HIGH — Search "Creators" and "Brands" can never return a result

**Status: UNRESOLVED — NEEDS A PRODUCT DECISION**

`public.search_all` (latest: `supabase/migrations/202609250003_search_hashtags.sql`)
filters:

```sql
-- creators
where u."role" = 'CREATOR'
-- brands
where u."role" = 'BRAND'
```

Live database state:

```json
user_rows:           111
linked_to_auth:      28   [{"role":"USER","n":24},{"role":"ADMIN","n":4}]
orphan_rows:         83   [{"role":"USER","n":83}]   <- no matching auth.users row
creator_profiles:   0
brand_profiles:     0
distinct_publishers: 2
published_videos:   10
```

Re-verified against the live database during this audit. The earlier census read
`USER (83)` — that was the **orphan** count, not the live one: all 83 orphan rows
carry `role = 'USER'` and have no `auth.users` row, so they can never sign in.

There is **no `CREATOR` and no `BRAND` row anywhere**, so both branches return zero
rows for every query. Verified by hand:

| Query | Result |
|---|---|
| `/api/search?q=testingtestg` (exact username, 3 published videos) | `creators: 0` |
| `/api/search?q=g` / `testg` / `tester` | `creators: 0` |
| `/api/search?q=a` / `test` / `e` | `creators: 0, brands: 0` |
| `/api/search?q=Yoga` | `products: 1, videos: 1` ← non-people branches **do** work |

UI evidence: `/search/results?q=…` → *Creators* / *Brands* tabs always render
`No results for "…"`.

Contributing inconsistency: `role='CREATOR'` is only set when a creator application
is approved (`202609220001_creator_application.sql:206`), yet **upload does not
require it today** — `testingtestg` published 3 videos with `role='USER'`. So the
app treats users as creators for publishing but not for discovery.

**Options**
1. Broaden the RPC: `where u."role" = 'CREATOR' or exists (<published video>)`,
   and source brands from `BrandProfile` rather than a role that nothing ever writes.
2. Keep the strict definition and accept that both tabs stay empty until the
   creator-approval flow has been used — in which case the tabs should not be
   presented as if they work.

Needs an owner decision; it changes the meaning of "creator" in the product.

---

## MEDIUM — Three paid-plan claims are not implemented

**Status: UNRESOLVED — copy vs backend** (full evidence in `COPY.md`)

- `"720p/1080p uploads"` — `maxResolution` is presentation-only; no enforcement in
  the upload pipeline.
- `"Priority review queue"` — `priorityModeration` has zero backend/DB usage.
- `"Verified creator badge"` — sold by the plan table but rendered from
  `User.isVerified`, an admin toggle; a paid badge does not exist.

Users are paying for three things that do nothing.

---

## MEDIUM — `/settings` has no `<main>` landmark

**Status: UNRESOLVED — accessibility**

Accessibility snapshot of `/settings` shows only `nav × 2` + `header`; there is no
`<main>`. Login and signup both render `<main class="au-root">`, and every other
`(main)` surface should too. Screen-reader users get no main landmark and no
"skip to content" target on the settings shell.

---

## MEDIUM — 14 of 25 empty states have no next action

**Status: UNRESOLVED — see `EMPTY.md`**

`/saved`, `/activity`, `/trending`, `/categories`, hashtag explore, followers,
following, comments, brand/creator/u profiles all stop at a title + body with no
CTA, even though the shared `EmptyState` component supports one and is
never used (only its own test imports it).

---

## MEDIUM — Dead routes advertised by the flow guard

**Status: UNRESOLVED**

`src/lib/flow/state.ts` lists routes that do not exist in the router:
`/verify-email` (real route is `/auth/verify-email`), `/waitlist`, `/logout`,
`/settings/delete`. `PersistentChrome.tsx:26` also excludes `/^\/verify-email/`,
which matches no real route. Harmless today, but they will silently 404 if anything
starts honouring them.

---

## MEDIUM — `record_product_click` is never called

**Status: UNRESOLVED**

The RPC is granted to `anon`/`authenticated` but has no caller in `src/`, `apps/`,
`supabase/functions/`, `scripts/` or non-DDL SQL, while
`GET /api/products/[id]/clicks` reads its output — so product click counts cannot
be written by the app.

---

## LOW — `AGENTS.md` contradicts the code on the `/admin` redirect

**Status: UNRESOLVED — documentation drift + open-redirect review**

`AGENTS.md` states no `/admin*` redirect exists. `src/middleware.ts:294-304`
implements a 307 to `NEXT_PUBLIC_ADMIN_URL`. One of the two is wrong, and the
redirect's origin handling needs an open-redirect review before it is trusted.

---

## LOW — 16 API routes with no caller anywhere

**Status: UNRESOLVED** — includes four fully public reads
(`GET /api/users/[id]`, `GET /api/users/[id]/liked`, `GET /api/products`,
`GET /api/products/[id]`, `GET /api/brands*`). See `FEATURE_GAP.md`.

---

## LOW — `requireAuth` throws for an expected unauthenticated state

**Status: UNRESOLVED — log noise / resilience**

Observed in the dev server log:

```
GET /settings 307 in 30197ms
⨯ Error: Unauthorized
    at requireAuth (src\lib\session.ts:79:20)
    at async SettingsPage (src\app\(main)\settings\page.tsx:9:16)
```

A logged-out visitor is an expected case, not an exception; today it produces an
error-boundary digest on every cold hit before the redirect lands.

---

## LOW — entitlement read can time out during boot

**Status: UNRESOLVED — observed once**

```
[flow] entitlement read failed: entitlements timed out after 5000ms
GET /settings 200 in 9344ms
```

The page still rendered (200) after a 9.3 s read; worth raising the timeout or
degrading gracefully rather than stalling the request.

---

## LOW — rate limiting silently degrades to per-process memory

**Status: ALREADY DOCUMENTED (`AGENTS.md`), confirmed in this pass**

```
[rate-limit] Upstash unavailable, using in-memory fallback: TimeoutError: …
```

Limits still enforce per warm instance but not globally. Check
`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` before treating the fallback
itself as a bug.

---

## LOW — e2e `/profile @ mobile` exceeded its 30 s timeout

**Status: `VERIFIED` — cleared by the full run**

Failed once on the first (cold) run and passed at tablet + desktop in the same run,
consistent with a 20–30 s first-hit dev compile rather than a product defect. The
complete background run finished **99 passed / 0 failed (8.3 m)**, so the flake did
not recur. See `PLAYWRIGHT.md`.

---

## NEW THIS PASS — six findings re-verified against the tree and the live DB

**Closed 2026-09-26: 4 fixed, 1 retracted, 1 still waiting on the owner** — plus a
seventh row opened while verifying (5.7), which is **not** fixed.
Full write-ups, evidence and exact file:line in `FINAL_REGRESSION.md` §5 and
`FIXES.md` §F9.

| Severity | Finding | Status |
|---|---|---|
| **MEDIUM** | `handle_new_user` trigger exists in the live database but has **no DDL in `supabase/migrations`** — the repo is not the source of truth for its own schema, and a freshly provisioned DB would create no `User` row on signup | **FIXED** — `supabase/migrations/202609260001_handle_new_user_trigger.sql`, applied, `md5(prosrc)` unchanged; guarded by `src/lib/db/migrations.test.ts` |
| ~~LOW–MEDIUM~~ | ~~Five **unguarded `JSON.parse`** call sites on persisted client state (`SearchNext.tsx:95`, `HashtagExploreNext.tsx:48`, `useFeedRuntime.ts:45,212,316`) — `storageService.safeGet` guards this, they do not~~ | **RETRACTED** — all seven client-side sites were already inside `try/catch {}`; the grep had only read single lines |
| LOW | **83 orphaned `User` rows** (no matching `auth.users`; all `role='USER'`, can never sign in) — also the source of the wrong `USER (83)` census in two docs, now corrected | **FIXED** — purged 2026-09-26 with owner approval: 83 rows deleted (`delete ... returning`), pre-flight re-checked **all 34** FKs into `User` (the first mapping had missed the snake_case tables), found 31 `Notification` rows on the orphans and backed them up first. `total_users = auth_users = 29`, 0 orphans left. Backup tables `user_orphan_backup_20260926` + `notification_orphan_backup_20260926` are droppable |
| LOW | **Guest allowlist omits `/become-creator`** (`PUBLIC_EXACT`, `flow/state.ts:68`) although `page.tsx` calls it the legacy entry point and `/creator/workspace` calls it "its single entry" | **FIXED** — added to `PUBLIC_EXACT`; `src/lib/flow/state.test.ts` pins it *and* pins `/settings/billing` as still gated. Scope corrected: this does **not** by itself preserve `intent=creator` for a guest (see below) |
| LOW | **`?intent=creator` is dropped on the guest journey** — `normalizePath` strips the query at `state.ts:159` and again at `:259`, so `/become-creator` → login lands on `/settings/billing` with the **billing** tab instead of **plans** (`BillingClient.tsx:45`). Found while verifying the row above | **FIXED** — `middleware.ts` stamps `x-pathname` with `pathname + search`; `state.ts` adds `carryQuery()` plus an `intent`-only allowlist used by `loginPathFor` / `postAuthDestination`. Non-allowlisted keys are still dropped, and `postAuthDestination` now rejects a non-same-origin target outright. `state.test.ts` 2 → 10, suite 290/290, e2e 99 passed |
| LOW | **Dead scroll-snap CSS** — `.snap-container` / `.snap-item` (`globals.css:77-86`, `:120-122`) used by no component and asserted by no test; `docs/testing/TEST_RESULTS.md:40` wrongly claims the feed suite asserts them | **FIXED** — removed from the main app *and* the admin app's duplicate; `TEST_RESULTS.md` corrected |
| LOW | **Orphaned `BecomeCreatorClient.tsx`** (229 lines) — `become-creator/page.tsx` is a pure `redirect()` and never imports it; nothing else does either | **FIXED** — deleted |

---

## DEFERRED — signup email confirmation template

**Status: DEFERRED — REQUIRES FUTURE SUPABASE EMAIL TEMPLATE CHANGE**

The `verify-email` template must be changed from `{{ .ConfirmationURL }}` to
`{{ .Token }}` for the code-email path to work. This is a Supabase dashboard change
the owner performs manually. **Code-email behaviour is not claimed fixed** anywhere
in this audit; see `AUTH_SIGNUP_SIGNIN.md`.

---

## DEFERRED — F4: login → signup drops `?redirect`

See `FIXES.md`. Documented as a UX gap; not fixed this pass.

---

## Known environmental constraints (not defects)

- OneDrive `.next` EINVAL — workaround documented in `README.md`.
- Bunny outage (P0 above) makes all media-dependent visual QA impossible right now.
- `test-results/` (Playwright artifact) is untracked and must stay uncommitted.
