# Error states

Phase 11.

## Boot / recovery overlay — `FIXED` (F6)

`src/components/flow/AppBoot.tsx` is the cold-start safety net over
`GET /api/flow/state`.

**Before**: one failed 6 s read produced a full-screen

> **We couldn't load your account**
> We couldn't reach Getnayi. Your data is safe.
> · Try again · Continue to feed · Sign in

covering a page that was, in fact, loaded and usable underneath.

Observed **three times** in this pass:

1. `/settings`, right after opening the sign-out sheet — network proof:
   `GET failed http://localhost:3110/api/flow/state?path=%2Fsettings`.
2. `/search/results?q=…` immediately after a source edit triggered a recompile.
3. `test:visual` — the two failing mobile screenshots were literally this overlay
   instead of `/forgot-password` and `/offline`.

A second defect sat behind it: **"Try again" did not retry.** `retry()` incremented
`attempt`, but the effect begins with `if (ran.current) return;`, so the fetch never
re-ran — the button only hid the overlay and left the safety net disarmed.

**After (F6)**: `retry()` clears `ran.current`; the first network failure retries
silently once (6 s then 3 s, total 9 s = `HARD_TIMEOUT_MS`) before the overlay is
shown; `console.error` fires only on final failure so a recovered transient no longer
raises the dev reticle `1 Issue` badge.

**Verification**: `test:visual` 10/10 with zero snapshot updates.

## Not-found — `PARTIALLY OK`

| Case | Behaviour |
|---|---|
| `/creator/<username>` | Renders **"Creator not found"** + *Go back* — but with **HTTP 200** (soft 404) |
| `/brand/<garbage>` | Renders **"Brand not found"** + *Go back` — also HTTP 200 |
| `/u/<username>` | Real profile (`QA Phase Two (@qaprobe87661) \| Getnayi`) |
| Unknown route | Framework 404 page |

The copy and the recovery action (*Go back*) are right; the status code is not.

## Form / flow errors — `FIXED` (F3)

Every rendered error now carries `role="alert"`. Verified live:

- Login: field errors (*Enter your email address.*), form error
  (*Invalid email or password.*), rate-limit (*Too many sign-in attempts. Try again later.*)
- Signup: 4 field errors + terms error + form error
- Upload: *Add a video to continue.* surfaced as `role="alert"` when submitting with
  no media
- Onboarding username: red hint carries `role="alert"` only for a real server "taken" answer

## Empty vs error — `VERIFIED`

New-account surfaces render honest empty states rather than spinners or errors:

| Route | Copy |
|---|---|
| `/saved` | *No saved videos — Tap Bookmark on any video — it will appear here.* |
| `/activity` | *No activity yet — When creators and shoppers interact with you, it will show up here.* |
| `/alerts` | *No alerts yet* + *Browse Discover* CTA |
| `/search/results` | *No results for "…"* + *Try searching for products, creators, or hashtags on Getnayi.* |

## API errors

- 401/403/500 from session-guarded APIs are surfaced through `apiErrorMessage()`
  (a previous pass normalised 13 sites so an object payload never renders as
  `[object Object]`).
- `GET /api/session` with no query returns the framework 404 page — probes must use
  `?path=`; not a product route.

## Console

- No console errors during the happy-path runs (login, signup, onboarding, search,
  settings, MFA).
- The only console error observed was the intentional
  `[boot] resolution failed:` from `AppBoot` — now emitted only on the final failure.
- Dev server logged `[flow] entitlement read failed: entitlements timed out after
  5000ms` once; the page still returned 200 after 9.3 s.
