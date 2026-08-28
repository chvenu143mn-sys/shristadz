# Design: Break Up Oversized Client Components

**Date:** 2026-08-28
**Status:** Approved in brainstorming session
**Goal:** Split every client component over 8 KB into focused, testable units with zero behavior, style, or routing change. All 149 existing tests stay green. All external imports stay stable.

## Scope

17 client-component files (~250 KB total), everything above 8 KB in `src/`:

| # | File | Size |
|---|---|---|
| 1 | `src/components/ui/Skeleton.tsx` | 9.8 KB |
| 2 | `src/app/(main)/compare/CompareClient.tsx` | 8.2 KB |
| 3 | `src/app/(main)/settings/notifications/NotificationsSettingsClient.tsx` | 8.4 KB |
| 4 | `src/components/ShareSheet.tsx` | 9.5 KB |
| 5 | `src/app/(auth)/login/page.tsx` | 9.7 KB |
| 6 | `src/app/(main)/profile/edit/page.tsx` | 9.2 KB |
| 7 | `src/features/feed/FeedUI.tsx` | 10.3 KB |
| 8 | `src/app/(main)/video/[id]/comments/page.tsx` | 10.7 KB |
| 9 | `src/features/feednext/FeedNextClient.tsx` | 10.8 KB |
| 10 | `src/app/(main)/product/[id]/ProductDetailClient.tsx` | 11.2 KB |
| 11 | `src/app/(main)/video/[id]/VideoPlayerClient.tsx` | 11.3 KB |
| 12 | `src/features/profile/ProfileNext.tsx` | 11.6 KB |
| 13 | `src/features/feed/components/CommentsSheet.tsx` | 12.8 KB |
| 14 | `src/features/feed/components/VideoCard.tsx` | 14.4 KB |
| 15 | `src/app/(main)/profile/ProfileClient.tsx` | 15.7 KB |
| 16 | `src/app/(auth)/signup/page.tsx` | 16.0 KB |
| 17 | `src/features/upload/UploadNext.tsx` | 41.4 KB |

**Explicitly excluded** (decided in brainstorming): API routes (`api/videos/route.ts`, `api/markdown/route.ts`), server pages (`best/[slug]/page.tsx`), `DiscoveryPath.tsx`, `interactions.ts`, `bunny.ts`.

The order above is the execution order: prove the pattern on the smallest, test-covered file (Skeleton has 6 tests), then ascend by size/risk, ending with UploadNext (41 KB, multi-stage upload flow) once the pattern is fully proven.

## Two Split Patterns

### Pattern A — Feature components → directory per component

Applies to: `Skeleton`, `ShareSheet`, `VideoCard`, `CommentsSheet`, `FeedNextClient`, `FeedUI`, `ProfileNext`, `UploadNext`.

A component `X` becomes a directory:

```
X/
  index.tsx    # orchestrator; re-exports the same component name + exact same props
  parts/       # subcomponents (visual sections, each one clear purpose)
  hooks.ts     # state logic extracted from the component (optional, only if it exists)
  types.ts     # types moved verbatim (optional, only if non-trivial)
```

**Public API invariant:** external imports do not change. `@/components/ui/Skeleton` resolves to `Skeleton/index.tsx` automatically via Node directory resolution. Existing test files (e.g. `Skeleton.test.tsx`) keep importing the same path and keep passing untouched.

### Pattern B — Route pages → thin shell + feature directory

Applies to: `login`, `signup`, `profile/edit`, `video/[id]/comments`, `NotificationsSettingsClient`, `CompareClient`, `ProfileClient`, `ProductDetailClient`, `VideoPlayerClient`.

The Next.js route file stays at its path as a thin shell (metadata, layout, server-side data fetch if any). Heavy client logic moves to a co-located feature directory:

- `src/app/(auth)/login/page.tsx` → thin shell; logic → `src/app/(auth)/login/LoginClient.tsx` + `parts/` (sibling files inside the route folder — keeps route-specific code at the route)
- Where a feature directory already exists for the surface (`features/upload/`, `features/profile/`, `features/feed/`), new parts go there instead of creating new directories.

Next.js route constraints are respected: `page.tsx` keeps its default export, metadata stays on the server, no `"use client"` boundary moved past where data fetching requires.

## Per-File Protocol (repeat for all 17)

1. **Read** the file fully; identify natural seams: distinct visual sections, isolated state logic, local types, pure helper functions.
2. **Split** using the applicable pattern. Purely mechanical extraction — copy code, no rewrites. The orchestrator re-exports the same component name with the same props signature.
3. **Verify:** `npm run typecheck` and `npm run test` — all green, 149/149.
4. **Browser-verify** the affected route(s): the page renders, key elements exist, computed styles on those elements match the pre-split state (token values are freshly migrated; they must remain exactly `#000000` / `#111318` / `#FF6A00` / white inks / Geist-first stack).
5. **Commit** that single file's refactor (plus its new directory), then move to the next.

A pre-split baseline capture (rendered DOM snapshot + computed styles of key elements) is taken per route before step 2, so step 4 is a comparison, not a vibe check.

## Guardrails

- **Zero behavior change.** No logic rewrites, no prop signature changes, no new dependencies, no reordering of effects/handlers. If a seam would force a logic change, pick a different seam.
- **Zero style change.** No token values, class names, or inline styles touched (fresh off the 2026-08-28 palette migration). Computed-style checks must match exactly.
- **Zero import churn for consumers.** Pattern A relies on directory resolution; Pattern B keeps route files importing the same names.
- **Isolated commits.** Each file's refactor is one commit → instant single-file rollback (e.g. `git revert <sha>`) if anything regresses.
- **Tooling constraints.** All source edits use the native edit/write tools, never PowerShell `Set-Content` (OneDrive sync races corrupted files that way on 2026-08-28). Windows PowerShell quirks from AGENTS.md apply.
- **Stop rule.** If any verification step fails and the cause is not immediately obvious, stop and report rather than force a fix.

## Out of Scope

- No new tests beyond keeping existing ones green (existing tests are the regression net; adding coverage is a separate effort).
- No styling work, no dependency upgrades, no Prisma→Supabase migration, no dead-code pruning.
- The `apps/admin/` codebase is untouched.

## Success Criteria

1. All 17 files refactored into directories/shells; none of the original oversized single files remain.
2. `npm run typecheck` clean; `npm run test` 149/149 green.
3. Browser verification passes on every affected route: same rendering, same computed styles, same interactions.
4. Each refactor landed as its own commit.
5. No consumer import path changed anywhere in the repo.
