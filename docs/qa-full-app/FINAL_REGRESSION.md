# Final regression — full-app QA pass

Phase 28 close-out. Everything below is a **command result or a browser measurement**
from this pass, not a restatement of intent.

---

## 1. Completion gate

| Gate | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | **PASS** |
| Lint | `npm run lint` | **PASS** — 0 errors, 21 warnings |
| CSS structure | `npm run verify:css` | **PASS** |
| Illustrations rule | `npm run verify:illustrations` | **PASS** |
| Design tokens | `npm run verify:tokens` | **PASS** |
| Unit / component | `npm test` | **PASS — 48 files / 278 tests** |
| Visual baselines | `npm run test:visual` | **PASS — 10 passed, 0 updated** |
| E2E | `npx playwright test tests/e2e/` | **PASS — 99 passed (8.3 m)** |
| Production build | `npm run build` (temp copy) | see §4 |

### Baseline integrity

`test:visual` finished with **zero updated snapshots**. No file under
`visual/*.spec.ts-snapshots/` is modified or untracked. This pass contains **no
intentional visual change** — all edits are billing logic, webhook validation,
test configuration and documentation — so any diff would have been a regression.
There were none.

---

## 2. What this pass fixed

Full write-ups with reproduction and evidence: `FIXES.md`.

| ID | Defect | State |
|---|---|---|
| F1 | Onboarding skipped its welcome slides for every fresh user | FIXED |
| F2 | Username field claimed "That username is taken." for local errors | FIXED |
| F3 | Seven form/flow error surfaces were not announced to screen readers | FIXED |
| F4 | Login → signup drops `?redirect` | **DEFERRED** (documented) |
| F5 | Search results linked to GUID-only routes using a username | FIXED |
| F6 | `AppBoot` painted a full-screen error; "Try again" never retried | FIXED |
| F7a | Paid tier rendered **no CTA at all** ≥768 px | FIXED |
| F7b | Every checkout failure was silent | FIXED |
| F7c | Error colour token `var(--au-error)` did not exist | FIXED |
| F7d | API checkout payload carried three invalid fields → always 500 | FIXED |
| F7e | Abandoned checkout locked the account out for 24 h | FIXED |
| F8 | `npm test` failed 91 tests that had never run successfully | FIXED |
| — | Wrong Razorpay API host `api.razorpay.in` (resolves to `127.0.0.1`) | FIXED |
| — | Webhook amount check rejected the legitimate launch price | FIXED (two-value allowlist) |

### Purchase path — proven end-to-end

`POST /api/billing/checkout` → `rzp.io/rzp/…` → **302** → hosted Razorpay checkout.
DOM read from the live page:

```
Your Subscription at Getnayi
Getnayi Creator Pro Launch — Creator Pro first billing cycle at the Rs 99 launch price
₹ 99.00 × 1 unit      PAYABLE NOW ₹ 99.00      RECURRING AMOUNT ₹ 99.00
```

Plans created (test mode): `plan_TgZVowYLBsBsTq` (₹99 launch) and
`plan_TgZVpI8HD0bEZn` (₹399 standard).

---

## 3. Responsive matrix — `VERIFIED`

Six viewports × computed-style measurement, signed-in session, `localhost:3110`.
Full tables in `RESPONSIVE.md`.

| Invariant | 390 | 430 | 768 | 1024 | 1280 | 1440 |
|---|---|---|---|---|---|---|
| SideNav hidden <768 / 232 px ≥768 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Bottom nav visible <768 / hidden ≥768 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `.fn-dock` live <1024 / hidden ≥1024 | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| `.fn-dt-right` hidden <1024 / 340 px ≥1024 | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| Horizontal overflow | 0 | 0 | 0 | 0 | 0 | 0 |
| Content measure | — | — | 480 | — | **960 / 720** | — |
| Grid columns ≤ 4 | 2 | — | 3 | — | **4** | — |
| `.ui-toast-wrap` `left` | `0` | — | `232px` | `232px` | `232px` | `232px` |

Not measurable until the Bunny subscription is renewed: `/video/[id]` stage cap,
poster/aspect-ratio geometry, dock and rail media areas.

---

## 4. Production build

**PASS — exit 0**

Run in a temp copy (`%TEMP%\opencode\buildcheck\SHRISTY2`) because OneDrive's
sync engine returns `EINVAL` on `.next` in the working tree — the documented
environmental issue, not an application defect.

```
▲ Next.js 15.5.21   (Environments: .env.local)
✓ Compiled successfully in 24.0s
   Linting and checking validity of types ...
✓ Generating static pages (59/59)
BUILD EXIT=0
```

- Lint-during-build reported the **same 21 warnings, 0 errors** as `npm run lint` —
  no discrepancy between the gate and the real build.
- Type checking ran as part of the build and passed, independently confirming
  `npm run typecheck`.
- `/settings/billing` (10.2 kB), `/api/billing/checkout` and
  `/api/webhooks/razorpay` all present in the route manifest.
- First Load JS: **103 kB** shared; heaviest route `/feed` 445 kB (the video
  player, expected).
- Non-fatal warnings only: `MODULE_TYPELESS_PACKAGE_JSON` on `tailwind.config.ts`
  (no `"type": "module"` in `package.json`) and *Using edge runtime on a page
  currently disables static generation*.

---

## 5. New findings from this pass

None of these were in the original issue list; all are re-verified against the
current tree and the live database.

**Closed out on 2026-09-26** — four fixed, one retracted, one still waiting on the
owner, plus one new finding opened while verifying. Full write-up with reproduction
and evidence in `FIXES.md` §F9.

| # | Finding | Outcome |
|---|---|---|
| 5.1 | `handle_new_user` DDL missing from `supabase/migrations` | **FIXED** — `202609260001_handle_new_user_trigger.sql`, applied, `md5(prosrc)` unchanged |
| 5.2 | 83 orphaned `User` rows | **PENDING OWNER** — purge SQL offered, not run |
| 5.3 | `/become-creator` missing from guest allowlist | **FIXED** (narrower than first written) — added to `PUBLIC_EXACT` + `state.test.ts`; see the scope note in 5.3 |
| 5.4 | Dead `.snap-container` / `.snap-item` CSS + stale doc | **FIXED** — removed from both apps, `TEST_RESULTS.md` corrected |
| 5.5 | Orphaned `BecomeCreatorClient.tsx` | **FIXED** — deleted (229 lines) |
| 5.6 | Five unguarded `JSON.parse` sites | **RETRACTED** — all seven call sites were already `try`-guarded; the finding was wrong |
| 5.7 | `?intent=creator` dropped on the guest journey | **OPEN** — new this pass, found while verifying 5.3; needs a decision |

### 5.1 `handle_new_user` trigger exists in the database but not in `supabase/migrations`

> **RESOLVED 2026-09-26.** `supabase/migrations/202609260001_handle_new_user_trigger.sql`
> now carries the function + trigger DDL (verbatim `pg_get_functiondef()` of the live
> object). Applied via MCP: `md5(prosrc)` before = after = `1f1c1689bae5b67acfc2e878f998e355`,
> length 1958, trigger count still 1 — the migration is valid SQL and changed production
> by nothing. Guarded by `src/lib/db/migrations.test.ts`.

`grep -r handle_new_user supabase/migrations` → **no matches**, while the live
project has the trigger (signups do create `User` rows today).

- **Impact**: a fresh database provisioned from this repo would accept Supabase
  Auth signups but never create the matching `User` row — every profile, username
  and feed join would silently fail. The repo is no longer the source of truth for
  its own schema.
- **Fix**: author a migration containing the trigger DDL that matches production.
- **Severity**: MEDIUM (does not affect the running site; breaks every rebuild)

### 5.2 83 orphaned `User` rows

Measured live:

```json
user_rows:        111
linked_to_auth:   28   [{"role":"USER","n":24},{"role":"ADMIN","n":4}]
orphan_rows:      83   [{"role":"USER","n":83}]   <- no matching auth.users row
creator_profiles: 0
brand_profiles:   0
published_videos: 10   distinct_publishers: 2
```

Every orphan carries `role = 'USER'` and has no `auth.users` row, so those
accounts can never sign in. They also produced the earlier wrong census of
`USER (83)`, which two QA documents repeated — both are now corrected
(`FEATURE_GAP.md`, `REMAINING_ISSUES.md`).

- **Severity**: LOW (data hygiene) — but it inflates every user count
- **Action**: offer, do not run unasked, a purge of rows with no `auth.users` match
- **Status**: **PENDING OWNER** — not executed; the offer still stands

### 5.3 Guest allowlist omits the legacy creator entry point

> **RESOLVED 2026-09-26.** `"/become-creator"` added to `PUBLIC_EXACT`; guarded by
> `src/lib/flow/state.test.ts` (one assertion that it is public, one that
> `/settings/billing` is still not).
**Scope corrected after measuring (2026-09-26).** Live probing showed the
`/become-creator` -> `/settings/billing?intent=creator` hop is closed by the
server-side `redirect()` inside `page.tsx` **before** the guest allowlist is ever
consulted, so adding the entry does **not** carry `intent=creator` through a login.
What it actually changes:

- **(a)** a signed-in visitor who is holding `/login?redirect=%2Fbecome-creator`
  now lands on the journey instead of being bounced to `/feed`
- **(b)** the signed-out primary-load path is unchanged — the server `redirect()`
  still fires first, exactly as it did before the edit

The `intent=` query is stripped on both hops regardless; that is finding 5.7.

`PUBLIC_EXACT` in `src/lib/flow/state.ts:68` lists `/`, `/about`, `/contact`,
`/discover`, `/trending`, `/search`, `/legal` … but **not** `/become-creator`,
although:

- `src/app/(main)/become-creator/page.tsx:9` calls it *"LEGACY ENTRY POINT — kept
  for back-compat links"*, and
- `src/app/(main)/creator/workspace/page.tsx:23` calls it *"its single entry"* and
  redirects there.

A signed-out visitor following a `/become-creator` link is sent to `/login` instead
of seeing the journey. **Severity**: LOW — needs a product decision (public
landing vs. auth-gated).

### 5.4 Dead scroll-snap CSS

> **RESOLVED 2026-09-26.** `.snap-container` / `.snap-item` and the
> `prefers-reduced-motion` override removed from `src/app/globals.css` and from the
> identical dead block in `apps/admin/src/app/globals.css`. `docs/testing/TEST_RESULTS.md`
> corrected.

`src/app/globals.css:77-86` (`.snap-container`, `.snap-item`) plus the
`prefers-reduced-motion` override at `:120-122`. No component in `src/` uses either
class, and **no test asserts them** — `docs/testing/TEST_RESULTS.md:40` still claims
*"The feed suite also asserts selectors (`.snap-container`, `section.snap-item`)"*,
which grep disproves.

- **Severity**: LOW (dead code + stale doc)
- **Action**: delete the 12 CSS lines and correct the doc

### 5.5 Orphaned `BecomeCreatorClient.tsx`

> **RESOLVED 2026-09-26.** File deleted; no reference remains anywhere in `src/`.
> `typecheck` + `lint` pass after removal.

`src/app/(main)/become-creator/page.tsx` is a pure `redirect()` and never imports
`BecomeCreatorClient.tsx` (229 lines, `default export`). Nothing else imports it
either. Dead client component shipped to the bundle graph.

- **Severity**: LOW (cleanup)

### 5.6 Unguarded `JSON.parse` of persisted client state — **RETRACTED**

> **RETRACTED 2026-09-26 — the finding was wrong.** Every one of the seven
> client-side call sites is already inside `try/catch {}`. The original pass grepped
> single lines, saw `if (raw)` / `JSON.parse(…)` and missed the `try` on the line
> above it. **No code change**; the same correction is in `REMAINING_ISSUES.md`.

`storageService.safeGet` (`src/services/storage.ts:11-19`) correctly wraps
`JSON.parse` in `try/catch`. Five other call sites do **not**:

| File | Line |
|---|---|
| `src/features/search/SearchNext.tsx` | 95 |
| `src/features/hashtags/HashtagExploreNext.tsx` | 48 |
| `src/features/feednext/FeedNextClient/hooks/useFeedRuntime.ts` | 45, 212, 316 |

Each only guards with `if (raw)`. A corrupt entry, or one written by an older
build under the same key, throws inside an effect and blanks the surface.

- **Severity**: LOW–MEDIUM (silent white-screen from client state)

### 5.7 `?intent=creator` is dropped on the guest journey (found while verifying 5.3)

**Status: OPEN — needs a decision. Not fixed in this pass.**

Live, against the temp-copy server:

```
GET /become-creator                        -> 307 location: /settings/billing?intent=creator
GET /settings/billing?intent=creator       -> 307 location: /login?redirect=%2Fsettings%2Fbilling
GET /login?redirect=%2Fsettings%2Fbilling  -> 200
```

`resolveDestination` normalizes on entry (`state.ts:159`) and `normalizePath` splits
at `?`, so the resolver never sees a query string; `loginPathFor` therefore emits a
`?redirect=` with the intent already stripped. `postAuthDestination` strips it again
at `state.ts:259` even if it survived.

- **Impact**: `BillingClient.tsx:45` initialises
  `tab = initialIntent === "creator" ? "plans" : "billing"`. A guest following
  `/become-creator`, signing in, and reaching `/settings/billing` lands on the
  **billing** tab, not **plans** — the "become a creator" click does not open the
  surface that sells it. Not a security issue: only a preselected tab is lost.
- **Why not fixed here**: closing it means editing `loginPathFor` **and**
  `postAuthDestination` — both links of the `?redirect=` chain, i.e. the
  open-redirect boundary (`isSafeRedirectPath` → canonical resolver). That is a
  deliberate change to auth-critical code, not a containment fix.
- **Severity**: LOW (UX; the destination itself is correct)

**Verified correct on re-inspection (2026-09-26):**

| File | Lines | Guard |
|---|---|---|
| `src/services/storage.ts` | 13–18 | `try/catch` |
| `src/features/search/SearchNext.tsx` | 93–96 | `try/catch` |
| `src/features/hashtags/HashtagExploreNext.tsx` | 46–49 | `try/catch` |
| `src/features/feednext/…/useFeedRuntime.ts` | 44–53, 211–221, 315–321 | `try/catch` |
| `src/features/feed/FeedController.tsx` | 53–61 | `try/catch` |
| `src/features/feed/FeedDataSource.ts` | 88–91 | `try/catch` |

The two server-side `JSON.parse` calls (`webhooks/razorpay`, `webhooks/bunny`) parse
a body the route has already validated and are intentionally outside this finding.

---

## 6. Open blockers

| # | Blocker | Owner |
|---|---|---|
| **P0** | **Bunny.net subscription expired** — all three zones return 403 `Domain suspended or not configured`. Blocks upload, playback, poster geometry and media-dependent QA. | **User — renew** |
| P1 | **Razorpay webhook not activated** (dashboard endpoint + signing secret → `RAZORPAY_WEBHOOK_SECRET`). Without it a paid user never gains the plan. | **User — dashboard** |
| P1 | **Launch pricing not yet bridged** — `RECURRING AMOUNT ₹99` today. Needs a 1-cycle ₹300-off offer created in the Razorpay dashboard, then `RAZORPAY_OFFER_PRO_INTRO` set and `RAZORPAY_PLAN_PRO_MONTHLY` repointed to `plan_TgZVpI8HD0bEZn`. | **User — dashboard + env** |
| P2 | Supabase signup email template change — **DEFERRED — REQUIRES FUTURE SUPABASE EMAIL TEMPLATE CHANGE** | Deferred, documented |
| P2 | Bunny CDN re-verification | Deferred until renewal |

---

## 7. Next steps after sign-off

1. Commit the fixes individually (no `git add .`; read
   `docs/security/GITHUB-PUSH-GUIDELINES.md` first).
2. Report the three user-side Razorpay steps above.
3. After Bunny renewal: re-probe the three zones, verify production feed media,
   run upload end-to-end, and re-run the `/video/[id]` viewport check that §3
   could not cover.
