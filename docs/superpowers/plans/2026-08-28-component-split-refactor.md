# Component-Split Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split all 17 client components over 8 KB into focused directories/shells with zero behavior, style, routing, or import-path change.

**Architecture:** Two patterns — (A) feature components become directories (`X/` with `index.tsx` re-exporting the same names, so `@/components/.../X` still resolves), (B) route pages become thin shells with client logic in sibling/feature files. Purely mechanical code moves; tests + browser verification after every file; one commit per file.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind + locked design tokens (`#000000`/`#111318`/`#18191F`/`#FF6A00`/white inks/Geist-first font stack), Vitest (149 tests), Playwright MCP for browser checks.

**Spec:** `docs/superpowers/specs/2026-08-28-component-split-refactor-design.md`

## Global Constraints

- Windows PowerShell: use `npm.cmd run typecheck` / `npm.cmd run test` (never `npm.ps1`). Never use `Set-Content`/`Get-Content` for source edits (OneDrive sync race corrupted files on 2026-08-28) — use the native edit/write tools or .NET `[System.IO.File]` API only.
- Zero behavior change: no logic rewrites, no prop signature changes, no new dependencies, no reordering of effects/handlers.
- Zero style change: token values, class names, inline styles stay byte-identical. Computed-style checks must match exactly.
- Zero consumer import churn: external imports resolve to the same names. Delete the old single file after creating the directory (Node prefers an explicit `X.tsx` over `X/index.tsx`, so leaving both would silently keep the old code).
- Existing tests must pass untouched — do NOT edit test files unless a test imports a file path that must change; if a path change is unavoidable, only the import line may change.
- Every task ends: `npm.cmd run typecheck` clean → `npm.cmd run test` 149/149 → browser-verify route(s) → single commit.
- Browser verification uses Playwright MCP `navigate` + `evaluate` with `getComputedStyle` on key elements; expected token values are `#000000` bg, `#111318` surface, `#FF6A00` accent, `rgb(255, 255, 255)` ink, font-family starting `Geist`. Pre-split baseline = current dev-server rendering (the app is already canonical as of 2026-08-28).
- Known dev-server console noise to ignore: Vercel Speed Insights CSP block (1 error per page load in dev).
- Auth-gated routes (`/profile`, `/upload`, `/profile/edit`, `/settings/notifications`) redirect to `/login` when logged out — a 200 on `/login` after navigating there IS the pass condition for those routes (verify the redirect happens, not the gated content).
- Stop rule: if verification fails and the cause isn't immediately obvious, stop and report.

## Standard Refactor Procedure (every task)

1. **Read** the target file fully with the read tool. List its exports and identify seams: each visually-distinct section, isolated state hook block, local types, pure helpers.
2. **Grep consumers:** `grep -rn "<ExportName"` and `from ".*<file>"` to confirm the public surface before moving anything.
3. **Baseline:** with the dev server running, navigate to the task's route(s) and capture: page renders, key element computed styles (bg/accent/ink/font).
4. **Split** per the task's map using native write/edit tools: move code verbatim (copy, don't rewrite), fix only import statements inside moved files.
5. **Delete** the original oversized file (`git rm`).
6. **Verify:** typecheck → test → browser re-check same route(s), same computed styles.
7. **Commit** the single file's refactor.

---

### Task 1: Split `Skeleton.tsx` (pattern prover)

**Files:**
- Create: `src/components/ui/Skeleton/index.tsx`, `src/components/ui/Skeleton/parts/Skeleton.tsx`, `src/components/ui/Skeleton/parts/VideoGridSkeleton.tsx`, `src/components/ui/Skeleton/parts/DiscoverSkeleton.tsx`, `src/components/ui/Skeleton/parts/DiscoverGridSkeleton.tsx`, `src/components/ui/Skeleton/parts/FeedSkeleton.tsx`, `src/components/ui/Skeleton/parts/ListRowSkeleton.tsx`, `src/components/ui/Skeleton/parts/SavedGridSkeleton.tsx`, `src/components/ui/Skeleton/parts/SearchRowsSkeleton.tsx`, `src/components/ui/Skeleton/parts/ActivityRowsSkeleton.tsx`, `src/components/ui/Skeleton/parts/ProfileSkeleton.tsx`, `src/components/ui/Skeleton/parts/SettingsListSkeleton.tsx`
- Delete: `src/components/ui/Skeleton.tsx`
- Untouched: `src/components/ui/Skeleton.test.tsx` (imports `./Skeleton` → resolves to `./Skeleton/index.tsx`)

**Split map (verified against source, 2026-08-28):**

| Export | Lines in old file | New part file |
|---|---|---|
| `Skeleton` (base) | 4–14 | `parts/Skeleton.tsx` |
| `VideoGridSkeleton` | 16–24 | `parts/VideoGridSkeleton.tsx` |
| `DiscoverSkeleton` | 26–112 | `parts/DiscoverSkeleton.tsx` |
| `DiscoverGridSkeleton` | 114–122 | `parts/DiscoverGridSkeleton.tsx` |
| `FeedSkeleton` | 124–151 | `parts/FeedSkeleton.tsx` |
| `ListRowSkeleton` | 153–168 | `parts/ListRowSkeleton.tsx` |
| `SavedGridSkeleton` | 170–184 | `parts/SavedGridSkeleton.tsx` |
| `SearchRowsSkeleton` | 186–201 | `parts/SearchRowsSkeleton.tsx` |
| `ActivityRowsSkeleton` | 203–218 | `parts/ActivityRowsSkeleton.tsx` |
| `ProfileSkeleton` | 220–248 | `parts/ProfileSkeleton.tsx` |
| `SettingsListSkeleton` | 250–266 | `parts/SettingsListSkeleton.tsx` |

**Interfaces:**
- Consumes: `cn` from `@/utils/cn`; `@/features/ui/ui.css` (global side-effect import).
- Produces: all 11 exports above, unchanged signatures, via `@/components/ui/Skeleton` (directory).

- [ ] **Step 1: Baseline** — dev server on; navigate to `http://localhost:3000/discover`; evaluate `getComputedStyle(document.querySelector('.ui-skeleton')).backgroundColor` (expect the shimmer color from ui.css) and confirm the grid renders. Also note `DiscoverSkeleton` is used by `src/app/(main)/discover/loading.tsx`.

- [ ] **Step 2: Create parts.** Every part file is the moved code verbatim with these imports at top (only imports change, no code edits):

```tsx
import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
```

Part files that use the base `Skeleton` additionally add:

```tsx
import { Skeleton } from "./Skeleton";
```

(`parts/Skeleton.tsx` carries the `SkeletonProps` type verbatim; no `types.ts` needed — the family is small.)

- [ ] **Step 3: Create the index re-exporting every name:**

```tsx
export { Skeleton } from "./parts/Skeleton";
export { VideoGridSkeleton } from "./parts/VideoGridSkeleton";
export { DiscoverSkeleton } from "./parts/DiscoverSkeleton";
export { DiscoverGridSkeleton } from "./parts/DiscoverGridSkeleton";
export { FeedSkeleton } from "./parts/FeedSkeleton";
export { ListRowSkeleton } from "./parts/ListRowSkeleton";
export { SavedGridSkeleton } from "./parts/SavedGridSkeleton";
export { SearchRowsSkeleton } from "./parts/SearchRowsSkeleton";
export { ActivityRowsSkeleton } from "./parts/ActivityRowsSkeleton";
export { ProfileSkeleton } from "./parts/ProfileSkeleton";
export { SettingsListSkeleton } from "./parts/SettingsListSkeleton";
```

- [ ] **Step 4: Delete old file:** `git rm src/components/ui/Skeleton.tsx`

- [ ] **Step 5: Verify** — Run: `npm.cmd run typecheck` (expect clean) → `npm.cmd run test` (expect 27 files / 149 tests passed; `Skeleton.test.tsx` 6/6 untouched) → browser: navigate `http://localhost:3000/discover`, confirm renders same as Step 1 baseline; navigate `http://localhost:3000/login` (uses skeletons in loading states) — renders clean.

- [ ] **Step 6: Commit**

```bash
git add -A src/components/ui/Skeleton src/components/ui/Skeleton.tsx
git commit -m "refactor: split Skeleton family into parts directory"
```

---

### Task 2: Split `CompareClient.tsx` (8.2 KB, Pattern B)

**Files:**
- Create: `src/app/(main)/compare/CompareClient/` — `index.tsx`, `parts/CompareCard.tsx`, `parts/CompareDiffTable.tsx`, `lib/parseValue.ts`
- Modify: `src/app/(main)/compare/page.tsx` (import path only, if it imports `./CompareClient` → `./CompareClient` still resolves via directory index)
- Delete: `src/app/(main)/compare/CompareClient.tsx`

**Interfaces:**
- Consumes: `OptimizedImage`, `formatPrice` (from existing utils — check actual imports when reading), `DiscoveryPath`.
- Produces: `CompareClient` default export, same props `{ ids: string[]; products: ... }` (read exact type from source and copy verbatim).

- [ ] **Step 1: Read + grep consumers + baseline** — `grep -rn "CompareClient"` to find the importing page. Navigate `http://localhost:3000/compare` (empty state renders with `DiscoveryPath variant="compare"`); capture computed styles of the `.op-root` background (expect `rgb(0, 0, 0)`).
- [ ] **Step 2: Split** — `index.tsx` keeps the component shell (header, clear button, grid orchestration) and re-exports default. Move verbatim: the `parseValue` helper → `lib/parseValue.ts` (export it; index imports it); the per-product card JSX → `parts/CompareCard.tsx`; the diff-row table JSX → `parts/CompareDiffTable.tsx`. Props passed to parts are formed from exactly the variables already in scope — pass them as a single `product` + index props matching the source data flow. No logic rewrites.
- [ ] **Step 3: Delete old** — `git rm "src/app/(main)/compare/CompareClient.tsx"`
- [ ] **Step 4: Verify** — typecheck → test 149/149 → browser `http://localhost:3000/compare`: empty state renders, `--op-bg` resolves `#000000` on `.op-root`, accent `#FF6A00`.
- [ ] **Step 5: Commit** — `refactor: split CompareClient into parts`

---

### Task 3: Split `NotificationsSettingsClient.tsx` (8.4 KB, Pattern B)

**Files:**
- Create: `src/app/(main)/settings/notifications/NotificationsSettingsClient/` — `index.tsx`, `parts/ToggleGroup.tsx`
- Delete: `src/app/(main)/settings/notifications/NotificationsSettingsClient.tsx`

**Interfaces:**
- Produces: `NotificationsSettingsClient` default export, same props (read from source; likely none or initial settings).

- [ ] **Step 1: Read + baseline** — route `/settings/notifications` is auth-gated; navigate it, confirm redirect to `/login` (that's the pass condition logged-out).
- [ ] **Step 2: Split** — the repeated toggle-group JSX (push/push-buy/update etc., whatever groups the source contains) moves verbatim to `parts/ToggleGroup.tsx` with props for the group's state + change handler taken from the exact variables in scope. Index keeps state + layout.
- [ ] **Step 3: Delete old; verify** (typecheck, test, browser: `/settings/notifications` → redirect to `/login` as baseline).
- [ ] **Step 4: Commit** — `refactor: split NotificationsSettingsClient into parts`

---

### Task 4: Split `ShareSheet.tsx` (9.5 KB, Pattern A)

**Files:**
- Create: `src/components/ShareSheet/` — `index.tsx`, `parts/ShareTargets.tsx`, `parts/ShareActions.tsx`, `lib/shareTargets.ts`
- Delete: `src/components/ShareSheet.tsx`

**Interfaces:**
- Consumes: `Sheet`, `X/Download/Bookmark/EyeOff` lucide icons, `useShare` hook (check actual imports when reading).
- Produces: `ShareSheet` named export, same props (copy prop type verbatim from source).

- [ ] **Step 1: Read + grep consumers** (`ShareSheet` used by feed/video pages) + baseline: navigate a video page `http://localhost:3000/video/dece3860-894a-4211-bc15-f775c6a41b25`, confirm renders; the sheet itself only mounts on share-tap — baseline = page renders without errors.
- [ ] **Step 2: Split** — the `shareTargets` array definition → `lib/shareTargets.ts` verbatim; the targets grid → `parts/ShareTargets.tsx`; the bottom action buttons block (watermark download / save / not-interested / cancel) → `parts/ShareActions.tsx`; index keeps `Sheet` wrapper + header. Handlers pass down as-is.
- [ ] **Step 3: Delete old; verify** — typecheck, test, browser re-render video page clean.
- [ ] **Step 4: Commit** — `refactor: split ShareSheet into parts`

---

### Task 5: Split `login/page.tsx` (9.7 KB, Pattern B)

**Files:**
- Create: `src/app/(auth)/login/LoginClient.tsx`, `src/app/(auth)/login/parts/LoginForm.tsx`, `src/app/(auth)/login/parts/AuthFooter.tsx`
- Modify: `src/app/(auth)/login/page.tsx` (becomes thin shell)
- Untouched: `src/components/auth/AuthShell.tsx` + its tests.

**Interfaces:**
- Produces: default `page` (server, metadata only) rendering `<LoginClient />`; `LoginClient` named export encapsulating all client state.

- [ ] **Step 1: Read + baseline** — navigate `http://localhost:3000/login`; capture: `--au-bg` = `#000000`, `--au-accent` = `#FF6A00`, body font-family starts `Geist` (verified canonical 2026-08-28).
- [ ] **Step 2: Split** — `"use client"` moves to `LoginClient.tsx`; `page.tsx` keeps only metadata export + rendering `LoginClient` (verify whether page.tsx currently does data fetching — copy any server logic verbatim into the shell). The form fields + submit handler → `parts/LoginForm.tsx`; the links block (signup/forgot/etc. — read source) → `parts/AuthFooter.tsx`.
- [ ] **Step 3: Verify** — typecheck, test, browser `/login`: same computed tokens as baseline, form renders.
- [ ] **Step 4: Commit** — `refactor: split login page into client + parts`

---

### Task 6: Split `profile/edit/page.tsx` (9.2 KB, Pattern B)

**Files:**
- Create: `src/app/(main)/profile/edit/EditProfileClient.tsx`, `src/app/(main)/profile/edit/parts/` (form sections per source seams — typically avatar picker, fields form, save bar)
- Modify: `src/app/(main)/profile/edit/page.tsx` (thin shell: server data fetch if any + render client)

- [ ] **Step 1: Read + baseline** — `/profile/edit` auth-gated; navigate → expect redirect to `/login`.
- [ ] **Step 2: Split** per seams found in source (the edit form's distinct sections). Keep `pf-edit-root` class usage exactly.
- [ ] **Step 3: Verify + Commit** — `refactor: split profile edit page into client + parts`

---

### Task 7: Split `FeedUI.tsx` (10.3 KB, Pattern A — check usage first)

**Files:**
- Create: `src/features/feed/FeedUI/` — `index.tsx`, parts per source
- Delete: `src/features/feed/FeedUI.tsx`

- [ ] **Step 1: Grep consumers** — `grep -rn "FeedUI"` across `src/`. If zero imports (possible legacy from the feednext migration), do NOT split — delete the dead file instead IF nothing references it (verify with both `FeedUI` and `from "@/features/feed/FeedUI"`), run full verify, commit `chore: remove unused FeedUI`. If referenced, apply Pattern A standard procedure with parts per seams.
- [ ] **Step 2: Verify + Commit.**

---

### Task 8: Split `video/[id]/comments/page.tsx` (10.7 KB, Pattern B)

**Files:**
- Create: `src/app/(main)/video/[id]/comments/CommentsClient.tsx` (+ `parts/` per seams)
- Modify: `src/app/(main)/video/[id]/comments/page.tsx` (thin shell: metadata + render client)

- [ ] **Step 1: Read + baseline** — navigate `http://localhost:3000/video/dece3860-894a-4211-bc15-f775c6a41b25/comments`; capture `.vc-*` (or actual root class) bg `#000000` + comment input accent.
- [ ] **Step 2: Split** — server page keeps metadata + any data fetch; client gets list + input; parts for the comment row.
- [ ] **Step 3: Verify + Commit** — `refactor: split video comments page into client + parts`

---

### Task 9: Split `FeedNextClient.tsx` (10.8 KB, Pattern A)

**Files:**
- Create: `src/features/feednext/FeedNextClient/` — `index.tsx`, `parts/` (per source seams — likely feed rail + snap container + chrome overlays)
- Delete: `src/features/feednext/FeedNextClient.tsx`
- Untouched: `feednext.css`, `interactions.ts`, `/feed` route import.

**Interfaces:**
- Produces: `FeedNextClient` default export, same props — the `/feed` page import must keep resolving (check its exact import statement first and keep the export kind matching: default vs named).

- [ ] **Step 1: Read + grep consumers + baseline** — navigate `http://localhost:3000/feed`; capture `--fn-bg` `#000000`, `--fn-accent` `#FF6A00`, feed renders video cards.
- [ ] **Step 2: Split** — orchestrator keeps snap-scroll state + data flow; visual chrome (topbar/rail/overlays — whatever source contains) moves verbatim to parts.
- [ ] **Step 3: Verify + Commit** — `refactor: split FeedNextClient into parts`

---

### Task 10: Split `ProductDetailClient.tsx` (11.2 KB, Pattern B)

**Files:**
- Create: `src/app/(main)/product/[id]/ProductDetailClient/` — `index.tsx`, `parts/` (per seams: image/media block, verdict block, price/CTA, alerts)
- Delete: `src/app/(main)/product/[id]/ProductDetailClient.tsx`
- Modify: `src/app/(main)/product/[id]/page.tsx` (import path — directory resolution keeps `./ProductDetailClient` working if it imports without extension)

- [ ] **Step 1: Read + baseline** — navigate a product URL (find one via `/discover` or the test API); if no public product renders, baseline = route 404s/loads exactly as today and record that.
- [ ] **Step 2: Split per seams + Delete old.**
- [ ] **Step 3: Verify + Commit** — `refactor: split ProductDetailClient into parts`

---

### Task 11: Split `VideoPlayerClient.tsx` (11.3 KB, Pattern B)

**Files:**
- Create: `src/app/(main)/video/[id]/VideoPlayerClient/` — `index.tsx`, `parts/` (per seams: player surface, controls, error/loading states)
- Delete: `src/app/(main)/video/[id]/VideoPlayerClient.tsx`
- Modify: `src/app/(main)/video/[id]/page.tsx` import if needed.

- [ ] **Step 1: Read + baseline** — navigate `http://localhost:3000/video/dece3860-894a-4211-bc15-f775c6a41b25`; capture `.vp-page` bg `#000000`.
- [ ] **Step 2: Split per seams + Delete old.**
- [ ] **Step 3: Verify + Commit** — `refactor: split VideoPlayerClient into parts`

---

### Task 12: Split `ProfileNext.tsx` (11.6 KB, Pattern A)

**Files:**
- Create: `src/features/profile/ProfileNext/` — `index.tsx`, `parts/` (per seams: header/stats, tabs, grid)
- Delete: `src/features/profile/ProfileNext.tsx`

- [ ] **Step 1: Read + grep consumers + baseline** — `/profile` auth-gated → redirect to `/login`.
- [ ] **Step 2: Split per seams + Delete old.** Keep `pf-*` class usage verbatim.
- [ ] **Step 3: Verify + Commit** — `refactor: split ProfileNext into parts`

---

### Task 13: Split `CommentsSheet.tsx` (12.8 KB, Pattern A)

**Files:**
- Create: `src/features/feed/components/CommentsSheet/` — `index.tsx`, `parts/` (comment row, input bar)
- Delete: `src/features/feed/components/CommentsSheet.tsx`

- [ ] **Step 1: Read + grep consumers** (used by `VideoCard`/feed) **+ baseline** on `/feed`.
- [ ] **Step 2: Split per seams + Delete old.**
- [ ] **Step 3: Verify + Commit** — `refactor: split CommentsSheet into parts`

---

### Task 14: Split `VideoCard.tsx` (14.4 KB, Pattern A)

**Files:**
- Create: `src/features/feed/components/VideoCard/` — `index.tsx`, `parts/` (video surface, action rail, meta block — per actual seams)
- Delete: `src/features/feed/components/VideoCard.tsx`

- [ ] **Step 1: Read + grep consumers + baseline** — `/feed`; capture card computed styles (bg `#000000`, frosted overlay tokens).
- [ ] **Step 2: Split per seams + Delete old.** The pause/like/save interactions must keep handler wiring identical — pass handlers down unchanged.
- [ ] **Step 3: Verify + Commit** — `refactor: split VideoCard into parts`

---

### Task 15: Split `ProfileClient.tsx` (15.7 KB, Pattern B)

**Files:**
- Create: `src/app/(main)/profile/ProfileClient/` — `index.tsx`, `parts/` (per seams: profile header, tab lists, grids)
- Delete: `src/app/(main)/profile/ProfileClient.tsx`
- Modify: `src/app/(main)/profile/page.tsx` import if needed.

- [ ] **Step 1: Read + grep consumers + baseline** — check whether `page.tsx` imports `ProfileClient` or `ProfileNext` (both exist — the unused one is Task 12's concern; this task only splits the one actually imported). Baseline: `/profile` → redirect `/login`.
- [ ] **Step 2: Split per seams + Delete old.**
- [ ] **Step 3: Verify + Commit** — `refactor: split ProfileClient into parts`

---

### Task 16: Split `signup/page.tsx` (16.0 KB, Pattern B)

**Files:**
- Create: `src/app/(auth)/signup/SignupClient.tsx`, `src/app/(auth)/signup/parts/` (per seams: form steps, password rules, footer)
- Modify: `src/app/(auth)/signup/page.tsx` (thin shell: metadata + render client)

- [ ] **Step 1: Read + baseline** — navigate `http://localhost:3000/signup`; capture `--au-*` tokens (same as login: bg `#000000`, accent `#FF6A00`).
- [ ] **Step 2: Split** — all client state → `SignupClient.tsx`; distinct form sections → parts.
- [ ] **Step 3: Verify + Commit** — `refactor: split signup page into client + parts`

---

### Task 17: Split `UploadNext.tsx` (41.4 KB, Pattern A — the big one)

**Files:**
- Create: `src/features/upload/UploadNext/` — `index.tsx` (orchestrator: stage state machine + layout), `parts/` (per seams — expect: video picker, details form, product attach, review/submit, progress bar, done state — actual names from source), `hooks/` (state logic worth isolating), `types.ts` (local types moved verbatim)
- Delete: `src/features/upload/UploadNext.tsx`
- Untouched: `upload.css` class names — every `up-*` class stays on the exact same nodes.

**Interfaces:**
- Produces: `UploadNext` export (default or named — match the `/upload` page's import exactly).

- [ ] **Step 1: Read the file fully** (it's 41 KB — read in 3-4 chunks; list every distinct stage/section, every state variable cluster, every local type). Grep `UploadNext` consumers. Baseline: `/upload` auth-gated → redirect `/login`.
- [ ] **Step 2: Split incrementally** — one stage/section per part file, verbatim moves, running typecheck after every 2-3 part files (fast feedback on a file this size; not a commit, just a check).
- [ ] **Step 3: Delete old + full verify** — typecheck, test 149/149, browser `/upload` redirect behavior unchanged, and `/feed` still renders (upload flow touches feed mappers).
- [ ] **Step 4: Commit** — `refactor: split UploadNext into staged parts`

---

## Final Sweep (after Task 17)

- [ ] Run `npm.cmd run typecheck` + `npm.cmd run test` + `npm.cmd run lint` (full triple).
- [ ] Re-run the size report: `Get-ChildItem -Recurse -File -Include *.ts,*.tsx -Path src | Where-Object { $_.Length -gt 8KB }` — expected result: only the 6 deliberately excluded files (`best/[slug]/page.tsx`, `DiscoveryPath.tsx`, `api/videos/route.ts`, `api/markdown/route.ts`, `interactions.ts`, `bunny.ts`) remain, plus any part files that individually exceed 8KB (acceptable if cohesive, but note them).
- [ ] Browser spot-check the big five routes: `/feed`, `/discover`, `/login`, `/signup`, `/legal/terms`.
- [ ] Commit any final stragglers, then report the summary (17 files → N directories, tests green throughout).
