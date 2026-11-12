# GETNAYI — ROUTE GUARD TEST PLAN

- **Date**: 2026-11-06 · **Mode**: READ-ONLY (plan only — no execution).

## 1. Scope

Playwright e2e covering the authorization matrix + guards. Use **non-production** test accounts (fixtures via `tests/e2e/helpers.ts` pattern: `loginAsFreshUser`, `cleanupE2eUser`) and non-production payment flow (no real Razorpay).

## 2. Test matrix

| # | Scenario | Route/API | Expected |
|---|---|---|---|
| T01 | Guest → protected page | `/settings`, `/profile`, `/saved`, `/activity`, `/upload` | redirect `/login?redirect=...` |
| T02 | Guest → API protected | `/api/me`, `/api/billing/checkout`, `/api/feedback` | 401 |
| T03 | Guest → `/brand/application` | page | redirect `/login?redirect=/brand/application` |
| T04 | Signed-in consumer → `/upload` | page | redirect `/become-creator` |
| T05 | Signed-in consumer → `/creator/workspace` | page | flow → `/settings/billing?intent=creator` (or /become-creator) |
| T06 | Unapproved user → checkout API | `/api/billing/checkout` {planId:PRO} | 403 CREATOR_APPROVAL_REQUIRED |
| T07 | Approved-but-FREE creator → workspace | `/creator/workspace` | flow → billing intent=creator |
| T08 | Paid active creator, setup incomplete → workspace | page | flow → /creator/setup |
| T09 | Paid active creator, setup complete → workspace | page | 200, workspace renders |
| T10 | Pending creator application → `/brand/application`? | page | should show approved? verify state |
| T11 | Brand applicant pending → deals post | `/api/deals` | 403 (profile/approval gate) |
| T12 | Approved brand with complete profile → deal post | API | 200 |
| T13 | Cross-user resource access | `/api/videos/[other]`, profile edit of other | 403/404 |
| T14 | Direct URL bypass (deep link) | `/settings/billing?intent=creator` signed in | renders, no 401 |
| T15 | Refreshed session mid-flow | navigate after long idle | no dup login (session refresh) |
| T16 | MFA bypass | API without verified ticket (when factor on) | 403 MFA_REQUIRED |
| T17 | Admin without gate | `apps/admin` panel | 404 (no gate cookie) |
| T18 | Admin with gate, no admin role | panel | redirect main site |
| T19 | Account deletion pending | `/account/pending`, login | purge flow honored |
| T20 | Bad plan id/cycle | checkout API | 400 |
| T21 | Rate limits | burst checkout/auth | 429 |
| T22 | Blocked user counts | `/settings/blocked` | renders |

## 3. Viewports

390×844, 430×932, 768×1024, 1440×900 (Phase 8).

## 4. Artifacts

Screenshots (per viewport/state), console logs (`page.on('console')`), network failures (`page.on('requestfailed')`), traces on failure.

## 5. Execution notes

- Requires dev server + Supabase env + fixture creds (`E2E_*`).
- Do **not** run against production DB/users; use a separate test project or the fixture lifecycle helper.
- Mark skipped: Google OAuth test needs a real provider session — use `signInWithGoogle` only if test OAuth configured.
