# Page inventory

Phase 7 — what exists, and what responded.

## Method

Authenticated `fetch()` sweep from the app origin (same session as the browser), plus
navigation checks. First sweep of 20 routes timed out at 60 s — that was cold route
compilation in dev, not route failure; re-run in smaller batches.

## Status sweep — batch 1

| Route | Status | Notes |
|---|---|---|
| `/` | 307 → `/feed` | (a raw `fetch('/')` from a `file`-less origin threw `TypeError: Failed to fetch` — a probe artefact, not a route fault; the redirect itself is confirmed by middleware) |
| `/feed` | 200 | |
| `/discover` | 200 | |
| `/trending` | 200 | title `Trending \| Getnayi` |
| `/categories` | 200 | |
| `/hashtags` | 200 | |
| `/saved` | **200** | re-verified after an earlier run returned 502 during a dev-server crash |
| `/activity` | 200 | |
| `/profile` | 200 | |
| `/settings` | 200 | |

All 200s carried the generic brand title (`Getnayi — Discover. Learn. Shop
Confidently.`) because 44 of 62 pages define no page-level title — see `COPY.md`.

No response body contained `We couldn't load your account`,
`Internal Server Error` or `Application error`.

## Page routes — 62 `page.tsx`

Notable groups:

- **Public**: `/offline`, `/login`, `/login/mfa`, `/signup`, `/forgot-password`,
  `/reset-password`, `/onboarding`, `/auth/verify-email`, `/auth/account/pending`,
  `/auth/account/reactivate`, `/auth/delete-account`, `/legal`,
  `/legal/terms`, `/legal/cookies`, `/legal/guidelines`, `/legal/[slug]`, `/privacy`
- **Public content** (behind `(main)` layout `enforceFlow`): `/feed`, `/search`,
  `/search/results`, `/discover`, `/trending`, `/categories`, `/category/[id]`,
  `/hashtags`, `/h/[tag]`, `/best/[slug]`, `/product/[id]`, `/video/[id]`,
  `/video/[id]/comments`, `/u/[username]`, `/creator/[id]`, `/brand/[id]`,
  `/about`, `/contact`, `/help`, `/security`, `/become-creator`, `/activity`,
  `/alerts`
- **Session-guarded** (`requireAuth` → `/login?redirect=<path>`): `/saved`,
  `/profile`, `/profile/edit`, `/profile/followers`, `/profile/following`,
  `/upload`, `/settings` (+ 9 sub-pages), `/settings/media/[id]/analytics`
- **Flow-guarded**: `/creator/setup`, `/creator/workspace`, `/settings/billing`,
  `/onboarding`
- Only **5** pages are client components (`forgot-password`, `reset-password`,
  `saved`, `profile/followers`, `profile/following`); the other 57 are server
  components.

## API routes — 86 `route.ts`

- ~60 session-guarded (401 without a session)
- ~22 public: `flow/state`, `categories`, `brands*`, `creators*`, `products*`,
  `trending`, `health`, `legal/[slug]`, `legal/status`, `hashtags/videos`,
  `username/availability`, `users/[id]`, `users/[id]/liked`,
  `users/by-username`, `videos/[id]/watermark`, `events/batch`, `csp-report`,
  `vitals`, `weekly`, `waitlist`
- Cron (`CRON_SECRET` bearer): `api/cron/account-cleanup`,
  `api/cron/subscription-reconcile`
- Webhooks: `api/webhooks/bunny` (IP allowlist),
  `api/webhooks/razorpay` (signature)

Endpoints exercised live in this pass:

| Endpoint | Observed |
|---|---|
| `GET /api/flow/state?path=…` | 200 (and one network failure → F6) |
| `POST /login`, `POST /signup`, `POST /onboarding` (server actions) | 200 / 303 |
| `GET /api/username/availability?username=…` | 200, ~2–4 s |
| `PATCH /api/auth/mfa` | 200 |
| `GET /api/search?q=…` | 200 |
| `GET /api/categories` | 200 ×24 (limit is 120/min, so no 429 expected) |
| `GET /api/feed` | 200 |
| `GET /api/products/[id]/clicks` | 200 |
| `GET /api/users/by-username/[username]` | 200 |
| `POST /api/events/batch` | 204 |
| `POST /api/csp-report` | 200 |
| `GET /api/session` (no query) | **404** — this route does not exist; probes must use `?path=` |

## Landing behaviour

- `/` → 307 `/feed` (middleware).
- Authenticated `/login` → 307 `/feed`.
- `/search` with no query → 307 `/discover`.
- Anonymous `/settings`, `/profile`, `/saved`, `/upload` → `/login?redirect=<path>`.
