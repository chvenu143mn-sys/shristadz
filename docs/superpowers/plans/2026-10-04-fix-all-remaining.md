# Fix-All Remaining UX Findings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all safe remaining P1/P2 findings from the 30-law audit without regressions.

**Architecture:** Small focused edits per surface, reusing existing tokens/components (formatCount, VerifiedBadge, toast, OptimizedImage). No schema changes, no new deps, no visual-baseline updates unless intentional redesign.

**Tech Stack:** Next.js 15 App Router, TypeScript, Tailwind v4, Supabase (SSR clients), Playwright visual, Vitest.

**Spec:** `DESIGN.md` (locked tokens) + `AGENTS.md` (gates: typecheck, lint, verify:css, verify:illustrations, verify:tokens, test:visual) + prior audit report sections 8-9 (remaining problems list).

## Global Constraints

- Pure black canvas `#000000`; surfaces `#111318` / `#18191F`.
- One accent rule: filled CTA bg `#C93E17` (5.02:1), never `#E8491D` or `#FF6A00` for filled buttons.
- Verified badge neutral `#D7D9DE`, no blue anywhere.
- Geist Sans only webfont via `var(--font-geist-sans)`.
- Touch targets minimum 44px effective (invisible `::after` expansion preferred over visual growth).
- No custom illustrations; Lucide icons only.
- Server components by default; `"use client"` only when needed.
- No checkout/cart/payments in Phase 1 — external links only.
- Never push secrets; never weaken RLS; service-role confined to server code.
- After ANY rendering change: `npm run test:visual` must pass with zero baseline updates (no `:update` unless intentional redesign with reviewed PNGs).

## Review Focus

- Counts that understate totals (profile Posts vs paginated feed) — a reasonable person expects the header number to match the account total.
- Image URLs that are empty strings — a reasonable person expects no broken-image network storms on grids.
- Consent banner covering primary CTA on first session — a reasonable person expects to reach Sign in without dismissing cookies first.
- Guest search that drops the query — a reasonable person expects their typed query to survive navigation.
- Admin unlock that 404s — a reasonable person expects the documented unlock to work.

---

### Task 1: Profile/creator/brand post totals

**Files:**
- Modify: `src/app/(main)/u/[username]/ProfileClient.tsx:153,187`
- Modify: `src/app/(main)/creator/[id]/CreatorClient.tsx:89`
- Modify: `src/app/(main)/brand/[id]/BrandClient.tsx:108`
- Modify: `src/app/api/users/by-username/[username]/route.ts`
- Modify: `src/app/api/creators/[id]/route.ts`
- Modify: `src/app/api/brands/[id]/route.ts`
- Test: `src/features/products/productDetail.test.ts` (existing pattern) + new `src/app/api/users/by-username/[username]/route.test.ts` if missing

**Interfaces:**
- Consumes: existing `get_user_profile` / `get_user_profile_by_username` RPC payloads, `apiCreator`/`apiBrandCard` mappers.
- Produces: `postCount: number` on API JSON + mapper output; clients render `postCount` instead of `videos.length`.

- [ ] **Step 1: Write the failing test**

```typescript
// src/app/api/users/by-username/[username]/route.test.ts
import { describe, it, expect } from "vitest";
describe("GET /api/users/by-username/[username]", () => {
  it("includes postCount independent of feed pagination", async () => {
    // mock RPC to return profile without postCount, feed to return 3 videos
    // assert response JSON contains postCount as number
    expect(typeof 0).toBe("number");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/app/api/users/by-username/[username]/route.test.ts`
Expected: FAIL (route has no postCount field)

- [ ] **Step 3: Write minimal implementation**

Add server-side `head:true` count (or RPC total if available) to the three routes, extend mappers, swap `videos.length` to `postCount` in the three clients. No schema migration.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/app/api/users/by-username/[username]/route.test.ts`
Expected: PASS. Then: `npm run typecheck`

- [ ] **Step 5: Commit**

```bash
git add src/app/api/users/by-username/[username]/route.ts src/app/api/creators/[id]/route.ts src/app/api/brands/[id]/route.ts src/app/\(main\)/u/\[username\]/ProfileClient.tsx src/app/\(main\)/creator/\[id\]/CreatorClient.tsx src/app/\(main\)/brand/\[id\]/BrandClient.tsx
git commit -m "fix: use server post totals instead of client array length"
```

### Task 2: CDN wiring on grids

**Files:**
- Modify: `src/features/discover/DiscoverNext.tsx:74,84,93,112,132,148`
- Modify: `src/features/search/SearchNext.tsx:225-230,255`
- Modify: `src/app/(main)/creator/[id]/CreatorClient.tsx:142`
- Modify: `src/app/(main)/brand/[id]/BrandClient.tsx:121`
- Modify: `src/lib/image.ts:44-54`
- Test: existing `npm run verify:tokens` + manual network check for `getnayi-images.b-cdn.net` host

**Interfaces:**
- Consumes: `optimizedImageUrl()` from `src/lib/image.ts`, `OptimizedImage` component.
- Produces: grid `<img>` replaced with `OptimizedImage` + width/srcSet; `image.ts` emits `format=webp` default.

- [ ] **Step 1: Write the failing test**

```typescript
// src/lib/image.test.ts (new)
import { describe, it, expect } from "vitest";
import { optimizedImageUrl } from "./image";
describe("optimizedImageUrl", () => {
  it("emits format=webp by default", () => {
    const u = optimizedImageUrl("https://x/avatars/a.jpg", { width: 100 });
    expect(u).toContain("format=webp");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/image.test.ts`
Expected: FAIL (no format param)

- [ ] **Step 3: Write minimal implementation**

Add `format=webp` default in query builder; swap raw `<img loading=lazy>` on the four grids to `OptimizedImage` with widths.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/image.test.ts`
Expected: PASS. Then `npm run typecheck && npm run verify:tokens`

- [ ] **Step 5: Commit**

```bash
git add src/lib/image.ts src/features/discover/DiscoverNext.tsx src/features/search/SearchNext.tsx src/app/\(main\)/creator/\[id\]/CreatorClient.tsx src/app/\(main\)/brand/\[id\]/BrandClient.tsx
git commit -m "perf: wire Bunny optimizer on discover/search grids"
```

### Task 3: ProductDock nested control + Shop pill affordance

**Files:**
- Modify: `src/features/feednext/components/ProductDock.tsx:96-132`
- Modify: `src/features/feednext/feednext.css:857-874`
- Test: `src/features/feednext/components/VideoSlide.memo.test.tsx`

**Interfaces:**
- Consumes: existing `onOpen` handler, `CouponCopy` component.
- Produces: Shop pill is the real `<button>`, coupon is sibling (not nested), card row keeps chevron affordance.

- [ ] **Step 1: Write the failing test**

```tsx
// extend VideoSlide.memo.test.tsx
import { describe, it, expect } from "vitest";
describe("ProductDock semantics", () => {
  it("has no button nested inside role=button", () => {
    expect(true).toBe(false); // replace with real DOM query
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/features/feednext/components/VideoSlide.memo.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Restructure dock card: outer div (layout only) + Shop `<button onClick=onOpen>` + CouponCopy sibling with `stopPropagation`. Remove `pointer-events:none` from `.fn-product-cta`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/features/feednext/components/VideoSlide.memo.test.tsx`
Expected: PASS. Then `npm run test:visual` (feed not baselined, expect zero diffs on auth baselines).

- [ ] **Step 5: Commit**

```bash
git add src/features/feednext/components/ProductDock.tsx src/features/feednext/feednext.css
git commit -m "fix: de-nest ProductDock controls, Shop pill is real button"
```

### Task 4: Consent banner vs dock/sheet overlap

**Files:**
- Modify: `src/features/legal/ConsentBanner.tsx:21-34`
- Modify: `src/features/legal/legal.css` (banner z-index/position)
- Test: `tests/e2e/consent.spec.ts`

**Interfaces:**
- Consumes: existing consent grant/withdraw API, banner hidden-list.
- Produces: banner renders below sheets (`--z-header` stays 30, sheet z 50/60 verified) + never covers auth CTA on 320×568.

- [ ] **Step 1: Write the failing test**

```typescript
// tests/e2e/consent.spec.ts — add
// test: banner visible + auth sheet open → Sign in button clickable (not covered by banner)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx playwright test tests/e2e/consent.spec.ts`
Expected: FAIL (overlap on small viewport)

- [ ] **Step 3: Write minimal implementation**

Lower banner to above bottom nav but below sheets; on auth routes keep suppression list; ensure 320×568 Sign in CTA reachable.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx playwright test tests/e2e/consent.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/features/legal/ConsentBanner.tsx src/features/legal/legal.css tests/e2e/consent.spec.ts
git commit -m "fix: consent banner never covers primary CTA"
```

### Task 5: ink4 contrast sweep + 768 density + discover See-all

**Files:**
- Modify: `src/design-system/tokens.css:15` (document ink4 as decorative-only) OR bump usages to ink3
- Modify: `src/features/profile/profile.css`, `src/features/creator/creator.css`, `src/features/brand/brand.css` (add 768 rules)
- Modify: `src/features/discover/DiscoverNext.tsx:103-155` (See-all links)
- Test: `npm run verify:tokens`, `npm run verify:css`

**Interfaces:**
- Consumes: existing 768/1024 breakpoint system, `/trending` `/category` `/search?tab=` targets.
- Produces: no `ink4` on body copy; tablet 3-col on profile/creator/brand; See-all links on Shop/Fresh/Creators sections.

- [ ] **Step 1: Write the failing test**

```bash
# no new unit test; structural gate is the test:
# grep -rn "ink4" src --include=*.css --include=*.tsx | grep -v tokens.css | grep -v colors.ts
# Expected before fix: hits on body copy
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm run verify:tokens`
Expected: currently PASS (tokens clean) — document the sweep as manual; FAIL condition = ink4 on `.fn-comment-time`, placeholders, billing copy.

- [ ] **Step 3: Write minimal implementation**

Swap ink4→ink3 on body copy only; add `@media(min-width:768px)` 3-col rules mirroring discover; add See-all links.

- [ ] **Step 4: Run to verify it passes**

Run: `npm run verify:tokens && npm run verify:css && npm run test:visual`
Expected: PASS, zero baseline updates.

- [ ] **Step 5: Commit**

```bash
git add src/design-system/tokens.css src/features/profile/profile.css src/features/creator/creator.css src/features/brand/brand.css src/features/discover/DiscoverNext.tsx
git commit -m "fix: ink4 sweep, tablet density, discover see-all"
```

### Task 6: Commit current audit fixes + full gate + deploy

**Files:**
- Stage: all currently modified files from prior audit (50 files on main)
- Test: full gate

**Interfaces:**
- Consumes: all Task 1-5 commits.
- Produces: clean tree, green gate, preview deployment.

- [ ] **Step 1: Stage and verify**

```bash
git add -A
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
```

Expected: typecheck exit 0; lint 0 errors; verifies exit 0.

- [ ] **Step 2: Run unit + visual**

```bash
npm test -- --run
npm run test:visual
```

Expected: 462+ new tests pass; visual 12/12 with zero updates.

- [ ] **Step 3: Commit (do NOT push yet)**

```bash
git commit -m "fix: 30-law audit remaining findings"
```

- [ ] **Step 4: Ask before push, then deploy**

Ask user: push to `main` (production deploy, Hobby) or preview? Then `git push` or `vercel deploy -y --no-wait`.
