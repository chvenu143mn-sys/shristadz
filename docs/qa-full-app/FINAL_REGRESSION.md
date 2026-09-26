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

### 5.1 `handle_new_user` trigger exists in the database but not in `supabase/migrations`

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

### 5.3 Guest allowlist omits the legacy creator entry point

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

`src/app/globals.css:77-86` (`.snap-container`, `.snap-item`) plus the
`prefers-reduced-motion` override at `:120-122`. No component in `src/` uses either
class, and **no test asserts them** — `docs/testing/TEST_RESULTS.md:40` still claims
*"The feed suite also asserts selectors (`.snap-container`, `section.snap-item`)"*,
which grep disproves.

- **Severity**: LOW (dead code + stale doc)
- **Action**: delete the 12 CSS lines and correct the doc

### 5.5 Orphaned `BecomeCreatorClient.tsx`

`src/app/(main)/become-creator/page.tsx` is a pure `redirect()` and never imports
`BecomeCreatorClient.tsx` (229 lines, `default export`). Nothing else imports it
either. Dead client component shipped to the bundle graph.

- **Severity**: LOW (cleanup)

### 5.6 Unguarded `JSON.parse` of persisted client state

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
