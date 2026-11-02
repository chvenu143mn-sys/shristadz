# SP2 — App Performance & Hygiene — Design Spec

**Date:** 2026-10-08
**Status:** Spec auto-approved (standing approval ⑩: full autonomy — spec → plan → execute → gates → single push).
**Program:** SP1 brand-intent (shipped `b12171f..d017957`) → **SP2 this spec** (app performance & hygiene campaign).
**Evidence ledger:** `.superpowers/sdd/2026-10-08-perf-hygiene/progress.md` — every finding ID, probe output, fix design. This spec is the architecture; the ledger is the ground truth. IDs below are ledger IDs.

---

## 0. Binding rules (verbatim, non-negotiable)

1. **User correction (verbatim):** *"please dont be over smart iam saying freeze about app not about videos of feed … bunny cdn is not cause of freeze or slow … dont blame bunny cdn"* — freeze is **app-level on non-feed pages**; the feed was never verified by the user (still audited, never excluded); **Bunny CDN is never cited as a performance cause** (its subscription has lapsed — upload fails fast with an honest error; that is a functional fact, not a perf claim).
2. **Conservative refactor:** only zero-referenced code is removed; verbose logic compressed only where the result is identical; readability over line count.
3. **No severity skipping:** every bug found gets fixed (or waived with a logged, user-visible reason).
4. **Evidence only:** every claim carries file:line, probe output, or SQL result. Uncertain findings are labelled UNCERTAIN and verified before fixing (e.g. B-BUG-008).
5. **Phase-1 rules hold:** no checkout/cart/payments; external links only; no custom illustrations; tokens only; server components by default.
6. **Prod DB additive-only** via the safe runner (SQL editor/MCP). ONE logged exception: the JWT-leak data scrub (§4H) — an UPDATE that touches only two columns of one table, deletes nothing, changes no schema.
7. **Commit each fix, push once at the end.** Visual baselines: untouched unless a change is an intentional redesign (it is not — see Non-goals).
8. **Dead controls** get a minimal API/flow to wire them unless Phase-1 forbids; each decision is ledgered case-by-case.
9. Parallel subagents: max 2–3 concurrent (RPM-aware), zero context loss (all findings merged into the master ledger by the controller), no hallucination.

## 1. Goals & success criteria (measurable)

| # | Goal | Measured how |
|---|------|--------------|
| G1 | **Local dev healthy + durable** — no HTTP 500, no dead `text/plain` chunks, no `InvariantError` on the user's OneDrive dev server, and the corruption cannot silently return | `localhost:3000` probe returns 200s (warm <2s); junction/sentinel script in `predev`; §4A |
| G2 | **Zero production console errors** on the 9-page logged-in probe: no React #418, no `/api/alerts` 500, no logged-out 401 noise | Re-run `liveprobe` post-fix, diff console |
| G3 | **Mount request-storm cut** — a cold page load pays ~20 request rounds (CTRL-PERF-006), split between the serial pre-byte chain (middleware → `enforceFlow` → double `requireAuth`) and the client burst (`/api/flow/state` re-run, `/api/legal/status` ×2, `/api/legal/consent`, `useUnreadCount` ×3, `/api/vitals` ×3–4, `/api/me`, nav prefetches); each duplicated/serial item in §4C/§4D is deduplicated or parallelized | Request-count diff per page (probe before/after) |
| G4 | **Budget-device cold load improved** — 14.2s wall / 719KB first view → fewer rounds + smaller transfer | Slow3G+6×CPU probe re-run |
| G5 | **Every ledger ID** ends `FIXED(evidence)` or `WAIVED(reason)` | Ledger status column |
| G6 | **All flows verified**: alerts CRUD, mark-all-read, followers/following, search deep-link, MFA, billing actions, push prompts, consent dialogs | Live probe interactions + e2e where exists |
| G7 | **Full gate green**: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual` (ZERO baseline updates) + `npm run build` in temp copy | CI-equivalent local run |

## 2. Non-goals

- **No visual redesign.** Any `test:visual` diff is a regression to fix, never a baseline to update.
- **No consent-gating semantics change** — the blocking PreferencesDialog is the user's own parallel workstream and is by design; the 121/124 pending population is correct behavior, not a defect (ledger Decision, CTRL-FLOW-001).
- **No Bunny renewal, no Bunny attribution.** No new video pipeline work.
- **No feature work** beyond minimal wiring of dead controls (§4F) and minimal missing flows.
- **No speculative micro-optimization** — every change maps to a ledger finding.
- **No admin UX redesign** — perf/bug fixes only.

## 3. Diagnosis summary (measured, not assumed)

**Three mechanisms explain the reported "15–30s + freezes"** (ledger CTRL-OBS-004):

1. **Local desktop:** corrupted OneDrive `.next` → 7–15s TTFB, HTTP 500s, JS chunks 404 as `text/plain` → buttons literally dead (CTRL-ENV-001/002). Root: build cache living inside OneDrive's sync tree (Next 15.5.26 resolves `distDir` via `path.join`, so an out-of-tree `distDir` config is not viable — verified in source + `path.join` probe).
2. **Live mobile:** the blocking consent dialog (`lg-consent`, 366×748 at z-30) intercepts every pointer event until "Accept all" (CTRL-BUG-008) — correct gating, but ~121/124 real users are pending acceptance (CTRL-FLOW-001), so it is what nearly every user sees first. Plus cold-load on a constrained device/network = 14.2s (CTRL-PERF-006).
3. **Architecture-level request storm:** every document load runs a serial chain of DB/GoTrue/Upstash rounds *before* first byte (middleware triple → `enforceFlow` 5–7 rounds → double `requireAuth`), then a client burst (`/api/flow/state` re-run, `/api/legal/status` ×2, `/api/legal/consent`, `useUnreadCount` ×3, `/api/vitals` ×3–4, `/api/me`) — full traces in ledger (Agent B mount-path section). Desktop on a fast connection survives it (0.4–2.4s, CTRL-OBS-001); everything slower does not.

Confirmed production bugs: `/api/alerts` stack 500s (all 3 endpoints wrong columns + missing FK, CTRL-BUG-001/PERF-019), React #418 hydration (BUG-001 `typeof window`/permission lazy init), JWT leak into `user_agreement_acceptances.ip_address` (CTRL-BUG-010), logged-out 401 noise (CTRL-BUG-004), mark-all-read silently reverts >50 (BUG-003 + DEAD-001), search drops `?q=` (BUG-005), plus the full A/B inventories.

## 4. Fix architecture (clusters A–H)

### A. Environment & fonts (local freeze + wasted bytes)

| Finding | Fix |
|---------|-----|
| CTRL-ENV-001/002/003 | `scripts/ensure-next-cache.mjs` (zero-dep) wired as `predev`+`prebuild` (root + `apps/admin`): on win32 inside OneDrive → move `.next` to `%LOCALAPPDATA%\getnayi\next-cache\{root|admin}` + junction `/J`; dangling junction → recreate; junction impossible/fails (EBUSY) → JSON-parse health check on `.next` manifests, wipe-if-corrupt with a loud warning. No-op elsewhere. Reversible (delete junction, move back). Also fixes repo-dir `npm run build` EINVAL ⇒ temp-copy build stays as the release gate, not a necessity. Rollout: stop dev (pid 39512) → run script → restart detached. |
| CTRL-BUG-003 | Remove `Geist_Mono` (import + const + `geistMono.variable`) from `src/app/layout.tsx` **and** `apps/admin/src/app/layout.tsx` — zero consumers of `--font-geist-mono` in either app (greps in ledger); FONT INVARIANT pins only `geistSans`; pixel-identical. |
| CTRL-BUG-007 | Local-only CSP/boot noise: `ws://localhost:4400/reticle` connect-src violation + `[boot] resolution failed` — investigate at execution; fix only if it affects prod or is a trivial dev-config guard (reticle-dev is a dev overlay). |

### B. Legal/consent UX (freeze #2) — decisions logged, minimal code

- **No gating change** (§2). Population stat logged for the user's product decision.
- **B-FLOW-001 fix:** `PolicyUpdateManager` failed/offline accept must never leave a dead click-eating overlay — add in-overlay error + Retry; explicit offline state (`navigator.onLine === false`); keep the overlay blocking; keep the escape link. Execution check: only one of the two dialogs mounts at a time (currently guaranteed — `legal_reacceptance_requirements` is empty ⇒ PolicyUpdateManager dormant; verify, do not assume).
- **PERF-UI-001/002:** single `/api/legal/status` fetch per document mount, published via `ConsentProvider` context to PreferencesDialog + PolicyUpdateManager; single consent fetch promise (module-level, per document).

### C. Server data-layer perf (serial → parallel, unbounded → limited, repeated → cached)

Straight-line application of Agent A's verified fixes — every one preserves semantics, only round-trip shape changes:

| Pattern | Findings | Approach |
|---------|----------|----------|
| Sequential chains → `Promise.all` | PERF-001 (flow 5→3 rounds: start MFA+entitlements in same tick as flow RPC), PERF-002 (events/batch 6 rate-limit stages → pipeline/`Promise.all`), PERF-006 (legal/status 2 rounds), PERF-007 (/api/me 5→3 with concurrent Redis GET), PERF-008 (legal/consent GET 3 rounds + batch both purposes into one POST), PERF-010 (admin session — mirror main app's parallelism), PERF-015 (login 3 independent calls; device record fire-and-forget), PERF-017 (billing rate limits parallel), PERF-004 (83 rateLimit sites: parallelize with client creation where key is IP-based) | Overlap independent calls only; every await that guards security stays awaited before response |
| Duplicate resolution → resolve once | PERF-005 (feed viewer twice), PERF-009 (`getRemainingVideoQuota` re-calls `getSubscription`), PERF-UI-006 (settings double subscription + dead props), PERF-UI-011 (security page 2nd `getUser`), REFACTOR-002 (settings double `requireAuth`) | Pass resolved values; `getRemainingVideoQuota(subscription)` accepts a pre-fetched row |
| Unbounded/missing index → limit + index (additive) | PERF-013 (Following feed: use existing RPC `get_my_following_ids()` / `.limit` + composite `"Follow"("followerId","followingId")`), PERF-011 (admin counts: SQL aggregate + `Video(status,createdAt)` index + Promise.all batches), PERF-018 (purge: batch `.in()` updates) | Indexes only after live `EXPLAIN`/row-count verify |
| Hot-path caching | PERF-014 (suggestions logged-in path: 30–60s per-user cache), PERF-006 (`.limit(100)` + short server cache), PERF-012 (push-health: Promise.all + count instead of 5000-row sample) | Short TTLs; never cache across users |

### D. Client mount perf (kill the duplicated/serial chrome)

| Finding | Fix |
|---------|-----|
| PERF-UI-003 (slowest chrome call) | Pass the server-resolved `FlowState` from `(main)/layout` → `AppBoot` as prop; `AppBoot` fetches only as failure fallback (must still work on client-side navigations — verify layout re-render semantics before landing; M-risk, wave-gated) |
| PERF-UI-004 (middleware 3 serial rounds per request) | `Promise.all` maintenance + rate-limit with the session refresh; single maintenance read per request (currently checked twice). All three still fully awaited before the response — no security posture change |
| PERF-UI-005 (`useUnreadCount` ×3) | One provider in `(main)/layout`; SideNav/BottomNav/AppBadge consume shared state → 3× getUser+RPC+interval+channel → 1× |
| PERF-003 / CTRL-PERF-001 (vitals 3–5 POSTs) | Collect client-side, one `sendBeacon` on `pagehide`; drop per-vital rate-limit round (route only logs today — nothing persisted) |
| PERF-UI-007/008 (search burst, profile refetch chain) | `inFlightRef` gate; skip profile fetch when `initialUser` present; parallelize the feed chain |
| PERF-UI-009/010 (splash 1400ms floor, deals 30s re-render) | Dismiss on load-or-first-paint (~400ms floor); visibilitychange-driven ticker |
| CTRL-PERF-004 (prefetch aborts) | Investigate: Next Link prefetch on `force-dynamic` — verify aborts are benign cancellation vs waste; act only with evidence |

### E. Bug fixes (all severities, no skipping)

- **Production-visible:** CTRL-BUG-001/PERF-019 alerts stack (§4H), CTRL-BUG-002 = BUG-001 hydration (init `false`/`"unsupported"`, resolve in mount effect), CTRL-BUG-004 logged-out 401 noise (probe `/api/me` behavior logged-out — return 204/`{}` without console-visible 401 or make the client silent), CTRL-BUG-006 (same root as BUG-001), CTRL-BUG-010 JWT leak (§4H).
- **Agent B BUG-001…009:** hydration init, billing refetch loop (useCallback + deep-equal bail), mark-all-read → wire `markAllRead:true` branch (DEAD-001), followers/following error states (reuse saved-page retry pattern), search `?q=` (read `searchParams` from Next 15 Promise props), PullToRefresh timeout clear, MfaClient cancellation guard, ActivityClient inFlight (verify first — UNCERTAIN), context `useMemo`/`useCallback`.
- **Agent C bug list:** pending merge (F-BUG-*).
- **Verification:** every fix re-probed live or via the flow it belongs to before its status flips to FIXED.

### F. Dead controls & missing flows (minimal wiring, per-case ledgered)

| Item | Decision |
|------|----------|
| DEAD-001 `markAllRead:true` branch | **Wire** (pairs with BUG-003 — client sends `{markAllRead:true}`); do not delete |
| DEAD-002 settings rows with `href: undefined` (Personal row, ACTIVE BRAND, SUSPENDED) | Render non-interactive row (no chevron, no button affordance) when no target — **unless** a Phase-1-appropriate target exists (evaluate `getAccountPaths` states individually; ACTIVE BRAND → brand settings? SUSPENDED → none ⇒ static row) |
| CTRL-BUG-001 alerts stack | The dead "price alert" CTA on product pages gets its full API back (§4H) — POST/GET/DELETE all live |
| FLOW-002 saved empty state CTA, FLOW-003 search Suspense skeleton | Build minimal (existing patterns: link + existing skeleton component) |
| Agent C dead/flow list | Pending merge (F-DEAD-*, F-FLOW-*) |

### G. Conservative refactors (result-identical)

- REFACTOR-001: rename the divergent `requireAuth` pair (`src/lib/routes.ts:13` redirecting version → `requireAuthOrRedirect`), collapse overlap where trivially safe; REFACTOR-002: drop the settings page-level duplicate.
- Zero-reference removals: `Geist_Mono` (§4A), `useFlowRole` dormant path only if still zero-consumer at execution (verify — BottomNav.test mocks it).
- Compression allowed only where behavior is provably identical; no rewrites of working logic "for readability" beyond these.

### H. DB changes (additive-only; hand-authored migration, safe runner)

New file `supabase/migrations/20261008…_sp2_perf_hygiene.sql` (single file, or two — perf vs legal — at execution):

1. **Alerts stack** (CTRL-BUG-001/PERF-019): `ADD COLUMN IF NOT EXISTS target_price text`; `FK (product_link_id) REFERENCES "ProductLink"(id)` (type-check both sides first); `idx_saved_alerts_user_created (user_id, created_at DESC)`; route fixes: GET maps snake_case→client shape, POST inserts `{user_id, product_link_id, alert_type:'price_drop', target_price}` with 23505→return existing, DELETE `.eq("user_id")`, error guard widened to PGRST204/42703/"Could not find the".
2. **Legal JWT leak** (CTRL-BUG-010): `CREATE OR REPLACE accept_legal_version` copying `202608150008` body with extracted `v_ip`/`v_ua` (nested exception guard), REVOKE/GRANT re-applied; **plus the logged one-time scrub UPDATE** (only `ip_address`/`user_agent`, `LIKE '{%'` rows, NULL rather than any leftover blob; pre-validated: all rows parse as JSON, key names confirmed from a sample).
3. **Indexes** (after live row-count/EXPLAIN verify): `"Follow"("followerId","followingId")`, `Video(status, createdAt)` for admin counts.
4. RLS untouched; no table/drop/rename anywhere.

## 5. Execution strategy (waves, RPM-aware)

- **Wave 0 (controller):** ledger complete (done), spec (this), then `writing-plans` skill → plan file committed.
- **Wave 1 (2 agents):** (a) C-server: §4C API fixes + §4H routes, (b) C-client: §4D client mount fixes. File ownership disjoint by construction; controller assigns exact files in the plan.
- **Wave 2 (2 agents):** (a) bugs §4E, (b) dead controls/flows §4F + refactors §4G.
- **Wave 3 (controller):** ENV junction script + migrations applied + probes re-run.
- Every agent: reads the ledger first, edits only its assigned files, reports results with evidence; controller merges statuses (single writer), re-verifies each closure (`typecheck`+`lint` per wave, targeted probe for runtime fixes).
- **Commit per green wave** (explicit paths only; probe `*.tmp.mjs` never staged). One `git push` at the very end after the full gate.

## 6. Verification plan

1. Per-fix: `npx tsc --noEmit` + lint scoped; runtime fixes re-probed (live disposable-account pattern: create → measure → purge).
2. Probe suite re-run post-fix: `liveprobe` (9 pages: console errors, request counts, TTFB), `interact` (toggles/nav at both viewports — retests CTRL-BUG-009), `consentprobe` (dialog behavior unchanged), budget-device cold load.
3. Full completion gate: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test:visual` (**zero** baseline updates expected) + `npm run build` in the temp copy.
4. e2e where specs exist (`tests/e2e/`) — especially consent + settings.
5. Cleanup: delete `liveprobe.tmp.mjs`, `interact.tmp.mjs`, `consentprobe.tmp.mjs`, `swprobe.tmp.mjs`, `perfprobe.tmp.mjs`.
6. Pre-push: read `docs/security/GITHUB-PUSH-GUIDELINES.md`; secret-scan hook must pass.

## 7. Risks & rollback

| Risk | Mitigation |
|------|------------|
| Junction confuses OneDrive/dev tooling | Reversible (delete junction + move back); no-op outside OneDrive/Windows; EBUSY → health-check fallback; documented in AGENTS deploy notes |
| PERF-UI-003 (AppBoot prop) changes client-nav behavior | Wave-gated; fallback fetch retained; probe before/after on both document load and client navigation |
| Middleware parallelization weakens a gate | Only overlaps independent calls; every check still awaited before response; rate-limit ordering preserved |
| Migration affects live DB | Additive-only + pre-validated scrub + safe runner; single new migration file; no RLS change |
| Visual drift from font/layout edits | Gate with `test:visual` zero-diff; font removal is byte-level (preload only) |
| Subagent context loss | Ledger is the single source; agents read it first; controller is the only ledger writer |
