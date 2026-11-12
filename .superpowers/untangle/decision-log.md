# Untangle-codebase — Decision log

Survey date: 2026-11-12 (read-only pass). Fix pass started same day, per user "fix all".

## Scope decisions

- **Comments addition: skipped (deferred).** The user said "fix all" referring to the report's A-N fix list. No global comment-removal pass; restating comments are removed only incidentally inside files already being touched.
- **Tests addition: included for the specific findings in the report** (stale visual baselines, z-index order-only test, unreferenced `vitest-server-only-stub.ts`, e2e self-skip hardening, mobile gate). No wholesale test removal beyond verified dead/unreachable coverage.
- **Fix G (admin data-fetch pattern): DELETE `useAdminList`/`useAdminAction`** and convert their ~6 call sites to the dominant hand-rolled fetcher pattern via a single small admin fetch helper. Rationale: one pattern, smaller surface, the hooks were used by only ~6 of ~50 pages.
- **Fix L (mobile cross-app sharing):** no monorepo workspace packaging in this pass (would touch admin build root / Vercel project config). Instead: sync the ported mobile modules with current web behavior, add parity tests pinning the behavior.
- **Fix K / AppBoot / ColdStartWarm:** behavior-preserving structural cleanup only; no runtime-behavior changes to boot/timeout logic.
- **Deferrals (recorded, not silent):**
  - `src/lib/account-lifecycle.ts` / `account-purge.ts` split: documented as one contract in code; structural merge deferred (high risk, low churn savings).
  - Import-time side effect in `src/lib/rate-limit-store.ts` (webhook fire at module scope): lazy-init change included in Fix B.

## Fix order (execute)

A. Admin security consolidation (gate/MFA/idle crypto, cookie names, role predicate, 429 shape) — handled in main thread. DONE 2026-11-12.
   - Created `apps/admin/src/lib/gate-security.ts` (shared crypto, cookie names, TTLs, role predicate; runtime-neutral).
   - Rewired `proxy.ts`, `app/gate/route.ts`, `lib/mfa-session.ts`, `lib/session.ts`, `lib/supabase/actions.ts`, `lib/routes.ts` to consume it.
   - 429 responses unified on `rateLimitedResponse` (RATE_LIMITED code shape).
   - `AUTH_BOOTSTRAP_PREFIXES` moved to `lib/rate-limit-config.ts` (exported), imported by session.ts.
   - Added `lib/gate-security.test.ts` (20 tests incl. node:crypto↔WebCrypto cross-implementation round trips).
   - Verified: admin typecheck green; gate-security/mfa-session/rate-limit-config suites 47/47 pass.
B. Shared Redis REST client + lazy store init. DONE 2026-11-12 — `src/lib/redis.ts` hub; kv/rate-limit-store delegate; store creation lazy (import side-effect-free); admin mirrors applied. Verified: verify:lib-fork 0 drifted; main+admin typecheck; 972 targeted tests pass.
C. Rate-limit registry single-source; drop inline per-endpoint constants after verification. DONE — dropped SEARCH_HOUR/ELITE_REQUEST (registry coverage confirmed); KEPT LOGIN_DAY + BILLING_CHECKOUT (not registry-covered; protection preserved). applyRateLimitHeaders collapsed.
D. `siteUrl()` single source + one pricing truth table. DONE — plan-presentation is the source; pricing-config + subscriptions read from it; share/subscription-alerts use siteUrl(); shared escapeHtml/rupees in src/lib/format.ts (+admin mirror).
E. Shared hooks/formatters. DONE — `useOptimisticToggle` replaces Like/Save twins; `useAppStore` deleted.
F. Dead code deletion (web + admin + store). DONE — barrel + cache/distributed-lock/monitoring/rate-limiting/tracing/copy/search deleted (zero live importers); admin cms-friendly-names/RetryableOperation/rate-limit-config dead exports deleted.
G. Analytics duo collapse (workspace V2→one, video view V2→one) + admin data-fetch single pattern. DONE — admin part (useAdminList/useAdminAction deleted; admin-fetch.ts; 7 pages converted; verified). Web part verified already-complete in tree: WorkspaceAnalytics is a single component with `allVideos` flag (CreatorWorkspaceClient passes it); VideoAnalyticsView deleted (only V2 + types remain); src/features/recommendations and useFlowRole already gone; best/[slug] has no inert ISR config; ProfileMe dual fields resolved; safeBottom prop gone; ReportSheet adapter gone; DiscoverNext uses useBack; followers/following are thin wrappers over shared FollowListPage; PROFILE_TABS single source; AuthFooter merged into src/components/auth/AuthFooter (mode prop; output matches original per-page markup). Remaining item completed manually: ActivityClient local timeAgo replaced with shared src/utils/format timeAgo.
H. ROUTES/NAV classification module (route kinds, feed tabs, nav items).
I. `FollowListPage`, `AuthFooter`, profile tabs single source.
J. Canonical domain exports (deal transitions, security-event types, ilike escaper, 429 builder, capability rule).
K. Invalidate flow role on sign-in/out; `x-pathname` constant; stop swallowing flow errors. DONE — X_PATHNAME_HEADER in src/lib/constants.ts; invalidateFlowRole() at all 6 resetAnalytics() sites; routes empty catch now logs. NOTE: x-pathname literal remains in 5 other readers (feed/(main) layouts, workspace/setup/billing pages) — out of scope, safe to sweep later.
L. Mobile ports synced + parity tests + mobile feed auth. DONE 2026-11-12 — playbackPolicy syncs web dataSaver check (+test); notifications types mirror web (ALIASES map, tests extended); feed api.ts sends Supabase bearer when authed (anonymous path unchanged; note: web /api/feed authenticates via SSR cookie — bearer is latent until route learns header auth, documented in module header).
M. Gates: mobile vitest+typecheck in `npm test`/CI; e2e skips → hard failures where env-guaranteed; stale baselines deleted; z-index order-only. DONE — mobile vitest config root set; package.json test chains mobile suite; ci.yml adds mobile npm ci/typecheck/vitest; feed e2e C/D/G fixture-absence now throws; cms-publish hard-fails on missing env; z-index test order-only; visual config comment fixed.
N. Cruft sweep: tracked root junk + orphaned scripts. DONE — git rm: null, fix_admin_types.js, k6-1m.js, vitest-server-only-stub.ts, 12 qa-*.png, migrate-palettes.ARCHIVED, seed-dev-videos.py, 25 orphaned scripts, 4 stale visual baselines. 4 rate-limit e2e verifiers kept (documented tools).

## Gates (results 2026-11-12)

| Gate | Result |
|---|---|
| typecheck (main) | ✅ pass |
| typecheck (admin) | ✅ pass |
| lint | ✅ 0 errors (76 pre-existing warnings) |
| verify:css | ✅ 27 stylesheets clean |
| verify:illustrations | ✅ 1141 files clean |
| verify:tokens | ✅ tokens fresh |
| verify:lib-fork | ✅ 0 drifted (20 identical, 11 forked) |
| npm test (root) | ✅ 180 files / 1562 tests |
| npm test (admin) | ✅ 25 files / 271 tests |
| npm test (edge) | ✅ 22 tests |
| npm test (mobile) | ✅ 5 files / 53 tests |
| build (temp copy) | ✅ 67/67 static pages, no errors |
| test:visual | ⚠️ 4/8 fail — **pre-existing baseline drift, NOT caused by this refactor** (see below) |

**Visual baseline drift (recorded, not masked):** `/login` (mobile+desktop), `/signup` (mobile), `/forgot-password` (mobile) fail snapshot comparison with stable pixel counts (~6000-24000, 2-3%). Bisect evidence: restoring pristine HEAD versions of the four auth page files reproduces the identical failures (same pixel counts). The drift therefore predates this refactor (stale baselines from prior auth-copy sessions, or renderer drift), and baselines were deliberately NOT updated — per repo rules an unexpected diff must not be silenced. Recommend: investigate the renderer/baseline mismatch separately; re-baseline only after confirming the intended current rendering.

- Pre-commit hooks must not block: never bypass.
