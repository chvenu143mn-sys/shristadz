# Loading states & performance

Phase 12/13.

## Loading affordances — `VERIFIED`

| Surface | Behaviour |
|---|---|
| Login submit | button label → *Signing in…* and disabled while the server action runs (verified: a second click was impossible — the exact-match selector found no `Sign in` button mid-flight) |
| Onboarding username | live *Checking…* → *Available!* / server reason, ~2–4 s per call |
| MFA / recovery codes | *busy* state; generate action disabled until a valid 6-digit code is entered |
| Sign-out | sheet button → *Signing out…* while the server action runs |
| Upload | *Post review* disabled until a video is attached; submitting without one yields the `role="alert"` error |
| Cold start | `SplashScreen` holds for ~1400 ms after hydration (+420 ms fade) and writes `getnayi:splash-shown`; the visual suite gates on that flag |

## Measured in this pass (dev, cold `.next`)

Times come from the dev server log after `.next` was moved aside, so **these are
cold-compile numbers, not production numbers**:

| Event | Time |
|---|---|
| Server ready | 20.2 s |
| First `/settings` render | 30.2 s (`GET /settings 307 in 30197ms`) |
| `/signup` first hit | 21.3 s |
| `/forgot-password` first hit | 29.6 s |
| `/onboarding` first hit | 21.8 s |
| `/upload` first hit | 9.3 s |
| `/settings/account` first hit | 20.0 s |
| `/api/flow/state` first compile | 8.3 s |
| Warm repeats of the same routes | 0.2 – 1.5 s |

Warm-path API latencies observed: `/api/search` 0.3–0.9 s, `/api/feed` ~0.7 s,
`/api/categories` 0.2 s, `/api/products/[id]/clicks` 0.3–0.5 s,
`/api/username/availability` 0.3–2.4 s (first hit 2.2 s).

## Timeouts that matter

| Guard | Value | Effect |
|---|---|---|
| `AppBoot.REQUEST_TIMEOUT_MS` | 6 s → retry 3 s | aborts the boot read; **was** producing spurious full-screen errors — fixed as F6 |
| `AppBoot.HARD_TIMEOUT_MS` | 9 s | last-resort *This is taking longer than expected.* |
| entitlement read in `flow` | 5 s | logs `[flow] entitlement read failed: entitlements timed out after 5000ms`; page still 200 after 9.3 s |
| `next()` / availability probes | ~2–4 s | acceptable for a live-validated field |

## Network observations — `VERIFIED`

- **Everything media is 403** while the Bunny subscription is expired: every
  `getnayi-images.b-cdn.net` cover, every avatar, `playlist.m3u8`, thumbnails. Product
  images report `naturalWidth: 0`. This is the P0 in `REMAINING_ISSUES.md` and it
  makes media LCP/impression measurements meaningless right now.
- No unexpected 4xx/5xx from first-party endpoints during the happy paths.
- `POST /api/events/batch` → 204, `POST /api/csp-report` → 200 — telemetry and CSP
  reporting are live.
- HMR/webpack hot-update requests appear only after source edits; they are not part
  of a normal user session.

## Findings

| # | Severity | Finding |
|---|---|---|
| L1 | LOW (prod) / HIGH (dev) | Cold compiles of 20–30 s are a dev-only artefact of the OneDrive `.next` problem, but they are exactly what exposed the 6 s boot timeout. In production a cold lambda plus a slow Supabase read can still exceed 6 s — hence the retry added in F6. |
| L2 | LOW | `[flow] entitlement read failed: entitlements timed out after 5000ms` stalls a request to 9.3 s; consider raising the timeout or degrading. |
| L3 | INFO | `GET /settings` first hit emits `⨯ Error: Unauthorized` before redirecting — see `SECURITY.md` S3. |
| L4 | BLOCKED | Core Web Vitals for the feed cannot be measured until Bunny is restored. |

## Not measured in this pass

- Lighthouse / Core Web Vitals on production (blocked by P0 and by the lack of a
  clean production deploy of this branch)
- Bundle sizes per route
- Image payload budgets (all images are 403 today)
