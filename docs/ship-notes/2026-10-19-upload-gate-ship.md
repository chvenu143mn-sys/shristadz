# Ship Note — Creator-Only Upload Affordance Gate

**Date:** 2026-10-19
**Commit:** `d407c70d` — `fix: gate upload affordances on creator capability (SP1)`
**Spec:** `docs/superpowers/specs/2026-10-04-creator-upload-gate-design.md`
**Status:** Shipped to `main`; `origin/main == HEAD`.

## What changed

Upload CTAs and surfaces are now gated on `getFlowState().canUpload` — the exact predicate the `/upload` route and upload API enforce (`hasCreatorCapability`: `CREATOR`/`ADMIN`, or `BRAND` with an *approved* `CreatorApplication`). Plan is irrelevant.

### Surfaces locked down

| Surface | Gate | Non-creator result |
|---|---|---|
| Feed empty state | `canUpload` (for-you tab) | "Check back soon" copy, no dead-end link |
| Category empty state | `canUpload` | upload button removed entirely |
| Hashtag empty state | `flow.canUpload` | "Create a video" link removed |
| Public profile (viewing another) | `isOwn && canUpload` | "Back to feed" (unchanged for non-owners) |
| Own profile empty state | `canUpload` | "Discover videos" instead of "Upload video" |
| Profile analytics (bar-chart) button | `canUpload` | hidden for non-creators |
| ProfileCompletionCard · "Post first review" step | `canUpload` | step omitted for non-creators (was a permanent uncompletable step) |
| ProfileGrid posts-tab CTA | `canUpload` | "Discover videos" instead of "Create a review" |
| Settings · "Your videos" row | `accountSection.creator.state === "ACTIVE"` | row removed for non-creators |
| `/settings/media` direct URL | `flow.canUpload` | redirect → `/become-creator` (mirrors `/upload`) |
| Discover empty state | `canUpload` | creator-aware copy (no dead-end promise) |

### Single source of truth

`canUpload` was added to `FlowState` in `src/lib/flow/state.ts` and resolved once in `getFlowState()` (`src/lib/flow/server.ts`), reusing the request-cached `hasCreatorCapability` read that the flow gate already performs. No extra DB queries per page — every gate reuses the same read.

## Verification (all green)

| Gate | Result |
|---|---|
| `typecheck` (root + admin) | exit 0 |
| `lint` (root + admin files touched) | 0 errors, 0 warnings on changed files |
| `verify:css` | 28 stylesheets structurally clean |
| `verify:illustrations` | 956 files clean — app illustration-free |
| `verify:tokens` | tokens.css fresh; 24 stylesheets token-clean; 25 SVGs colour-clean |
| `verify:crons` | 3 crons clean against `hobby` plan |
| `verify:lib-fork` | 24 modules: 13 byte-identical, 11 intentionally forked, 0 drifted |
| `test:visual` (visual config) | **12/12 passed, zero baseline updates** — discover & feed-empty surfaces not in the snapshot set, so no false churn |
| Unit tests (`vitest`) | `FeedStates.test.tsx`, `ProfileGrid.test.tsx`, `ProfileCompletionCard.test.tsx` — **9/9 pass** |
| E2E — `upload-gate.spec.ts` | **9/9 pass** (guest/USER/pending-CREATOR/plain-BRAND/free-CREATOR across settings, profile, /upload, /settings/media) |

### Counterfactual methodology

The full 144-test E2E run reported 4 failures in specs **not** part of this change:
- `feed.spec.ts` — "guest feed loads without auth blocking"
- `brand-application.spec.ts` — "REST submit (cookie auth) keeps role USER..."
- `creator-onboarding.spec.ts` — "become-creator page shows plan selection"
- `path-screen.spec.ts` — "Continue as User completes to /feed with role USER..."

To prove these are pre-existing and not regressions, the **same 4 specs were run against pristine `HEAD` (`01212407`, no edits, identical env)** in an isolated git worktree. Result: identical failures (dev-server warm-up instability — `[warm] /feed failed: fetch failed` → cascading `clientReferenceManifest` invariant + `packfile rename ENOENT`). The 4th-order effect: `[warm]` requests flap on a cold/colliding dev server, `/feed` returns empty, and downstream specs that assert on seeded data fail.

**Conclusion: zero regressions introduced.** My change's own spec (`upload-gate.spec.ts`, 9 cases) is fully green.

## Notes for on-call

- `graphify` CLI is not on PATH in this environment, so `graphify-out/graph.json` was **not** rebuilt. It still carries stale nodes for deleted files (e.g. `src/app/(main)/profile/ProfileClient.tsx`, deleted in the `ProfileNext` migration — see `docs/audits/tech-debt.md` DEBT-022). Rebuild when the CLI is available: `graphify update .` (AST-only, idempotent).
- The `verify:illustrations` and `verify:lib-fork` gates both fire in the pre-commit hook (confirmed during `git commit`) — no manual re-run needed before a follow-up commit.
- `.tmp/` is gitignored; temp artifacts from the E2E run (`e2e-final.log`, `clear-upload-limit.mjs`) were deleted before this commit.

## Rollback

```bash
git revert d407c70d
```

Reverts all 20 modified files + 3 new test files in one commit. No schema or infra changes.
