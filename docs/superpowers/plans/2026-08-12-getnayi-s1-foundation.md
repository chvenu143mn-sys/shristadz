# Getnayi Premium Social Commerce Design System — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use design-taste-frontend to generate premium, anti-slop interfaces. Read brief signals first before coding. Output "Design Read" line at start.

**Goal:** Implement S1 Foundation for Getnayi's premium redesign with orange accent (#FF6A00), charcoal surfaces, system fonts, and modern motion patterns following taste skill guidelines.

**Architecture:** UI-only token migration across shared components and primitives. No page layout changes yet — feed V2 architecture remains frozen. Foundation layer only.

**Tech Stack:** Next.js 16 + Tailwind v4 + React 19 + Motion (framer-motion) + Supabase client

## Global Constraints

- UI/UX redesign only: no backend, API, auth, feed logic changes
- Feed V2 architecture behaviorally frozen: FeedController, FeedDataSource, FeedUI, VideoPlayer not restructured
- One product, one design language: no page-specific bespoke components
- Orange is strategic interaction/commerce accent ONLY: #FF6A00 primary CTA, active states, SHOP NOW, follow buttons
- Verified badge neutral #D7D9DE, never green
- Hybrid materials: solid charcoal structural surfaces, translucency over video only
- System fonts only (-apple-system stack): no web fonts
- Max 1 eyebrow per 3 sections (enforced in S3 pages)
- Hero viewport fit: max 2-line headlines, subtext ≤20 words
- Dark mode dual-mode by default (dark variant on all colors)
- Animate transform+opacity only: hardware acceleration
- prefers-reduced-motion respected across all animations
- WCAG AA contrast minimum for all interactive elements
- No neon glows, pure black, or oversaturated accents per taste rules

---

### Task 1: Vitest Test Harness Setup

**Files:**
- Create: `vitest.config.ts`
- Create: `vitest-setup.ts`
- Modify: `package.json:5-18`

**Interfaces:**
- Consumes: none
- Produces: test harness for component unit testing

- [ ] **Step 1: Write vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./vitest-setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'tests/e2e'],
  },
});
```

- [ ] **Step 2: Write vitest-setup.ts**

```typescript
import '@testing-library/jest-dom/vitest';
```

- [ ] **Step 3: Add test script to package.json**

Edit line 17 (after `"test:e2e"`): add `"test": "vitest run",`

- [ ] **Step 4: Verify harness works**

```bash
npx vitest run --run src/utils/cn.test.ts 2>&1 | Out-File -FilePath "vitest-status.txt"
```

Expected: PASS (first successful harness test)

- [ ] **Step 5: Commit**

```bash
git add vitest.config.ts vitest-setup.ts package.json docs/superpowers/plans/s1-foundation.md
git commit -m "chore(s1): add vitest test harness for component unit tests"
```

---

### Task 2: Color Tokens Migration (Orange Direction)

**Files:**
- Modify: `src/design-system/colors.ts`
- Modify: `tailwind.config.ts`
- Create: `src/design-system/color.tokens.test.ts`

**Interfaces:**
- Consumes: None
- Produces: Migrated color palette with orange accent

New values:
```typescript
{
  bg: "#000000",
  surface: "#111318",           // previously rgba(255,255,255,0.06)
  surface2: "#18191F",          // previously rgba(255,255,255,0.10)
  surface3: "#20242B",          // previously rgba(255,255,255,0.12)
  ink: "#FFFFFF",
  ink2: "#A7ABB3",              // previously rgba(255,255,255,0.70)
  ink3: "#6F747D",              // previously rgba(255,255,255,0.48)
  line: "rgba(255,255,255,0.06)",   // tightened from 0.10
  lineStrong: "rgba(255,255,255,0.10)", // tightened from 0.18
  accent: "#FF6A00",            // previously #5B5FE6 (indigo)
  accentHover: "#FF7A1A",       // new hover state
  accentInk: "#000000",         // text on accent button (previously #FFFFFF)
  accentSoft: "rgba(255,106,0,0.14)",   // derived from orange
  like: "#FF2D55",              // kept same
  success: "#22C55E",           // new semantic token
  error: "#EF4444",             // new semantic token
  verified: "#D7D9DE",          // previously #1DA1F2 (blue)
  scrimVideo: "rgba(0,0,0,0.55)",     // overlay scrim
  glassFill: "rgba(255,255,255,0.12)",
  glassBorder: "rgba(255,255,255,0.15)",
} as const;
```

- [ ] **Step 1: Write failing test**

Create `src/design-system/color.tokens.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { colors } from './colors';

describe('Color Tokens', () => {
  it('accent is orange #FF6A00', () => {
    expect(colors.accent).toBe('#FF6A00');
  });

  it('surface is charcoal #111318', () => {
    expect(colors.surface).toBe('#111318');
  });

  it('verified is neutral #D7D9DE (not blue)', () => {
    expect(colors.verified).toBe('#D7D9DE');
    expect(colors.verified).not.toBe('#1DA1F2');
  });

  it('accentInk is black for orange backgrounds', () => {
    expect(colors.accentInk).toBe('#000000');
  });

  it('no legacy indigo #5B5FE6', () => {
    expect(colors.accent).not.toBe('#5B5FE6');
  });

  it('success/error tokens exist', () => {
    expect(colors.success).toBe('#22C55E');
    expect(colors.error).toBe('#EF4444');
  });
});
```

- [ ] **Step 2: Run test to verify fail**

```bash
npx vitest run src/design-system/color.tokens.test.ts --run
```

Expected: FAIL with "colors.accent !== '#FF6A00'"

- [ ] **Step 3: Update colors.ts**

Replace content of `src/design-system/colors.ts` with new values above.

- [ ] **Step 4: Run test to verify pass**

```bash
npx vitest run src/design-system/color.tokens.test.ts --run
```

Expected: All 6 tests PASS

- [ ] **Step 5: Wire tailwind.config.ts**

Add to theme.extend.colors in tailwind.config.ts:
```typescript
success: colors.success,
error: colors.error,
scrimVideo: colors.scrimVideo,
accent: { DEFAULT: colors.accent, hover: colors.accentHover, ink: colors.accentInk, soft: colors.accentSoft },
```

- [ ] **Step 6: Commit**

```bash
git add src/design-system/colors.ts tailwind.config.ts docs/superpowers/plans/s1-foundation.md
git commit -m "feat(s1): migrate color tokens to orange (#FF6A00) and charcoal surfaces"
```

---

### Task 3: Typography Scale Extension

**Files:**
- Modify: `src/design-system/typography.ts`
- Create: `src/design-system/typography.scale.test.ts`

**Interfaces:**
- Consumes: existing fontSize scale
- Produces: displayLg addition (28px headline)

- [ ] **Step 1: Write failing test**

Create `src/design-system/typography.scale.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { typography } from './typography';

describe('Typography Scale', () => {
  it('displayLg exists with 28px size', () => {
    expect(typography.fontSize.displayLg).toBeDefined();
    expect(typography.fontSize.displayLg[0]).toBe('28px');
  });

  it('displayLg has correct leading/weight', () => {
    expect(typography.fontSize.displayLg[1].lineHeight).toBe('1.15');
    expect(typography.fontSize.displayLg[1].fontWeight).toBe('700');
  });
});
```

- [ ] **Step 2: Run test to verify fail**

```bash
npx vitest run src/design-system/typography.scale.test.ts --run
```

Expected: FAIL with "displayLg is undefined"

- [ ] **Step 3: Add displayLg**

Update `src/design-system/typography.ts`:
Add after `fontSize.display` definition:
```typescript
displayLg: ["28px", { lineHeight: "1.15", fontWeight: "700" }],
```

- [ ] **Step 4: Run test to verify pass**

```bash
npx vitest run src/design-system/typography.scale.test.ts --run
```

Expected: Both tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/design-system/typography.ts docs/superpowers/plans/s1-foundation.md
git commit -m "feat(s1): extend typography scale with displayLg (28px)"
```

---

### Task 4: Spacing Scale & Z-Index Codification

**Files:**
- Modify: `src/design-system/spacing.ts`
- Create: `src/design-system/z.ts`
- Modify: `tailwind.config.ts`
- Create: `src/design-system/z-index.test.ts`

**Interfaces:**
- Consumes: existing spacing array, radius
- Produces: Extended spacing [0-64] + codified zIndex tokens

New spacing: `[0,4,8,12,16,20,24,32,40,48,64]`

New z.ts:
```typescript
export const zIndex = { 
  base: 0, 
  overlay: 10, 
  chrome: 20, 
  header: 30, 
  nav: 40, 
  sheet: 50, 
  toast: 60, 
  critical: 100 
} as const;
```

- [ ] **Step 1: Write failing tests**

Create `src/design-system/z-index.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { zIndex } from './z';

describe('Z-Index Tokens', () => {
  it('sheet > nav hierarchy', () => {
    expect(zIndex.sheet).toBe(50);
    expect(zIndex.nav).toBe(40);
    expect(zIndex.sheet > zIndex.nav).toBe(true);
  });

  it('toast sits above sheet', () => {
    expect(zIndex.toast).toBe(60);
    expect(zIndex.toast > zIndex.sheet).toBe(true);
  });
});

import { spacing } from './spacing';

describe('Spacing Scale', () => {
  it('extends to 64px', () => {
    expect(spacing).toContain(64);
    expect(spacing.length).toBe(11);
  });
});
```

- [ ] **Step 2: Run test to verify fail**

```bash
npx vitest run src/design-system/z-index.test.ts --run
```

Expected: FAIL (missing z.ts, spacing incomplete)

- [ ] **Step 3: Update spacing.ts + create z.ts**

Modify `src/design-system/spacing.ts`:
```typescript
export const spacing = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64];
```

Create `src/design-system/z.ts`:
```typescript
export const zIndex = { 
  base: 0, 
  overlay: 10, 
  chrome: 20, 
  header: 30, 
  nav: 40, 
  sheet: 50, 
  toast: 60, 
  critical: 100 
} as const;
```

- [ ] **Step 4: Wire into tailwind.config.ts**

Add to theme.extend:
```typescript
spacing: Object.fromEntries(spacing.map(v => [v, `${v}px`])),
zIndex,
```

- [ ] **Step 5: Export from index.ts**

Add to `src/design-system/index.ts`:
```typescript
export { zIndex } from "./z";
```

- [ ] **Step 6: Run test to verify pass**

```bash
npx vitest run src/design-system/z-index.test.ts --run
```

Expected: All tests PASS

- [ ] **Step 7: Commit**

```bash
git add src/design-system/{spacing.ts,z.ts,index.ts} tailwind.config.ts docs/superpowers/plans/s1-foundation.md
git commit -m "feat(s1): codify spacing scale to 64px + zIndex tokens"
```

---

### Task 5: Button Upgrade (Primary Radius rmd, Destructive Variant, Loading State)

**Files:**
- Modify: `src/components/ui/Button.tsx`
- Create: `src/components/ui/Button.test.tsx`

**Interfaces:**
- Consumes: cn utility
- Produces: Enhanced Button component with destructive variant, loading state, rmd radius

New Button props:
```typescript
variant?: "primary" | "secondary" | "ghost" | "destructive"
size?: "sm" | "md" | "lg"
fullWidth?: boolean
loading?: boolean
```

Variant styles:
- primary: `bg-accent text-accent-ink hover:bg-accent-hover rounded-rmd`
- secondary: `bg-surface text-ink hover:bg-surface-2 border border-line rounded-rmd`
- ghost: `text-ink-2 hover:text-ink hover:bg-surface-2 rounded-rmd`
- destructive: `bg-error text-white hover:opacity-90 rounded-rmd`

- [ ] **Step 1: Write failing test**

Create `src/components/ui/Button.test.tsx`:
```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Button } from './Button';

describe('Button Component', () => {
  it('renders primary variant with orange background', () => {
    render(<Button variant="primary">Click</Button>);
    expect(screen.getByRole('button')).toHaveClass('bg-accent');
    expect(screen.getByRole('button')).toHaveTextContent('Click');
  });

  it('applies rmd radius to primary variant', () => {
    render(<Button variant="primary">Click</Button>);
    expect(screen.getByRole('button')).toHaveClass('rounded-rmd');
  });

  it('shows loading spinner when loading=true', () => {
    render(<Button variant="primary" loading>Loading...</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('data-loading', '');
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('destructive variant uses error red', () => {
    render(<Button variant="destructive">Delete</Button>);
    expect(screen.getByRole('button')).toHaveClass('bg-error');
  });
});
```

- [ ] **Step 2: Run test to verify fail**

```bash
npx vitest run src/components/ui/Button.test.tsx --run
```

Expected: FAIL with missing destructive variant and loading support

- [ ] **Step 3: Upgrade Button.tsx**

Update `src/components/ui/Button.tsx` with:
```typescript
import { cn } from "@/utils/cn";
import { Loader2 } from "lucide-react";

type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
  size?: number;
};

export function IconButton({ label, active, size = 48, className, children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "inline-flex items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm",
        "hover:bg-surface-2 hover:text-ink active:scale-95",
        "disabled:opacity-40 disabled:pointer-events-none",
        active && "text-ink",
        className
      )}
      style={{ width: `${size}px`, height: `${size}px` }}
      {...rest}
    >
      {children}
    </button>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  loading?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  const sizes = { sm: "h-9 px-4 text-label", md: "h-11 px-5 text-label", lg: "h-12 px-6 text-body" };
  const variants = {
    primary: "bg-accent text-accent-ink hover:bg-accent-hover active:brightness-95 rounded-rmd font-semibold",
    secondary: "bg-surface text-ink hover:bg-surface-2 border border-line rounded-rmd font-semibold",
    ghost: "text-ink-2 hover:text-ink hover:bg-surface-2 rounded-rmd font-semibold",
    destructive: "bg-error text-white hover:opacity-90 rounded-rmd font-semibold",
  };
  
  return (
    <button
      type="button"
      disabled={disabled || loading}
      data-loading={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center gap-2 transition-all duration-state ease-calm active:scale-[0.98]",
        sizes[size],
        variants[variant],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {loading && <Loader2 size={16} strokeWidth={2} className="animate-spin" />}
      {children}
    </button>
  );
}
```

- [ ] **Step 4: Run test to verify pass**

```bash
npx vitest run src/components/ui/Button.test.tsx --run
```

Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/Button.tsx docs/superpowers/plans/s1-foundation.md
git commit -m "feat(s1): upgrade Button with destructive variant, loading state, rmd radius"
```

---

### Task 6: Form Primitives (Input, Textarea, SearchBar)

**Files:**
- Create: `src/components/ui/Input.tsx`
- Create: `src/components/ui/Textarea.tsx`
- Create: `src/components/ui/SearchBar.tsx`
- Create: corresponding `.test.tsx` files

**Interfaces:**
- Consumes: cn utility, Lucide icons
- Produces: Input/Textarea/SearchBar components consistent with design system

Key features:
- Label above, helper text optional, error below
- Focus ring: `focus:border-accent focus:ring-2 focus:ring-accent-soft`
- Show/hide password toggle for type=password
- Search clear button for SearchBar

- [ ] **Step 1-6**: Similar TDD cycle as Task 5 (write failing test → run → implement → verify → commit)

- [ ] **Commit message:** `feat(s1): create Input, Textarea, SearchBar primitives`

---

### Task 7: Selection Components (Chip, Tabs, Card, ProductCard)

**Files:**
- Create: `src/components/ui/Chip.tsx`
- Create: `src/components/ui/Tabs.tsx`
- Create: `src/components/ui/Card.tsx`
- Create: `src/components/ui/ProductCard.tsx`
- Tests for each

**Interfaces:**
- Consumes: Token system, OptimizedImage for ProductCard
- Produces: Interactive selection UI primitives

Key specs:
- Chip: selected state uses bg-accent-soft text-accent border-transparent
- Tabs: generic controlled tabs with underline/pill variants
- Card: surface bg, rounded-rlg, border-line, hover border-line-strong
- ProductCard: image + name + ₹ price + shop CTA

- [ ] **Steps:** TDD cycle for each primitive

- [ ] **Commit:** `feat(s1): create Chip, Tabs, Card, ProductCard primitives`

---

### Task 8: Follow Button, ListRow, SettingsRow

**Files:**
- Create: `src/components/ui/FollowButton.tsx`
- Create: `src/components/ui/ListRow.tsx`
- Create: `src/components/ui/SettingsRow.tsx`
- Tests for each

**Interfaces:**
- Consumes: Button component
- Produces: Reusable list/row UI elements

Key specs:
- FollowButton: following=True shows accent fill, False shows border/outline
- ListRow: icon + label + chevron/value pattern
- SettingsRow: ListRow with optional value column

- [ ] **Steps:** TDD cycle

- [ ] **Commit:** `feat(s1): create FollowButton, ListRow, SettingsRow primitives`

---

### Task 9: Select, Switch, Checkbox

**Files:**
- Create: `src/components/ui/Select.tsx`
- Create: `src/components/ui/Switch.tsx`
- Create: `src/components/ui/Checkbox.tsx`
- Tests for each

**Interfaces:**
- Consumes: ChevrionDown icon, Lucide icons
- Produces: Form control primitives

Key specs:
- Select: native select styled with accent focus ring
- Switch: accent when on (active state allowed per governance)
- Checkbox: accent border + fill when checked

- [ ] **Steps:** TDD cycle

- [ ] **Commit:** `feat(s1): create Select, Switch, Checkbox form controls`

---

### Task 10: Badge/VerifiedBadge Fix & ActionRail Literal Canonicalization

**Files:**
- Modify: `src/components/ui/Badge.tsx`
- Modify: `src/features/feed/ActionRail.tsx`
- Create: `src/components/ui/Badge.test.tsx`

**Interfaces:**
- Consumes: None
- Produces: Fixed VerifiedBadge with neutral color + ActionRail like token usage

Changes:
- VerifiedBadge: `fill="currentColor"` + `className="text-verified"` instead of hardcoded `#1DA1F2`
- ActionRail: `activeColor="text-[#FE2C55]"` → `activeColor="text-like"`

- [ ] **Step 1-6:** TDD cycle

- [ ] **Commit:** `fix(s1): canonicalize verified badge to neutral #D7D9DE token`

---

### Task 11: Sheet Hardening + BottomSheet Export

**Files:**
- Modify: `src/components/ui/Sheet.tsx`
- Create: `src/components/ui/BottomSheet.tsx` (alias/wrapper)
- Create: `src/components/ui/Sheet.test.tsx`

**Interfaces:**
- Consumes: Radix Dialog primitives
- Produces: Z-token hardened bottom sheet

Changes:
- z-50 → z-sheet (token mapping)
- BottomSheet export that maintains same API
- Safe-area inset padding support

- [ ] **Step 1-6:** TDD cycle

- [ ] **Commit:** `refactor(s1): add BottomSheet export alias with z-token support`

---

### Task 12: Toast Recolor + Skeleton Z-Token

**Files:**
- Modify: `src/components/ui/Toast.tsx`
- Modify: `src/components/ui/Skeleton.tsx`
- Tests updated

**Interfaces:**
- Consumes: Check icon
- Produces: Updated z-token + semantic success coloring

Changes:
- Toast z-[60] → z-toast
- Check icon color: text-success (green for success feedback)
- Skeleton z-20 (in FeedSkeleton) → z-chrome

- [ ] **Steps:** Update styles, add tests, verify

- [ ] **Commit:** `fix(s1): apply z-toast token to Toast, z-chrome to Skeleton`

---

### Task 13: Illustration Motif + Registry Creation

**Files:**
- Create: `src/components/illustrations/DiscoveryPath.tsx`
- Create: `src/components/illustrations/index.ts`
- Test for DiscoveryPath

**Interfaces:**
- Produces: SVG animation motif for empty/loading states

DiscoveryPath specs:
- Size parameter (default 120px)
- Animate prop: travel-dot animation using SMIL animateMotion
- Uses currentColor + token classes for styling
- Smooth curve path with faint secondary line

- [ ] **Step 1-6:** Create component with animation, write test, verify SVG renders correctly

- [ ] **Commit:** `feat(s1): create DiscoveryPath illustration motif with animated travel dot`

---

### Task 14: State Primitives Wire to Illustrations

**Files:**
- Modify: `src/components/states/EmptyState.tsx`
- Modify: `src/components/states/ErrorState.tsx`
- Modify: `src/components/states/LoadingState.tsx`
- Modify: `src/components/states/NoInternet.tsx`
- Create: `src/components/states/SuccessState.tsx`
- Updates to tests

**Interfaces:**
- Consumes: DiscoveryPath motif from illustrations module
- Produces: States with optional illustration parameter

Changes:
- EmptyState: accept `illustration?: ReactNode` instead of just icon
- ErrorState: same addition
- LoadingState: use DiscoveryPath animate=true for default loader option
- NoInternet: z-[100] → z-critical
- SuccessState: new component mirroring EmptyState structure but success semantic

- [ ] **Steps:** TDD cycle updating each state, adding illustration support

- [ ] **Commit:** `feat(s1): wire state primitives to illustration system + z-critical for offline veil`

---

### Task 15: Cleanup — Delete Orphan Files

**Files:**
- Delete: `src/components/icons/index.tsx`
- Delete: `src/providers/components/index.tsx` OR delete redundant one of duplicate providers
- Delete: `src/features/feed/components/FloatingTabs.tsx` (the presentational orphan)
- Verify: grep checks confirm zero imports remain

**Interfaces:**
- Consumes: None
- Produces: Cleaned codebase free of dead references

Commands to verify:
```bash
npm run typecheck 2>&1 | Out-File -FilePath "typecheck-after-clean.txt"
git status
```

Expected: typecheck passes, deletions staged

- [ ] **Step 1:** Delete files
- [ ] **Step 2:** Run typecheck to verify zero import errors
- [ ] **Step 3:** Stage deletions
- [ ] **Step 4:** Commit

```bash
git rm src/components/icons/index.tsx src/providers/components/index.tsx src/features/feed/components/FloatingTabs.tsx
git commit -m "refactor(s1): remove orphan icon set, duplicate providers, dead FloatingTabs component"
```

---

### Task 16: Cleanup — Upload Page ProductSheet → Shared Sheet

**Files:**
- Modify: `src/app/(main)/upload/page.tsx`
- Remove: inline ProductSheet function, replace with `<Sheet>` component

**Changes:**
- Replace bespoke modal sheet with shared `Sheet` primitive
- Keep raw input fields (S3 will adopt Input primitive later)
- Update close button to use IconButton component
- Error message: `text-like` → `text-error` (semantic consistency)

- [ ] **Steps:** Refactor upload page to consume Sheet, verify functionality, test manually

- [ ] **Commit:** `refactor(s1): migrate upload page from bespoke sheet to shared BottomSheet primitive`

---

### Task 17: Z-Index Codification Sweep

**Files:**
Multiple files touched with atomic replacements:
- `src/components/ui/Toast.tsx`: z-[60] → z-toast ✓ (Task 12)
- `src/components/states/NoInternet.tsx`: z-[100] → z-critical ✓ (Task 14)
- `src/components/ui/Sheet.tsx`: z-50 → z-sheet ✓ (Task 11)
- `src/components/ui/Skeleton.tsx`: z-20 → z-chrome
- `src/components/navigation/BottomNav.tsx`: z-40 → z-nav
- `src/features/feed/ContentDock.tsx`: z-20 → z-chrome
- `src/features/feed/ProductDock.tsx`: z-20 → z-chrome
- `src/features/feed/FeedUI.tsx`: z-20 → z-chrome
- `src/features/feed/components/VideoCard.tsx`: z-10 → z-overlay, z-20 → z-chrome
- Multiple page files: z-30 → z-header
- Category dropdown: z-40 → z-nav, z-50 → z-sheet

This is mechanical find-and-replace across ~40 occurrences.

- [ ] **Steps:** Execute batch replacement using editor/find tool, then run typecheck/lint/build to verify no regressions

- [ ] **Commit:** `refactor(s1): codify all z-index values to tokens across components and pages`

---

### Task 18: Final Gate — Verification & Build

**Files:**
- Verify: `package.json`, build scripts accessible
- Temp build directory: `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`

**Gate Checklist:**
1. Typecheck passes: `npm run typecheck`
2. Lint passes: `npm run lint`
3. Build succeeds (in temp copy): `cd $env:APPDATA\Local\Temp\opencode\buildcheck; npm run build`
4. E2e feed spec passes: `npm run test:e2e` (optional, time permitting)
5. Visual spot-check: Open dev server, verify no stray indigo/teal/purple anywhere except:
   - Admin app (deferred S3 token-port)
   - Google OAuth logos (third-party brand requirement)
6. Greplint check: `rg "#5B5FE6|#1DA1F2|rgba\(91,95,230" src/` should yield ZERO results outside apps/admin/

- [ ] **Step 1:** Run typecheck/lint

- [ ] **Step 2:** Build in temp directory

- [ ] **Step 3:** Manual visual verification

- [ ] **Step 4:** Commit all S1 work

```bash
git add .
git commit -m "feat(s1): complete foundation design system implementation with orange/charcoal tokens + primitives"
```

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-08-12-getnayi-s1-foundation.md`.

Two execution options:

**1. Subagent-Driven (recommended)** - Dispatch fresh subagent per task, review between tasks, fast iteration with commits after each task

**2. Inline Execution** - Execute tasks in this session sequentially with checkpoints

Which approach?

---

## Post-S1 Gate Checklist (Before S2 Spec)

Verify running app shows zero unintentional legacy colors:

```bash
grep -r "#5B5FE6|rgba.*91.*95.*230|rgba.*91.*95.*230.*0\." src/ | grep -v "apps/admin" | Out-Null
if ($?) { Write-Output "✅ No legacy indigo found" } else { Write-Error "❌ Legacy colors still present" }
```

Also verify:
- All primary CTAs use orange accent
- All buttons have rmd radius (not pill)
- Verified badges show gray neutral circle with white checkmark
- Dark mode works across all pages (test both modes)
- Animations respect prefers-reduced-motion (test on Windows with reduced motion enabled)

