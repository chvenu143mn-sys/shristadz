# Fixes applied in this pass

Every entry: what was wrong, why, the change, and the **browser re-verification**
that proves it. All fixes typecheck + lint + verify:* + `test:visual` clean.

---

## F1 — Onboarding skipped its welcome slides for every fresh user

**Status: FIXED — VERIFIED in browser**

- **File**: `src/app/(auth)/onboarding/OnboardingClient.tsx:82`
- **Root cause**: the resume-step value was clamped with
  `Math.max(stepIndexFor(resumeStep), SLIDES_COUNT)`, which forces the index to at
  least `SLIDES_COUNT`. A brand-new user with no saved progress therefore started at
  slide 4 of 6 — the three welcome slides were unreachable on first run.
- **Fix**: `Math.max(stepIndexFor(resumeStep), SLIDES_COUNT)` → `stepIndexFor(resumeStep)`.
- **Verification**: created a second test account end-to-end. Onboarding opened on
  **`Step 1 of 6`**, then walked `2 of 6 → 3 of 6 → 4 of 6 (interests) →
  5 of 6 (username) → 6 of 6 (creator)` and completed to `/feed`.

---

## F2 — Username field claimed "That username is taken." for local errors

**Status: FIXED — VERIFIED in browser**

- **File**: `src/app/(auth)/onboarding/OnboardingClient.tsx`
- **Root cause**: two competing sources of truth — a duplicate
  `<p class="au-error">That username is taken.</p>` block and the live hint. The
  duplicate fired for *any* non-available state, so a too-short or invalid-character
  value (a purely local validation, never sent to the server) told the user their
  name was taken, which is false.
- **Fix**: single source of truth. State gained a `taken` flag; **only** a real
  server answer of `available === false` sets it. The hint div carries
  `role={taken ? "alert" : undefined}` and the error colour only when `taken`;
  the duplicate `<p>` block was deleted.
- **Verification** (username input, reading text + computed colour + role):

  | Input | Rendered hint | Colour | role |
  |---|---|---|---|
  | `ab` | `At least 3 characters.` | `rgb(255,255,255)` | — |
  | `ab!#` | `Lowercase, numbers, underscores only.` | `rgb(255,255,255)` | — |
  | `qaprobe87661` (exists) | `Already taken` | `rgb(239,68,68)` red | `alert` |
  | `qaphase3` | `Available!` | `rgb(255,255,255)` | — |

  No false "taken" on local validation; red + `role="alert"` only on a genuine
  server answer.

---

## F3 — Seven form/flow error surfaces were not announced to screen readers

**Status: FIXED — VERIFIED in browser**

`role="alert"` added to:

| File | Line |
|---|---|
| `src/app/(auth)/login/parts/LoginForm.tsx` | 157 |
| `src/app/(auth)/signup/parts/SignupFormFields.tsx` | 176 (form error), 179 (terms error) |
| `src/app/(auth)/reset-password/page.tsx` | 168 |
| `src/app/(auth)/forgot-password/page.tsx` | 91 |
| `src/app/(main)/become-creator/BecomeCreatorClient.tsx` | 229 |
| `src/app/(main)/settings/billing/BillingClient.tsx` | 284 |

(9 other sites already had it.)

- **Verification — login field errors**: empty submit produced
  `{"role":"alert"}` on *Enter your email address.* and *Enter your password.* with
  `aria-invalid="true"` on both fields.
- **Verification — login form error**: wrong password →
  `{"cls":"au-error","role":"alert","txt":"Invalid email or password."}`,
  still on `/login?redirect=%2Fupload` (redirect preserved through failure), and the
  message is generic (no user enumeration).
- **Verification — signup**: empty submit produced **4** alerts with `role="alert"`
  (name, email, password, confirm) **plus** the terms error and the form-level error.

---

## F4 — (DEFERRED, not fixed) login → signup drops `?redirect`

**Status: DEFERRED**

- `src/app/(auth)/login/parts/AuthFooter.tsx` links to a bare `/signup`.
- Verified: `/login?redirect=%2Fupload` → *Create an account* → `http://localhost:3110/signup`
  (param gone), and `/signup` ignores it on completion (`resolvePostAuthDestination(null)`).
- Why deferred: a brand-new user must be routed through onboarding, and `finish()`
  hard-codes `/feed` in two places. Carrying the param means threading it through
  onboarding *and* validating it with `isSafeRedirectPath`.
- Tracked in `REMAINING_ISSUES.md` as a UX gap, not a defect.

---

## F5 — Search results linked to GUID-only routes using a username

**Status: FIXED — route behaviour VERIFIED in browser**

- **File**: `src/features/search/SearchNext.tsx:732` (creators), `:748` (brands)
- **Root cause**: `` href={`/creator/${u.username}`} `` and
  `` href={`/brand/${u.username}`} ``, but
  `creator/[id]/page.tsx:11` and `brand/[id]/page.tsx:11` run `isValidGuid(...)` and
  otherwise render **"Creator not found" / "Brand not found"**. Every people/brand
  search result would land on a not-found page. Every other surface in the app
  (`DiscoverNext`, `TrendingNext`, profile lists) correctly passes `c.id` / `b.id`.
- **Fix**: both hrefs now use `u.id`.
- **Verification**:

  | URL | Result |
  |---|---|
  | `/creator/qaprobe87661` (username) | 200 but body = **"Creator not found"** |
  | `/u/qaprobe87661` | 200, title `QA Phase Two (@qaprobe87661) \| Getnayi` |
  | `/brand/somenonexistent` | 200 but body = **"Brand not found"** |
  | `/creator/5a3af56b-8c4b-4642-8bc0-f16b9dee9643` (GUID) | 200, **not** "not found" |

- **Latency note**: no creator/brand result currently exists to click through (see
  `FEATURE_GAP.md` — the creators/brands search branch cannot return rows today),
  so the fix is verified at the route level rather than by clicking a live result.

---

## F6 — `AppBoot` painted a full-screen error and its "Try again" never retried

**Status: FIXED — gate re-verified**

- **File**: `src/components/flow/AppBoot.tsx`
- **Two defects**:
  1. **The recovery button was cosmetic.** `retry()` reset phase and incremented
     `attempt`, but the boot effect starts with `if (ran.current) return;`, and
     nothing cleared `ran.current`. Clicking *Try again* therefore hid the overlay
     and never re-ran `/api/flow/state` — the safety net stayed disarmed.
  2. **A single slow read produced a full-screen "We couldn't load your account".**
     `REQUEST_TIMEOUT_MS = 6_000` aborted the read; in dev a first-hit route
     compile takes 20–30 s, so the check failed while the page underneath was
     perfectly fine. Observed **three times**: interactively on `/settings`, on
     `/search/results`, and in the visual suite (2 failing screenshots).
- **Fix**:
  - `retry()` now clears `ran.current` so the effect actually re-runs.
  - Added `RETRY_TIMEOUT_MS = 3_000`: on the first network failure the boot
     silently re-attempts once (6 s + 3 s = 9 s, matching `HARD_TIMEOUT_MS`)
     before surfacing the overlay.
  - `console.error("[boot] resolution failed …")` now fires **only** on the final
     failure, so a recovered transient no longer raises the dev reticle
     `1 Issue` badge (that badge was itself part of the visual diff).
- **Verification**: static gate green; `test:visual` **10/10**, zero snapshot updates.

---

## F7 — `Creator & billing` had no purchase button on desktop

**Status: FIXED — VERIFIED in browser (3 defects in one flow)**

Reported live during the audit: *"there is no option to purchase plan in Creator &
billing"* → *"no physical button to purchase plan"*.

- **File**: `src/app/(main)/settings/billing/BillingClient.tsx`

### 7a — the paid tier rendered no CTA at all (root cause)

- **Root cause**: the tier CTA was gated on `canAct = Boolean(href) && rank > current`,
  where `href` came from `links.PRO = process.env.RAZORPAY_LINK_PRO` — a **static
  Razorpay payment link**. But the button it renders does not use that link; it calls
  `handleCheckout()` → `POST /api/billing/checkout`, which resolves a plan from
  `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`/`RAZORPAY_PLAN_PRO_MONTHLY` (falling back to
  the link only if the API is unconfigured). Two different config paths, gated on one.
  With `RAZORPAY_LINK_PRO` unset, `canAct=false` and the **Creator Pro** card fell
  through to the note branch, rendering the literal copy **"Included on every account."**
  for a ₹399 plan — with zero buttons.
- The only unconditional CTA (`.st-priceSticky` "Start Creator Pro") is `display:none`
  at `min-width:768px` (`settings.css:795`) — the mobile-only buy bar. So **every
  viewport ≥768px had no way to purchase anything.**
- **Fix**: `canAct = card.id !== "FREE" && PLAN_RANK[card.id] > PLAN_RANK[plan]`. The CTA
  no longer depends on a payment link it never uses. The unreachable `FREE` branch (which
  linked "Request Elite" on the *Free* card) was removed with its now-unused `Link` import
  and `href`/`paymentHref`/`monthlyHref` locals.

### 7b — every checkout failure was silent

- **Root cause**: `handleCheckout()` sets `checkoutPlan` in `finally`, but both error
  renderers were guarded by `checkoutPlan === <plan>`:
  `{checkoutError && card.id === checkoutPlan && …}` (tier) and
  `{checkoutError && checkoutPlan === config.targetPlan && …}` (sticky).
  Since `finally` always nulls `checkoutPlan`, **both conditions are permanently false** —
  a failed checkout produced no message, no state change, just a button that briefly read
  "Starting…" and did nothing.
- **Fix**: added `checkoutErrorPlan` state, set alongside `checkoutError`, and both
  guards now compare against it. Added `role="alert"` to both sites (consistent with F3).

### 7c — the error colour token did not exist

- **Root cause**: all three sites used `color: var(--au-error)` — a custom property that
  is **defined nowhere in `src`** (the auth namespace defines `--au-danger`; settings
  defines `--st-error`). `var()` with no match and no fallback invalidates the
  declaration, so the text computed to inherited `rgb(255,255,255)` — an error
  indistinguishable from body copy. Only these 3 occurrences existed app-wide.
- **Fix**: `var(--au-error)` → `var(--st-error)` (defined at `settings.css:16` for
  `.st-root`, confirmed present as an ancestor of `.st-priceTierHint`).

### Verification (live, `localhost:3110/settings/billing?intent=creator`, 912px)

| Tier | Before | After |
|---|---|---|
| Free | note "Your current plan." | note "Your current plan." (unchanged) |
| **Creator Pro** | note **"Included on every account."**, `btns: []` | **`button.st-btn--primary` "Start Creator Pro" 157×52** |
| Elite | "Request Elite" | "Request Elite" (unchanged) |

Clicking the new button → `POST /api/billing/checkout` → **404**, and the failure now
renders as `role="alert"` **"This plan is not available for purchase"** in
`rgb(229, 72, 77)` (red), with the button re-enabled. Mobile sticky bar unaffected.

- **Gate**: `typecheck` ✓ · `lint` 0 errors / 21 warnings ✓ · `verify:css` ✓ ·
  `verify:illustrations` ✓ · `verify:tokens` ✓ · `test:visual` **10/10, zero baseline
  updates** ✓.

### 7d — the API checkout path could never succeed (three invalid fields)

**Status: FIXED — VERIFIED end-to-end in browser**

Once `RAZORPAY_PLAN_PRO_MONTHLY` was set, clicking the CTA returned **500
`{"code":"INTERNAL","message":"Failed to create checkout"}`** instead of a checkout URL.
Reproducing the exact payload the route sends against `api.razorpay.com` exposed three
independent rejections, each of which alone is fatal — the route swallows the API error,
falls back to `getSubscriptionLink()` (null, since `RAZORPAY_LINK_PRO` is unset) and
re-throws:

| Field sent | Razorpay's answer | Fix |
|---|---|---|
| `total_count: 0` (`checkout/route.ts:70`, commented *"0 = recurring until cancelled"*) | `BAD_REQUEST_ERROR` — *"The total count must be at least 1."* Omitting it is no better: *"Perpetual subscriptions are not enabled for this account. total_count is required."* | `total_count: 1200` (the documented 100-year ceiling) |
| `customer_details: { name }` | `BAD_REQUEST_ERROR` — *"customer_details, notify is/are not required and should not be sent"* | removed |
| `notify: true` | same 400 (the API's field is `customer_notify`) | `customer_notify: 1` |

- **Root cause**: the payload had never been executed against the live API — the button
  was untestable until the plan id existed, so all three had been dormant behind the
  404 in 7a.
- **Fix**: `total_count: 1200` + `customer_notify: 1`, `customer_details`/`notify`
  dropped; `expire_by = now + 30 min` added (see 7e).

### 7e — an abandoned checkout locked the account out for 24 hours

**Status: FIXED — VERIFIED in browser**

- **Root cause**: `POST /api/billing/checkout` writes `pendingSubscriptionId` /
  `pendingSinceAt` before calling Razorpay, and the **webhook cleared them only on
  `ACTIVATED`** (`webhooks/razorpay/route.ts:232`). A payment page the customer simply
  closes never produces a webhook — so `hasActiveOrPendingSubscription()` reported a
  pending checkout until the 24h staleness window in `razorpay.ts:80` lapsed, and every
  retry returned **409 `CHECKOUT_IN_PROGRESS`**. Every non-activation outcome
  (`cancelled`, `halted`, `completed`, `refund`) had the same hole.
- **Fix** (three parts):
  1. `razorpay.ts` → `isPendingSubscriptionUnpayable()` fetches the stored subscription
     and reports `cancelled` / `completed` / `expired` / `failed`. It **fails closed**:
     no credentials or an unreachable API keeps the block in place, so the duplicate
     guard is not weakened.
  2. `checkout/route.ts` reconciles before refusing — an unpayable pending is cleared
     and the checkout proceeds; an in-flight one still 409s.
  3. `webhooks/razorpay/route.ts` clears the pending columns on **any** applied event
     for that `subscriptionId`, not only `ACTIVATED`.
- Also set `expire_by: now + 30 min` on creation, so an abandoned payment page becomes
  unpayable (and therefore reconcilable) instead of staying `created` forever.

**Verification** — the QA account was left holding the pending row from a deliberately
abandoned checkout (`sub_TgZfjKt8dW64UX`, cancelled at Razorpay). Before the fix that
meant a 24h lockout; after it, clicking **Start Creator Pro** again returned a live
checkout: `rzp.io/rzp/IYvt8oSm` → **302** → `sub_TgZnO6bTfFVloC`. The new subscription
reports `expire_by = created_at + 1797s` (30 min). Test subscriptions were then cancelled
so the stored pending points at an unpayable row — self-healing on the next click.

### F7 verification — purchase now reaches real hosted checkout

**Status: FIXED — purchase path live in test mode**

| | Before this audit | After |
|---|---|---|
| Creator Pro CTA | none ≥768px; "Included on every account." | `button.st-btn--primary` "Start Creator Pro" 157×52 |
| Click result | n/a | `POST /api/billing/checkout` → `rzp.io/rzp/…` → **302** → Razorpay hosted page |
| Failed checkout | silently did nothing | `role="alert"` message in `rgb(229,72,77)` |
| Razorpay API host | `api.razorpay.in` (resolves to `127.0.0.1` on all public resolvers) | `api.razorpay.com` |

Hosted page, read from the live DOM:

```
Your Subscription at Getnayi
Getnayi Creator Pro Launch — Creator Pro first billing cycle at the Rs 99 launch price
₹ 99.00 × 1 unit      PAYABLE NOW ₹ 99.00      RECURRING AMOUNT ₹ 99.00
```

**Plans created** (Razorpay test mode): `plan_TgZVowYLBsBsTq` (₹99 launch, in
`.env.local`) and `plan_TgZVpI8HD0bEZn` (₹399 standard).

### Launch price: still an open, user-side step

**Status: DEFERRED — REQUIRES RAZORPAY DASHBOARD (user action)**

`RECURRING AMOUNT ₹ 99.00` above is the gap: Razorpay plans carry a fixed `amount` per
cycle, so a ₹99-first-then-₹399 ladder needs a **first-cycle offer**. Three mechanisms
were checked against the live API:

- `POST /v1/offers` → **HTTP 405**; docs confirm subscription offers are dashboard-only.
- Plan switch (`PATCH /v1/subscriptions` with `schedule_change_at`) → rejected while the
  subscription is `created`, and **UPI/emandate subscriptions cannot be updated at all**
  (`BAD_REQUEST_ERROR`) — fatal in India.
- **Offer at creation** → the only mechanism that works for every payment method.

Remaining steps (all in the Razorpay dashboard, then one env var):

1. Subscriptions → Offers → create a flat **₹300 off, redemption limited to 1 cycle**
   offer applicable to *all* payment methods; copy the `offer_…` id into
   `RAZORPAY_OFFER_PRO_INTRO` (already wired — unset means no offer).
2. Repoint `RAZORPAY_PLAN_PRO_MONTHLY` at the **₹399 standard** plan
   (`plan_TgZVpI8HD0bEZn`), so renewals never drift down to ₹99.
3. Dashboard → Webhooks → `https://<domain>/api/webhooks/razorpay` with the signing
   secret in `RAZORPAY_WEBHOOK_SECRET`. **Without this no payment ever activates a plan.**

The webhook's amount allowlist already accepts both prices (`amountPaise: 39900` +
`introAmountPaise: 9900`), so either plan id validates cycle 1 and cycle 2.

- **Gate after all F7 changes**: `typecheck` ✓ · `lint` 0 errors / 21 warnings ✓ ·
  `verify:css` ✓ · `verify:illustrations` ✓ · `verify:tokens` ✓ · `vitest` **48 files /
  278 tests passed** ✓ · `test:visual` **10/10, zero baseline updates** ✓.

## F8 — `npm test` failed 91 tests that had never run successfully

**Status: FIXED — 278/278 pass**

- **Root cause**: the tracked `vitest.config.ts` had no `esbuild.jsx` override, and
  `tsconfig.json:18` sets `"jsx": "preserve"` (Next's default). esbuild therefore compiled
  every `.tsx` test with the **classic** runtime, so the first `render(<X/>)` threw
  `ReferenceError: React is not defined` — **91 failures across 25 files**, none of them
  assertion failures. The official gate never ran `vitest`, so this was invisible.
- An **untracked** `vitest.config-venu.ts` (not in git) already carried the fix, which is
  why it looked fine locally.
- **Fix**: `esbuild: { jsx: 'automatic' }` in `vitest.config.ts`. Turning the suite on
  then exposed 4 real failures in the webhook route test — `createAdminClient()` was
  executing unmocked on the paths 7e newly clears — fixed by an inert
  `vi.mock("@/lib/supabase/admin", …)` in `route.test.ts`, matching the pattern already
  used by `subscription-reconcile/route.test.ts`. **278/278 now pass.**

---

## F9 — the six "new findings" of `FINAL_REGRESSION.md` §5

**Status: 4 `FIXED` · 1 `RETRACTED` · 1 awaiting the owner's go-ahead**
**Plus one new finding opened while verifying (9g)** — logged, not fixed.

Written test-first: each behavioural fix got a failing test before the change, and
the suite was watched going red → green.

### 9a — `handle_new_user` had no DDL in `supabase/migrations` — `FIXED`

- **Verified**: the live database has the function **and** the trigger
  `on_auth_user_created AFTER INSERT ON auth.users → handle_new_user()`
  (`SECURITY DEFINER`, `set search_path to 'public','pg_temp'`), and **0**
  `auth.users` rows are missing their `public."User"` row. The other four
  `protect_*` triggers were already captured
  (`202608090001`, `202608150001`, `20260831040000`, `202609160002`).
- **Test (RED)**: `src/lib/db/migrations.test.ts` reads every
  `supabase/migrations/*.sql` and asserts both the function and the trigger are
  declared. Failed with **2 assertion errors** — no match anywhere in the tree.
- **Fix**: `supabase/migrations/202609260001_handle_new_user_trigger.sql`. The body
  is a verbatim `pg_get_functiondef()` of the live object (not a retype), plus an
  idempotent `do $$ … end $$` guard so a restored project creates the trigger only
  when absent.
- **Applied** via MCP and re-read: `md5(prosrc)` before = after =
  `1f1c1689bae5b67acfc2e878f998e355`, `length` 1958 = 1958, trigger count still 1 —
  i.e. the migration is valid SQL and changed production by **nothing**.

### 9b — five unguarded `JSON.parse` on persisted state — **`RETRACTED`**

The finding was **wrong**. Every one of the seven client-side call sites is already
wrapped in `try/catch {}`:

| Site | Lines |
|---|---|
| `src/services/storage.ts` (`safeGet`) | 13–18 |
| `src/features/search/SearchNext.tsx` | 93–96 |
| `src/features/hashtags/HashtagExploreNext.tsx` | 46–49 |
| `src/features/feednext/…/useFeedRuntime.ts` | 44–53, 211–221, 315–321 |
| `src/features/feed/FeedController.tsx` | 53–61 |
| `src/features/feed/FeedDataSource.ts` | 88–91 |

The original pass grepped single lines, saw `if (raw)` / `JSON.parse(…)` without
noticing the `try` on the line above, and reported it. **No code change**; the
`FINAL_REGRESSION.md` §5.6 and `REMAINING_ISSUES.md` entries are corrected to say so.

### 9c — `/become-creator` missing from the guest allowlist — `FIXED` (narrower than first written)

- **Test (RED)**: `src/lib/flow/state.test.ts` → `isPublicPath("/become-creator")`
  returned `false` (`expected false to be true`), plus a companion assertion that
  `/settings/billing` is **still** gated (passed both before and after).
- **Fix**: one entry in `PUBLIC_EXACT`. Safe because the page only performs a static
  `redirect()` — it reads no input, and its target `/settings/billing` stays gated.
- **What it actually changes** (corrected 2026-09-26 after measuring — the first
  wording of this entry claimed it carries `intent=creator` through login; it does not):

  1. **Already-signed-in visitor** opening `/login?redirect=%2Fbecome-creator` now
     resolves to the legacy entry point — `login/page.tsx:30` only honours
     `?redirect=` when `isPublicPath(requested)` — so the chain 307s on to
     `/settings/billing?intent=creator`. Before, `postAuthDestination(state, null)`
     swallowed it and sent them to `/feed`.
  2. **Signed-out visitor** is *not* changed on the primary path. Measured live
     against the temp-copy server:
     ```
     GET /become-creator                        -> 307 location: /settings/billing?intent=creator
     GET /settings/billing?intent=creator       -> 307 location: /login?redirect=%2Fsettings%2Fbilling
     GET /login?redirect=%2Fsettings%2Fbilling  -> 200
     ```
     The server-side `redirect()` in `page.tsx` fires before the client guard ever
     evaluates `/become-creator`, so the allowlist entry is not consulted there.

  The entry makes the allowlist consistent with the page's documented purpose; it does
  **not** by itself deliver the "guest sees the journey" outcome 5.3 asked for. What
  blocks that is 9g.

### 9g — `?intent=creator` is dropped on the guest journey — `FIXED`

Discovered while verifying 9c; **closed 2026-09-26** after the owner said go.

**What was actually wrong** — three independent strips, not the two first written:

1. `middleware.ts` stamped `x-pathname` with `request.nextUrl.pathname` **only**, so
   the query never entered the server guard chain at all. This is the one that
   fired: `settings/layout.tsx:6` runs `requireAuth()` **before** the page renders,
   and `routes.ts:16-21` rebuilds the login URL from that header — which is why the
   observed 307 read `?redirect=%2Fsettings%2Fbilling`.
2. `resolveDestination` normalized on entry (`state.ts:160`) and handed the
   normalized path to `loginPathFor`, so a query that *did* arrive was gone before
   the redirect was built.
3. `postAuthDestination` normalized again (`state.ts:259`).

**User-visible effect**: `BillingClient.tsx:45` initialises
`tab = initialIntent === "creator" ? "plans" : "billing"` — a guest who followed
`/become-creator`, signed in, and reached `/settings/billing` landed on the
**billing** tab instead of **plans**.

**The fix — 3 files:**

- `src/middleware.ts` — `x-pathname` now carries `pathname + search`. Every consumer
  (`enforceFlow`, `requireAuth`, `requireFlowUser`, the page guards) normalizes
  before making a routing decision and none compares the header for equality, so
  this is safe for all of them; it also repairs query loss on any
  settings / profile / saved / upload page, not just billing.
- `src/lib/flow/state.ts` — new `carryQuery()` + `LOGIN_QUERY_ALLOWLIST = {intent}`.
  `loginPathFor` encodes the safe query **inside** the `?redirect=` value,
  `resolveDestination` passes the raw path to it, and `postAuthDestination`
  re-attaches it only when the resolver kept the caller in place.
- `src/lib/flow/state.test.ts` — 10 tests (was 2).

**Security**: this does *not* open query strings indiscriminately. `carryQuery`
copies only `intent` and drops everything else at the same point, so
`?next=https://evil.example` is stripped on the way through. `postAuthDestination`
also now refuses a non-same-origin target outright, closing a latent hole —
previously it returned `//evil.example` raw if a caller passed it unvalidated
(every current caller validates with `isSafeRedirectPath`, so it was unreachable,
but it was there). Each emitted redirect is asserted to pass `isSafeRedirectPath`.

**RED -> GREEN:**

```
RED    Tests 5 failed | 4 passed (9)
GREEN  Test Files 1 passed (1), Tests 9 passed (9)  -> 10 after the round-trip test
```

**Live**, on both `:3110` (main repo) and `:3000` (e2e server):

```
GET /become-creator                  -> 307 location: /settings/billing?intent=creator
GET /settings/billing?intent=creator -> 307 location: /login?redirect=%2Fsettings%2Fbilling%3Fintent%3Dcreator
GET /settings/billing                -> 307 location: /login?redirect=%2Fsettings%2Fbilling
GET /settings/billing?next=<host>    -> 307 location: /login?redirect=%2Fsettings%2Fbilling   (stripped)
```

Gates: `typecheck`, `lint` 0 errors, `verify:css`/`verify:illustrations`/`verify:tokens`,
vitest **290/290**, `test:visual` 10 passed / **0 updated**, **`test:e2e` 99 passed (8.6m)**
— including `onboarding-hashtags-oauth.spec.ts:107`, the
`creator intent -> plan selection` journey that asserts `/settings/billing?intent=creator`.

### 9d — dead scroll-snap CSS — `FIXED`

`src/app/globals.css`: removed `.snap-container` + `.snap-item` and the
`prefers-reduced-motion` override that referenced them. The identical dead block in
`apps/admin/src/app/globals.css` was removed too (grep confirms no `.tsx` in either
app uses either class). `docs/testing/TEST_RESULTS.md` — which asserted the feed
suite checks those selectors — is corrected; no test in `tests/` or `src/`
references them, while its `"No videos yet"` claim *was* valid.

### 9e — orphaned `BecomeCreatorClient.tsx` — `FIXED`

Deleted (229 lines). `src/app/(main)/become-creator/page.tsx` is a pure
`redirect("/settings/billing?intent=creator")` with a comment stating the journey
moved, and nothing imported the component. Verified by repo-wide grep and by
`typecheck` / `lint` after removal.

### 9f — 83 orphaned `User` rows — `FIXED`

**Executed 2026-09-26 on owner approval**, after a fresh pre-flight rather than the
earlier measurement — which turned out to be incomplete in one respect.

Pre-flight found **34** foreign keys into `User`, not the 25 first mapped: the
earlier pass missed the snake_case tables (`user_consents`,
`user_notification_preferences`, `push_subscriptions`, `product_questions`,
`legal_*`, `commercial_disclosures`). Every blocker FK (`Report.reporterId`,
`AdminPromotionRequest.*`, `CreatorApplication.reviewedById`) was still 0.

One real difference: **`Notification` owned 31 rows across the orphans** — not
all-zero as first reported, and its FK is `ON DELETE CASCADE`, so the purge would
silently take them.

Safety net taken before deleting anything:

```sql
create table public.user_orphan_backup_20260926         as select u.* ... where orphan;
create table public.notification_orphan_backup_20260926 as select n.* ... where orphan;
-- verified: 83 and 31
```

Then the purge, `delete ... returning`:

```json
{"deleted_rows":83}
{"total_users":29,"auth_users":29,"orphans_left":0,
 "users_backuped":83,"notifs_backuped":31}
```

`total_users == auth_users == 29` — parity restored, 0 orphans left. (The linked
count moved 28 -> 29 between measurement and execution: one genuine signup landed
in the meantime, which is why the totals in the §5.2 block above still read
111/28.)

**Both backup tables are still in the database and are droppable**:

```sql
drop table public.user_orphan_backup_20260926;
drop table public.notification_orphan_backup_20260926;
```
