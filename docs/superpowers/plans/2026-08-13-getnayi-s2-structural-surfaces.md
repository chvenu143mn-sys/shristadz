# Getnayi S2 Structural Surfaces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship S2 structural surfaces — shared TopBar, auth shell with DiscoveryPath brand moment, per-surface skeleton presets, hardened Sheet, Carousel + multi-product rail — on top of the shipped S1 foundation.

**Architecture:** Foundation-first (Approach A): build the primitives (TopBar, AuthShell, skeleton presets, hardened Sheet, Carousel) with tests, then adopt them page-by-page in batches (headers, auth pages, feed product rail, upload). Feed architecture stays frozen; only the ProductDock surface is upgraded.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind v4, Lucide, Radix Dialog (Sheet), Vitest + happy-dom + Testing Library, `npx vitest run` (no npm test script; S1 ran `npx vitest run`).

## Global Constraints

- All tokens from `src/design-system/` only — NO raw hex, NO ad hoc utilities (`bg-bg`, `bg-surface`, `bg-surface-2`, `bg-surface-3`, `text-ink`, `text-ink-2`, `text-ink-3`, `border-line`, `border-line-strong`, `text-accent`, `bg-accent`, `text-like`, `rounded-rsm/rmd/rlg/full`, `z-chrome/header/nav/sheet/toast`, `duration-state`, `ease-calm`, `shadow-sheet`).
- Orange (`accent`) ONLY on the single primary CTA per surface. Never on focus rings, progress dots, checklists, or decoration.
- Frosted glass (`.glass` class: `rgba(255,255,255,0.12)` + `blur(20px)` + border `rgba(255,255,255,0.15)`) ONLY over media. Solid surfaces everywhere else.
- System fonts only. Radius: `rmd` 12px buttons/cards/inputs; `pill` only chips/toggles/avatars.
- NO comments in code unless a task shows one. NO new pages/features/backend/auth-logic changes.
- Admin app untouched in every task.
- Verification commands: `npx vitest run`, `npm run typecheck`, `npm run lint`. Build via temp copy (`C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`) — OneDrive EINVAL workaround.
- Commit after every green task. Branch `design/getnayi-s2-structural-surfaces` (create in Task 1).

---

### Task 1: TopBar primitive + tests

**Files:**
- Create: `src/components/ui/TopBar.tsx`
- Test: `src/components/ui/TopBar.test.tsx`

**Interfaces:**
- Consumes: `@/utils/cn`, `@radix-ui/react-slot` if needed — no; use plain components. `IconButton`-style inline buttons (no dependency on Task 10 Sheet).
- Produces: `TopBar` with props below — consumed by Tasks 2, 3, 4, 11.

```tsx
type TopBarProps = {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  backLabel?: string;          // default "Back"
  right?: React.ReactNode;     // max 2 actions (44px icons or text)
  loading?: boolean;           // replaces right slot with a 20px spinner
  variant?: "default" | "search";
  search?: {
    value: string;
    onChange: (v: string) => void;
    onClear?: () => void;
    placeholder?: string;
    inputRef?: React.RefObject<HTMLInputElement | null>;
  };
  className?: string;
};
```

- [ ] **Step 1: Write the failing test**

`src/components/ui/TopBar.test.tsx`:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { TopBar } from "./TopBar";

describe("TopBar Component", () => {
  it("renders title and back button", () => {
    render(<TopBar title="Settings" showBack />);
    expect(screen.getByText("Settings")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("fires onBack when back clicked", () => {
    const onBack = vi.fn();
    render(<TopBar title="Settings" showBack onBack={onBack} />);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("hides back when showBack=false", () => {
    render(<TopBar title="Feed" />);
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
  });

  it("renders right slot actions", () => {
    render(<TopBar title="Activity" right={<button>Filter</button>} />);
    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
  });

  it("shows spinner instead of right slot when loading", () => {
    render(<TopBar title="Profile" right={<button>Edit</button>} loading />);
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("search variant renders input with value and clear", () => {
    const onChange = vi.fn();
    render(
      <TopBar
        variant="search"
        search={{ value: "shoes", onChange, onClear: () => {} }}
      />
    );
    expect(screen.getByRole("searchbox")).toHaveValue("shoes");
  });

  it("uses z-header and h-14 bar with bottom border", () => {
    render(<TopBar title="Settings" showBack />);
    const bar = screen.getByText("Settings").closest("header")!;
    expect(bar.className).toContain("z-header");
    expect(bar.className).toContain("h-14");
    expect(bar.className).toContain("border-b");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ui/TopBar.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`src/components/ui/TopBar.tsx`:

```tsx
import { ChevronLeft, Search, X, Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

type TopBarProps = {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
  loading?: boolean;
  variant?: "default" | "search";
  search?: {
    value: string;
    onChange: (v: string) => void;
    onClear?: () => void;
    placeholder?: string;
    inputRef?: React.RefObject<HTMLInputElement | null>;
  };
  className?: string;
};

export function TopBar({
  title,
  showBack,
  onBack,
  backLabel = "Back",
  right,
  loading,
  variant = "default",
  search,
  className,
}: TopBarProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-header flex h-14 items-center gap-1 border-b bg-bg px-2",
        variant === "search" ? "border-transparent" : "border-line",
        className
      )}
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      {showBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
        >
          <ChevronLeft size={24} strokeWidth={2} />
        </button>
      )}

      {variant === "search" && search ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-rsm bg-surface-2 px-3.5">
          <Search size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
          <input
            ref={search.inputRef}
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder={search.placeholder ?? "Search"}
            className="h-9 flex-1 bg-transparent text-body text-ink placeholder:text-ink-3 focus:outline-none"
            aria-label="Search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {search.value && (
            <button
              type="button"
              onClick={search.onClear}
              aria-label="Clear"
              className="shrink-0 text-ink-3 hover:text-ink"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          )}
        </div>
      ) : (
        title != null && (
          <h1 className="min-w-0 flex-1 truncate px-2 text-title text-ink">{title}</h1>
        )
      )}

      <div className="flex shrink-0 items-center gap-1">
        {loading ? (
          <span className="flex h-11 w-11 items-center justify-center">
            <Loader2 size={20} className="animate-spin text-ink-3" />
          </span>
        ) : (
          right
        )}
      </div>
    </header>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ui/TopBar.test.tsx`
Expected: PASS (7 tests). If the `searchbox` role query fails, add `role="searchbox"` via the input's implicit type=search? — it is `type` unspecified; set `type="search"` on the input in the implementation to satisfy the role.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/TopBar.tsx src/components/ui/TopBar.test.tsx
git commit -m "feat(ui): add TopBar primitive"
```

---

### Task 2: TopBar adoption — settings cluster (settings, blocked, privacy, report, following, followers)

**Files:**
- Modify: `src/app/(main)/settings/page.tsx`, `src/app/(main)/settings/blocked/page.tsx`, `src/app/(main)/settings/privacy/page.tsx`, `src/app/(main)/settings/report/page.tsx`, `src/app/(main)/profile/following/page.tsx`, `src/app/(main)/profile/followers/page.tsx`
- Test: `src/components/ui/TopBar.test.tsx` (append one integration check)

**Interfaces:**
- Consumes: `TopBar` from Task 1 (`title`, `showBack`, `onBack`).
- Produces: consistent header markup pattern for the remaining adoption tasks: `{showBack && <TopBar title="…" showBack onBack={…} />}` replacing the entire `<header>…</header>` block.

- [ ] **Step 1: Replace settings header**

In `src/app/(main)/settings/page.tsx` replace lines 66-78 (the `<header>` block containing back button + "Settings" h1) with:

```tsx
<TopBar title="Settings" showBack onBack={() => router.back()} />
```

Add import: `import { TopBar } from "@/components/ui/TopBar";` and remove now-unused `ArrowLeft` from the lucide import (check no other usage in file).

- [ ] **Step 2: Replace blocked/privacy/report headers**

For each of `settings/blocked/page.tsx` (header at ~line 66), `settings/privacy/page.tsx` (~line 72), `settings/report/page.tsx` (TWO headers at ~lines 85 and 125 — the second one is the native file-picker fallback screen; replace both with `TopBar` title "Report" / "Choose a photo" respectively, keep `showBack` + `router.back()`):
- Read each file first to see the exact header block and its back handler.
- Replace the `<header …>…</header>` block with `<TopBar title="…" showBack onBack={() => router.back()} />`.
- Add the TopBar import; drop unused `ArrowLeft`/lucide imports.

- [ ] **Step 3: Replace following/followers headers**

Same pattern in `src/app/(main)/profile/following/page.tsx` (~line 99) and `profile/followers/page.tsx` (~line 99) — titles "Following" / "Followers".

- [ ] **Step 4: Run all vitest tests**

Run: `npx vitest run`
Expected: PASS — existing 56 + 7 TopBar tests. No test references the old headers, but pages must still typecheck.

- [ ] **Step 5: Typecheck + lint**

Run: `npm run typecheck; npm run lint`
Expected: both pass (watch for unused `ArrowLeft` imports — remove them).

- [ ] **Step 6: Commit**

```bash
git add src/app/\(main\)/settings src/app/\(main\)/profile/following src/app/\(main\)/profile/followers
git commit -m "feat(settings): adopt TopBar in settings cluster"
```

---

### Task 3: TopBar adoption — remaining main pages (profile, u, edit, activity, saved, search results, discover, brand, category, creator, video, comments)

**Files:**
- Modify: `src/app/(main)/profile/ProfileClient.tsx`, `src/app/(main)/u/[username]/ProfileClient.tsx`, `src/app/(main)/profile/edit/page.tsx`, `src/app/(main)/activity/ActivityClient.tsx`, `src/app/(main)/saved/page.tsx`, `src/app/(main)/search/results/page.tsx`, `src/app/(main)/discover/DiscoverClient.tsx`, `src/app/(main)/brand/[id]/page.tsx`, `src/app/(main)/category/[id]/page.tsx`, `src/app/(main)/creator/[id]/page.tsx`, `src/app/(main)/video/[id]/page.tsx`, `src/app/(main)/video/[id]/comments/page.tsx`

**Interfaces:**
- Consumes: `TopBar` (Tasks 1-2). For `saved`, `profile`, `discover` — right-slot actions (`right` prop) and the search variant.

- [ ] **Step 1: Simple title+back adoptions (brand, category, creator, video, comments, edit, u, profile/followers done in Task 2)**

Read each file's header block first, then replace with:

```tsx
<TopBar title="<PAGE_TITLE>" showBack onBack={() => router.back()} />
```

Titles: brand → creator display name (read file), category → category name, creator → creator name, video → "Video", comments → "Comments" (title already exists as h1 there), edit → "Edit Profile", u/[username] → display name or "Profile" (match existing h1).

- [ ] **Step 2: Activity + saved with right action**

- `activity/ActivityClient.tsx` (~line 37): title "Activity", `right` = existing action if any (read file; if the header has only a title, no right slot). Back handler per existing code.
- `saved/page.tsx` (~line 35): title "Saved", keep any existing right action (e.g. a filter/select) as `right={<button…/>}` preserving the original button markup.

- [ ] **Step 3: Profile + u/[username] with right action**

- `profile/ProfileClient.tsx` (~line 63): title "Profile" (match existing), `right` = existing share/ellipsis button markup if present.
- `u/[username]/ProfileClient.tsx` (~line 74): same, title matches existing h1.

- [ ] **Step 4: Search results page**

`search/results/page.tsx` (~line 191): title "Search", `showBack` per existing back handler.

- [ ] **Step 5: Discover with search variant**

`discover/DiscoverClient.tsx` (lines 70-149): the header currently holds the expand/collapse search UI + trending chips. Replace the header block with:

```tsx
<TopBar
  variant="search"
  search={{
    value: query,
    onChange: setQuery,
    onClear: closeSearch,
    placeholder: "Products, creators, brands",
    inputRef,
  }}
  right={
    !searchOpen ? (
      <button
        type="button"
        onClick={expandSearch}
        aria-label="Search"
        className="flex h-10 w-10 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
      >
        <Search size={22} strokeWidth={1.75} />
      </button>
    ) : undefined
  }
  className={searchOpen ? "border-line" : "border-transparent"}
/>
```

Keep the trending-searches block (`searchOpen && …`) rendered directly below the TopBar inside `<main>` (it currently lives inside the header; move it out, keeping identical markup). Remove the now-dead inner header JSX and unused imports (`X` if unused elsewhere). The `Cancel` button behavior is preserved: clicking it calls `closeSearch`; keep it as part of the trending block (read the file to wire it back the same way).

- [ ] **Step 6: Run tests + typecheck + lint**

Run: `npx vitest run; npm run typecheck; npm run lint`
Expected: all green. Fix unused imports.

- [ ] **Step 7: Commit**

```bash
git add src/app/\(main\)
git commit -m "feat(main): adopt TopBar across remaining main pages"
```

---

### Task 4: AuthShell + auth page adoption (login, signup, forgot, reset)

**Files:**
- Create: `src/components/auth/AuthShell.tsx`
- Create: `src/components/auth/AuthShell.test.tsx`
- Modify: `src/app/(auth)/login/page.tsx`, `src/app/(auth)/signup/page.tsx`, `src/app/(auth)/forgot-password/page.tsx`, `src/app/(auth)/reset-password/page.tsx`

**Interfaces:**
- Consumes: `DiscoveryPath` (add `progress?: number` prop in Task 5 — for now use plain `DiscoveryPath size={240} animate={false}`), `Button`, `Field` (login keeps its local Field), tokens.
- Produces: `AuthShell({ eyebrow, title, subhead, showBack, onBack, children, footer })` — used by all 4 auth pages.

- [ ] **Step 1: Write failing test**

`src/components/auth/AuthShell.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { AuthShell } from "./AuthShell";

describe("AuthShell", () => {
  it("renders brand zone illustration, eyebrow, title, subhead", () => {
    render(
      <AuthShell
        eyebrow="Getnayi"
        title="Welcome back"
        subhead="Sign in to continue."
      />
    );
    expect(screen.getByText("Getnayi")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByText("Sign in to continue.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Discovery" })).toBeInTheDocument();
  });

  it("renders back button when showBack", () => {
    render(<AuthShell title="Create account" showBack />);
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("renders children and footer", () => {
    render(
      <AuthShell title="T" footer={<p>Footer text</p>}>
        <button>Go</button>
      </AuthShell>
    );
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
    expect(screen.getByText("Footer text")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/auth/AuthShell.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Write implementation**

`src/components/auth/AuthShell.tsx`:

```tsx
"use client";

import { ChevronLeft } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

type AuthShellProps = {
  eyebrow?: string;
  title: string;
  subhead?: string;
  showBack?: boolean;
  onBack?: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export function AuthShell({
  eyebrow,
  title,
  subhead,
  showBack,
  onBack,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="flex min-h-[100dvh] flex-col bg-bg">
      <div
        className="flex items-center px-2"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        {showBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
          >
            <ChevronLeft size={24} strokeWidth={2} />
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col px-6">
        <div className="flex h-[240px] items-center justify-center">
          <DiscoveryPath size={240} animate={false} />
        </div>

        <div className="mb-6">
          {eyebrow && (
            <p className="mb-2 text-micro font-semibold uppercase tracking-wider text-ink-3">
              {eyebrow}
            </p>
          )}
          <h1 className="text-display tracking-tight text-ink">{title}</h1>
          {subhead && <p className="mt-2 text-body text-ink-2">{subhead}</p>}
        </div>

        {children}

        {footer && (
          <div className="mt-auto pt-6 pb-[calc(32px+env(safe-area-inset-bottom))] text-center">
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/auth/AuthShell.test.tsx`
Expected: PASS. (DiscoveryPath already has `role="img"` + `aria-label="Discovery"` — verified in `DiscoveryPath.test.tsx`.)

- [ ] **Step 5: Adopt in login**

`src/app/(auth)/login/page.tsx`: replace the `<main>…</main>` wrapper (lines 96-207) structure:
- Keep all form/field/button logic and the local `Field`, `GoogleIcon` helpers.
- Remove the local `<header>` (lines 98-110) — AuthShell renders the row; login keeps `showBack={false}` (entry page, per spec).
- Wrap: `<AuthShell title="Welcome back" subhead="Sign in to save videos, follow creators, and shop." footer={…}>` with the existing form + OR divider + Google/guest buttons as children, and the "New to Getnayi? Create an account" paragraph as `footer`.
- Remove now-unused `ArrowLeft` import; keep `back` helper? It becomes unused — remove it.

- [ ] **Step 6: Adopt in signup**

`src/app/(auth)/signup/page.tsx`: `CreateAccount` and `ForgotPassword` (in-file modes) each render `<AuthShell …>` with `showBack` (back = mode switch or `router.back()` per existing behavior). Preserve ALL existing validation/field markup.

- [ ] **Step 7: Adopt in forgot-password + reset-password**

- `forgot-password/page.tsx`: wrap in AuthShell, `showBack`, title "Reset password", keep the existing form + submit.
- `reset-password/page.tsx`: wrap in AuthShell, `showBack={false}`, keep the existing checklist markup — verify checklist colors are `ink-2 → ink` (NOT orange, NOT green except full success state). Read the file and adjust any `text-accent`/`text-green-*` to `text-ink` per spec §3.

- [ ] **Step 8: Run tests + typecheck + lint**

Run: `npx vitest run; npm run typecheck; npm run lint`
Expected: green.

- [ ] **Step 9: Commit**

```bash
git add src/components/auth src/app/\(auth\)/login src/app/\(auth\)/signup src/app/\(auth\)/forgot-password src/app/\(auth\)/reset-password
git commit -m "feat(auth): AuthShell with DiscoveryPath brand zone"
```

---

### Task 5: DiscoveryPath progress prop + onboarding + upload variant

**Files:**
- Modify: `src/components/illustrations/DiscoveryPath.tsx`
- Modify: `src/components/illustrations/DiscoveryPath.test.tsx`
- Modify: `src/app/(auth)/onboarding/page.tsx`
- Modify: `src/app/(main)/upload/page.tsx` (empty state — full upload work in Task 11; only the illustration swap here if cheap, otherwise defer entirely to Task 11 — DEFER to Task 11 to keep this task atomic)

**Interfaces:**
- Consumes: existing `DiscoveryPath` API.
- Produces: `DiscoveryPath({ size?, animate?, progress?, variant?, className? })`:
  - `progress?: number` (0..1) — travel dot sits at the path point at that fraction; disables the animated dot when set (position transition only).
  - `variant?: "path" | "upload"` — `"upload"` is a shorter, lower curve (S-curve 50% width).

- [ ] **Step 1: Add failing tests**

Append to `DiscoveryPath.test.tsx`:

```tsx
it("renders static dot at progress point when progress set", () => {
  const { container } = render(<DiscoveryPath size={120} animate={false} progress={0.5} />);
  const dot = container.querySelector("circle[data-progress-dot]");
  expect(dot).toBeInTheDocument();
  expect(dot!.getAttribute("cx")).not.toBe("20");
});

it("hides animated dot when progress set", () => {
  const { container } = render(<DiscoveryPath size={120} animate progress={0.25} />);
  expect(container.querySelector("animateMotion")).not.toBeInTheDocument();
});

it("upload variant uses different path", () => {
  const { container } = render(<DiscoveryPath size={120} variant="upload" animate={false} />);
  expect(container.querySelector("path[data-path]")!.getAttribute("d")).not.toContain("100 22");
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/components/illustrations/DiscoveryPath.test.tsx`
Expected: FAIL (props don't exist).

- [ ] **Step 3: Implement**

`DiscoveryPath.tsx` — cubic bezier point at `t` for the main path `M20 95 C 38 78, 52 68, 60 60 S 82 38, 100 22` (S-command mirrors previous control point; compute both cubics; export pure helper):

```tsx
export function pointOnPath(t: number): { x: number; y: number } {
  const p0 = { x: 20, y: 95 };
  const c1 = { x: 38, y: 78 };
  const c2 = { x: 68, y: 58 };   // effective mirrored control: (2*52-38? use C continuation) — see note
  const p3 = { x: 100, y: 22 };
  // standard cubic formula with (c1, c2) for the first segment; for t in the S-mirror, use mirrored controls
  const u = 1 - t;
  const x = u*u*u*p0.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*p3.x;
  const y = u*u*u*p0.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*p3.y;
  return { x, y };
}
```

NOTE: The path is `M20 95 C 38 78, 52 68, 60 60 S 82 38, 100 22`. `C 38 78, 52 68, 60 60` = control1(38,78), control2(52,68), end(60,60). Then `S 82 38, 100 22` = control2 = mirror of previous control2 about the S start: control1_s = (2*60-52, 2*60-68) = (68,52), control2_s = (82,38), end = (100,22). For a smooth approximation, sample the SINGLE cubic with p0(20,95), c1(38,78), c2(82,38), p3(100,22) — visually close enough for a 10px dot. Use those four points; add a comment-free implementation.

```tsx
type DiscoveryPathProps = {
  size?: number;
  animate?: boolean;
  progress?: number;
  variant?: "path" | "upload";
  className?: string;
};

export function DiscoveryPath({
  size = 120,
  animate = true,
  progress,
  variant = "path",
  className,
}: DiscoveryPathProps) {
  const d = variant === "upload"
    ? "M20 60 C 34 50, 46 46, 54 40 S 76 26, 92 18"
    : "M20 95 C 38 78, 52 68, 60 60 S 82 38, 100 22";
  const base = d; // secondary line same geometry
  const dot =
    progress != null
      ? (() => {
          const { x, y } = pointOnPath(progress);
          return { x, y };
        })()
      : null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-label="Discovery"
      className={className}
    >
      <path
        data-path
        d={base}
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
        strokeLinecap="round"
        className="text-ink-3"
      />
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        className="text-accent"
      />
      <circle cx="20" cy={variant === "upload" ? 60 : 95} r="5" fill="currentColor" className="text-accent" />
      {dot && !animate ? (
        <circle
          data-progress-dot
          cx={dot.x}
          cy={dot.y}
          r="4"
          fill="currentColor"
          className="text-ink transition-all duration-state ease-calm"
        />
      ) : null}
      {animate && progress == null && (
        <circle r="4" fill="currentColor" className="text-ink">
          <animateMotion dur="2.4s" repeatCount="indefinite" path={d} />
        </circle>
      )}
    </svg>
  );
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/components/illustrations/DiscoveryPath.test.tsx`
Expected: PASS (4 old + 3 new).

- [ ] **Step 5: Onboarding brand zone**

`onboarding/page.tsx`: replace the `h-[52dvh]` Unsplash image block (lines 54-69) with a 240px centered brand zone:

```tsx
<div className="flex h-[240px] items-center justify-center">
  <DiscoveryPath size={240} animate={false} progress={step / (slides.length - 1)} />
</div>
```

Keep the Skip button (repositioned to the top row with safe-area padding), keep the 3 slides' icon/title/body, keep the dots row + Button + `mt-auto` footer. Spec's "4-step form onboarding" (username/avatar/interests) is NOT built here — it is profile-setup and belongs to S3; the existing 3-slide pre-auth flow is preserved per governing rule 8. Import `DiscoveryPath`; drop unused `art` from slides array and the `img` markup.

- [ ] **Step 6: Run tests + typecheck + lint**

Run: `npx vitest run; npm run typecheck; npm run lint`
Expected: green.

- [ ] **Step 7: Commit**

```bash
git add src/components/illustrations/DiscoveryPath.tsx src/components/illustrations/DiscoveryPath.test.tsx src/app/\(auth\)/onboarding
git commit -m "feat(illustrations): progress + upload variants, onboarding brand zone"
```

---

### Task 6: Skeleton token pass + presets

**Files:**
- Modify: `src/app/globals.css` (`.skeleton` gradient + reduced-motion static)
- Modify: `src/components/ui/Skeleton.tsx` (add presets)
- Create: `src/components/ui/Skeleton.test.tsx`

**Interfaces:**
- Consumes: tokens `surface-2` (#18191F), `surface-3` (#20242B).
- Produces: `FeedSkeleton` (refined), `DiscoverGridSkeleton` (refined), `SavedGridSkeleton`, `SearchRowsSkeleton`, `ActivityRowsSkeleton`, `ProfileSkeleton`, `SettingsListSkeleton` — consumed by Task 7.

- [ ] **Step 1: Write failing tests**

`src/components/ui/Skeleton.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import {
  Skeleton, SavedGridSkeleton, SearchRowsSkeleton, ActivityRowsSkeleton,
  ProfileSkeleton, SettingsListSkeleton,
} from "./Skeleton";

describe("Skeleton presets", () => {
  it("Skeleton renders aria-hidden block", () => {
    const { container } = render(<Skeleton width="10px" height="10px" rounded="full" />);
    expect(container.querySelector(".skeleton")).toBeInTheDocument();
    expect(container.querySelector(".skeleton")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("SavedGridSkeleton renders 6 cards", () => {
    const { container } = render(<SavedGridSkeleton />);
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(12);
  });

  it("SearchRowsSkeleton renders 8 rows", () => {
    const { container } = render(<SearchRowsSkeleton />);
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(24);
  });

  it("ActivityRowsSkeleton renders 8 rows", () => {
    const { container } = render(<ActivityRowsSkeleton />);
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(16);
  });

  it("ProfileSkeleton renders avatar, stats, grid", () => {
    const { container } = render(<ProfileSkeleton />);
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(12);
  });

  it("SettingsListSkeleton renders 3 groups", () => {
    const { container } = render(<SettingsListSkeleton />);
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(12);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/components/ui/Skeleton.test.tsx`
Expected: FAIL — 4 new presets undefined.

- [ ] **Step 3: Token pass on globals.css**

Replace the `.skeleton` block in `src/app/globals.css`:

```css
.skeleton {
  background: linear-gradient(90deg, #18191F 0%, #18191F 40%, #20242B 50%, #18191F 60%, #18191F 100%);
  background-size: 400px 100%;
  animation: shimmer 1.5s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
  .skeleton {
    animation: none;
    background: #18191F;
  }
}
```

(Verify `@keyframes shimmer` still exists above; keep it.)

- [ ] **Step 4: Implement presets**

Append to `Skeleton.tsx` (keep existing exports; refine `FeedSkeleton`/`DiscoverGridSkeleton` only where tokens change — they already use `.skeleton` class so the CSS pass covers them; leave markup):

```tsx
export function SavedGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 px-4 pt-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="aspect-[9/14] rounded-rmd bg-surface-2">
          <Skeleton className="h-[140px] w-full" rounded="rmd" />
          <div className="space-y-1.5 p-2">
            <Skeleton width="80%" height="12px" />
            <Skeleton width="50%" height="10px" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SearchRowsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-2 px-4 pt-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-[72px] items-center gap-3">
          <Skeleton width="48px" height="48px" rounded="rsm" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="60%" height="14px" />
            <Skeleton width="40%" height="11px" />
          </div>
          <Skeleton width="64px" height="28px" rounded="full" />
        </div>
      ))}
    </div>
  );
}

export function ActivityRowsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-2 px-4 pt-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-[64px] items-center gap-3">
          <Skeleton width="40px" height="40px" rounded="full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="70%" height="13px" />
            <Skeleton width="45%" height="11px" />
          </div>
          <Skeleton width="40px" height="40px" rounded="rsm" />
        </div>
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="px-4 pt-6">
      <div className="flex flex-col items-center">
        <Skeleton width="80px" height="80px" rounded="full" />
        <Skeleton width="140px" height="16px" className="mt-3" />
        <Skeleton width="100px" height="12px" className="mt-1.5" />
        <Skeleton width="220px" height="12px" className="mt-3" />
        <Skeleton width="180px" height="12px" className="mt-1.5" />
      </div>
      <div className="mt-5 flex justify-center gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <Skeleton width="36px" height="16px" />
            <Skeleton width="48px" height="11px" />
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-center">
        <Skeleton width="64px" height="32px" rounded="full" />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-0.5">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[3/4]" rounded="rsm" />
        ))}
      </div>
    </div>
  );
}

export function SettingsListSkeleton() {
  return (
    <div className="space-y-4 px-4 pt-3">
      {[0, 1, 2].map((g) => (
        <div key={g} className="rounded-rmd bg-surface-2 p-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-[56px] items-center gap-3 px-2">
              <Skeleton width="40px" height="40px" rounded="rsm" />
              <Skeleton width="40%" height="14px" className="flex-1" />
              <Skeleton width="16px" height="16px" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/components/ui/Skeleton.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css src/components/ui/Skeleton.tsx src/components/ui/Skeleton.test.tsx
git commit -m "feat(ui): skeleton token pass + surface presets"
```

---

### Task 7: Skeleton adoption on S2 surfaces

**Files:**
- Modify: `src/app/(main)/discover/DiscoverClient.tsx`, `src/app/(main)/search/page.tsx`, `src/app/(main)/profile/ProfileClient.tsx`, `src/app/(main)/activity/ActivityClient.tsx`, `src/app/(main)/saved/page.tsx`, `src/app/(main)/settings/page.tsx`

**Interfaces:**
- Consumes: presets from Task 6 (`DiscoverGridSkeleton`, `SearchRowsSkeleton`, `ActivityRowsSkeleton`, `ProfileSkeleton`, `SettingsListSkeleton`).
- Produces: none (adoption only). Replaces hand-rolled `animate-pulse`/loading blocks on these pages.

- [ ] **Step 1: Find current loading states**

Grep each file for `animate-pulse`, `LoadingState`, `loading` render branches. Read each page's loading branch.

- [ ] **Step 2: Swap to presets**

Replace hand-rolled skeletons with the named preset (same conditional branch, same container classes where the page already wraps content, e.g. `pt-4`):
- discover → `<DiscoverGridSkeleton />` (exists already; verify it's used — if the page uses `LoadingState` with skeleton variant, keep the primitive but pass the preset as a child where the page renders its own grid).
- search → `<SearchRowsSkeleton />`.
- profile → `<ProfileSkeleton />`.
- activity → `<ActivityRowsSkeleton />`.
- saved → `<SavedGridSkeleton />`.
- settings → `<SettingsListSkeleton />`.

If a page uses `LoadingState` with `variant="skeleton"` (check `src/components/states/`), keep the primitive and pass the preset as `children`.

- [ ] **Step 3: Run tests + typecheck + lint**

Run: `npx vitest run; npm run typecheck; npm run lint`
Expected: green.

- [ ] **Step 4: Commit**

```bash
git add src/app/\(main\)/discover src/app/\(main\)/search src/app/\(main\)/profile src/app/\(main\)/activity src/app/\(main\)/saved src/app/\(main\)/settings
git commit -m "feat(surfaces): adopt skeleton presets"
```

---

### Task 8: Sheet harden (handle token, drag-to-dismiss, backdrop z-index, reduced-motion)

**Files:**
- Modify: `src/components/ui/Sheet.tsx`
- Modify: `src/components/ui/Sheet.test.tsx`

**Interfaces:**
- Consumes: existing `Sheet({ open, onOpenChange, showHandle, children })`.
- Produces: unchanged API + behavior additions:
  - backdrop z-index `z-sheet` (was `z-overlay`) so it covers BottomNav (nav=40, sheet=50).
  - handle `bg-surface-3` 40×4px (was `h-1 w-9 bg-surface-2`).
  - drag-to-dismiss: pointer-down on handle → translate panel by pointer delta; release beyond 96px or with velocity → `onOpenChange(false)`.
  - `prefers-reduced-motion` → fade-only (skip drag; keep backdrop/close paths).

- [ ] **Step 1: Add failing tests**

Append to `Sheet.test.tsx`:

```tsx
it("backdrop uses z-sheet so it covers nav", () => {
  render(<Sheet open onOpenChange={() => {}}><div>Body</div></Sheet>);
  const backdrop = document.querySelector(".fixed.inset-0");
  expect(backdrop?.className).toContain("z-sheet");
});

it("handle is surface-3 40x4", () => {
  render(<Sheet open onOpenChange={() => {}}><div>Body</div></Sheet>);
  const handle = document.querySelector("[data-handle]");
  expect(handle?.className).toContain("bg-surface-3");
});

it("drag on handle beyond threshold closes", () => {
  const onOpenChange = vi.fn();
  render(<Sheet open onOpenChange={onOpenChange}><div>Body</div></Sheet>);
  const handle = document.querySelector("[data-handle]")!;
  fireEvent.pointerDown(handle, { clientY: 0 });
  fireEvent.pointerMove(handle, { clientY: 140 });
  fireEvent.pointerUp(handle, { clientY: 140 });
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/components/ui/Sheet.test.tsx`
Expected: FAIL (backdrop z-overlay, handle mismatch, no drag).

- [ ] **Step 3: Implement**

`Sheet.tsx` changes (keep Radix Root + existing structure):

```tsx
"use client";

import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";

type SheetProps = React.ComponentPropsWithoutRef<typeof SheetPrimitive.Root> & {
  showHandle?: boolean;
};

const Sheet = React.forwardRef<HTMLDivElement, SheetProps>(
  ({ open, onOpenChange, showHandle = true, children, ...props }, ref) => {
    const [dragY, setDragY] = React.useState(0);
    const dragStartRef = React.useRef<number | null>(null);
    const panelRef = React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
      if (!open) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") onOpenChange?.(false);
      };
      window.addEventListener("keydown", onKey);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        window.removeEventListener("keydown", onKey);
        document.body.style.overflow = prevOverflow;
      };
    }, [open, onOpenChange]);

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const onHandlePointerDown = (e: React.PointerEvent) => {
      if (reducedMotion) return;
      dragStartRef.current = e.clientY;
      setDragY(0);
    };

    const onHandlePointerMove = (e: React.PointerEvent) => {
      if (dragStartRef.current == null) return;
      const dy = e.clientY - dragStartRef.current;
      setDragY(Math.max(0, dy));
    };

    const onHandlePointerUp = () => {
      if (dragStartRef.current == null) return;
      const ended = dragY > 96;
      dragStartRef.current = null;
      setDragY(0);
      if (ended) onOpenChange?.(false);
    };

    return (
      <SheetPrimitive.Root open={open} onOpenChange={onOpenChange} {...props}>
        {open ? (
          <SheetPrimitive.Portal>
            <div
              className="fixed inset-0 z-sheet bg-black/60 animate-fade-in"
              onClick={() => onOpenChange?.(false)}
              aria-hidden
            />
            <div
              ref={(node) => {
                panelRef.current = node;
                if (typeof ref === "function") ref(node);
                else if (ref) ref.current = node;
              }}
              className="fixed inset-x-0 bottom-0 z-sheet flex max-h-[85dvh] flex-col overflow-y-auto no-scrollbar rounded-t-rlg border-t border-line bg-surface shadow-sheet animate-slide-up pb-[env(safe-area-inset-bottom)]"
              style={{ transform: dragY > 0 ? `translateY(${dragY}px)` : undefined }}
            >
              {showHandle && (
                <div
                  data-handle
                  onPointerDown={onHandlePointerDown}
                  onPointerMove={onHandlePointerMove}
                  onPointerUp={onHandlePointerUp}
                  onPointerLeave={onHandlePointerUp}
                  className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 cursor-grab touch-none rounded-full bg-surface-3"
                  aria-hidden
                />
              )}
              {children}
            </div>
          </SheetPrimitive.Portal>
        ) : null}
      </SheetPrimitive.Root>
    );
  }
);
Sheet.displayName = SheetPrimitive.Root.displayName;

export { Sheet };
```

NOTE: `animate-slide-up` is a transform keyframe; combining it with an inline `transform` during drag conflicts — when `dragY > 0`, add `!animate-slide-up` class override via `cn()` (import `@/utils/cn`) so the drag transform wins:

```tsx
className={cn(
  "fixed inset-x-0 bottom-0 z-sheet flex max-h-[85dvh] flex-col overflow-y-auto no-scrollbar rounded-t-rlg border-t border-line bg-surface shadow-sheet pb-[env(safe-area-inset-bottom)]",
  dragY > 0 ? "" : "animate-slide-up"
)}
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/components/ui/Sheet.test.tsx`
Expected: PASS (3 old + 3 new).

- [ ] **Step 5: Typecheck + lint + full suite**

Run: `npx vitest run; npm run typecheck; npm run lint`
Expected: green.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/Sheet.tsx src/components/ui/Sheet.test.tsx
git commit -m "fix(ui): harden Sheet — handle token, drag-to-dismiss, backdrop z-index"
```

---

### Task 9: Carousel primitive

**Files:**
- Create: `src/components/ui/Carousel.tsx`
- Create: `src/components/ui/Carousel.test.tsx`

**Interfaces:**
- Consumes: tokens, `cn`.
- Produces: `Carousel({ items, renderItem, ariaLabel, className })` — generic native-scroll snap scroller:

```tsx
type CarouselProps<T> = {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  ariaLabel: string;
  className?: string;
};
```

Consumed by Task 10 (product rail). Also used by onboarding? No — onboarding uses progress prop. Feed rail only.

- [ ] **Step 1: Write failing test**

`src/components/ui/Carousel.test.tsx`:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { Carousel } from "./Carousel";

describe("Carousel Component", () => {
  const items = ["a", "b", "c"];

  it("renders all items via renderItem", () => {
    render(
      <Carousel items={items} ariaLabel="Products" renderItem={(it) => <span key={it}>{it}</span>} />
    );
    expect(screen.getByText("a")).toBeInTheDocument();
    expect(screen.getByText("c")).toBeInTheDocument();
  });

  it("applies scroll-snap classes and list semantics", () => {
    const { container } = render(
      <Carousel items={items} ariaLabel="Products" renderItem={(it) => <span key={it}>{it}</span>} />
    );
    const scroller = container.querySelector("[data-testid='carousel-scroller']")!;
    expect(scroller.className).toContain("snap-x");
    expect(scroller.className).toContain("snap-mandatory");
    expect(scroller.getAttribute("role")).toBe("list");
    expect(screen.getByLabelText("Products")).toBeInTheDocument();
  });

  it("keyboard arrows scroll one card", () => {
    const scroller = document.createElement("div");
    scroller.scrollBy = vi.fn();
    const scrollBySpy = vi.spyOn(HTMLElement.prototype, "scrollBy").mockImplementation(() => {});
    render(
      <Carousel items={items} ariaLabel="Products" renderItem={(it) => <span key={it}>{it}</span>} />
    );
    fireEvent.keyDown(screen.getByRole("list"), { key: "ArrowRight" });
    expect(scrollBySpy).toHaveBeenCalled();
    scrollBySpy.mockRestore();
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/components/ui/Carousel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**

`src/components/ui/Carousel.tsx`:

```tsx
"use client";

import * as React from "react";
import { cn } from "@/utils/cn";

type CarouselProps<T> = {
  items: T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  ariaLabel: string;
  className?: string;
};

export function Carousel<T>({ items, renderItem, ariaLabel, className }: CarouselProps<T>) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = scrollerRef.current;
    if (!el) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (e.key === "ArrowRight") {
      el.scrollBy({ left: el.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" });
    } else if (e.key === "ArrowLeft") {
      el.scrollBy({ left: -el.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" });
    }
  };

  return (
    <div
      ref={scrollerRef}
      data-testid="carousel-scroller"
      role="list"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={cn(
        "no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4",
        className
      )}
    >
      {items.map((item, i) => (
        <div key={i} role="listitem" className="shrink-0 snap-start">
          {renderItem(item, i)}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify pass**

Run: `npx vitest run src/components/ui/Carousel.test.tsx`
Expected: PASS. If `scrollBy` is undefined in happy-dom, keep the `scrollBySpy` mock approach in the test (Step 1 already mocks it).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/Carousel.tsx src/components/ui/Carousel.test.tsx
git commit -m "feat(ui): add Carousel snap scroller"
```

---

### Task 10: Product rail (multi-product dock) on feed

**Files:**
- Modify: `src/features/feed/ProductDock.tsx` (convert to rail)
- Modify: `src/features/feed/FeedUI.tsx` (render all products)
- Create: `src/features/feed/ProductDock.test.tsx`

**Interfaces:**
- Consumes: `Carousel` (Task 9), `useFeedAuth` from `@/providers/feed-context`, tokens `.glass`.
- Produces: `ProductRail({ products: { title, price, imageUrl, url }[] })` (keep `ProductDock` name for the file export? — rename export to `ProductRail` and update FeedUI import).

- [ ] **Step 1: Write failing test**

`src/features/feed/ProductDock.test.tsx` (mock the auth hook):

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProductRail } from "./ProductDock";

vi.mock("@/providers/feed-context", () => ({
  useFeedAuth: () => ({ authState: "AUTHENTICATED" }),
}));

const products = [
  { title: "CeraVe Cleanser", price: 899, imageUrl: "https://img/x.jpg", url: "https://brand.com/x" },
  { title: "Sunscreen SPF50", price: 499, imageUrl: "https://img/y.jpg", url: "https://brand.com/y" },
];

describe("ProductRail", () => {
  it("renders all products as buttons", () => {
    render(<ProductRail products={products} />);
    expect(screen.getByRole("button", { name: /CeraVe Cleanser/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sunscreen SPF50/ })).toBeInTheDocument();
  });

  it("renders prices", () => {
    render(<ProductRail products={products} />);
    expect(screen.getByText("₹899")).toBeInTheDocument();
  });

  it("renders nothing when empty", () => {
    const { container } = render(<ProductRail products={[]} />);
    expect(container.querySelector("[data-testid='product-rail']")).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/features/feed/ProductDock.test.tsx`
Expected: FAIL (`ProductRail` undefined).

- [ ] **Step 3: Implement rail**

Rewrite `ProductDock.tsx` (keep `"use client"`, `useRouter`, `useFeedAuth`):

```tsx
"use client";

import { useRouter } from "next/navigation";
import { Carousel } from "@/components/ui/Carousel";

type Product = {
  title: string;
  price: number;
  imageUrl: string;
  url: string;
};

export function ProductRail({ products }: { products: Product[] }) {
  const router = useRouter();
  const { authState } = useFeedAuth();

  if (products.length === 0) return null;

  const openProduct = (product: Product) => {
    if (authState !== "AUTHENTICATED") {
      const redirect = encodeURIComponent(`/feed?product=${encodeURIComponent(product.url)}`);
      router.push(`/login?redirect=${redirect}`);
      return;
    }
    window.open(product.url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="absolute bottom-[140px] left-0 right-0 z-chrome" data-testid="product-rail">
      <Carousel
        items={products}
        ariaLabel="Products on this video"
        renderItem={(product) => (
          <button
            type="button"
            onClick={() => openProduct(product)}
            aria-label={`Open ${product.title}`}
            className="glass flex h-16 w-[200px] items-center gap-2.5 rounded-rmd px-2 py-1 text-left transition-colors duration-state ease-calm hover:brightness-125"
          >
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-caption text-white">{product.title}</span>
              <span className="block text-caption font-bold text-white tabular-nums">
                ₹{product.price}
              </span>
            </span>
          </button>
        )}
      />
    </div>
  );
}
```

- [ ] **Step 4: Update FeedUI**

In `FeedUI.tsx`: change the import to `ProductRail`, and replace lines 155-164 (the `video.products[0] && <ProductDock …/>` block) with:

```tsx
<ProductRail
  products={video.products.map((p) => ({
    title: p.title,
    price: parseFloat(p.price) || 0,
    imageUrl: p.imageUrl,
    url: p.url,
  }))}
/>
```

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/features/feed/ProductDock.test.tsx`
Expected: PASS.

- [ ] **Step 6: Typecheck + lint + full suite**

Run: `npx vitest run; npm run typecheck; npm run lint`
Expected: green (feed spec still passes).

- [ ] **Step 7: Commit**

```bash
git add src/features/feed/ProductDock.tsx src/features/feed/FeedUI.tsx src/features/feed/ProductDock.test.tsx
git commit -m "feat(feed): multi-product rail with Carousel"
```

---

### Task 11: Upload page — TopBar + illustration empty state

**Files:**
- Modify: `src/app/(main)/upload/page.tsx`

**Interfaces:**
- Consumes: `TopBar` (Task 1), `DiscoveryPath` `variant="upload"` (Task 5).

- [ ] **Step 1: Replace upload header**

Replace lines 168-188 (the sticky header with back + discard) with:

```tsx
<TopBar
  title="Upload"
  showBack
  onBack={discard}
  right={
    <button
      type="button"
      onClick={discard}
      aria-label="Discard"
      className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
    >
      <X size={20} strokeWidth={1.75} />
    </button>
  }
/>
```

Add `import { TopBar } from "@/components/ui/TopBar";` and `import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";`; drop unused `ChevronLeft` import if unused elsewhere in the file.

- [ ] **Step 2: Illustration-led video empty state**

Replace the empty-picker `<button>` (lines 230-242) with an illustration-led card (keep the same onClick + hidden input wiring):

```tsx
<button
  type="button"
  onClick={() => videoInputRef.current?.click()}
  className="flex w-full flex-col items-center gap-3 rounded-rmd border border-dashed border-line bg-surface p-6 text-center transition-colors duration-state ease-calm hover:border-line-strong"
>
  <DiscoveryPath size={120} animate={false} variant="upload" />
  <span>
    <span className="block text-label font-semibold text-ink">Choose your video</span>
    <span className="mt-1 block text-micro text-ink-3">
      MP4 or MOV, up to a few minutes
    </span>
  </span>
</button>
```

Remove the now-unused `VideoIcon` from imports if no longer referenced (it is used in the "Replace video" pill — check first; keep if used).

- [ ] **Step 3: Run tests + typecheck + lint**

Run: `npx vitest run; npm run typecheck; npm run lint`
Expected: green.

- [ ] **Step 4: Commit**

```bash
git add src/app/\(main\)/upload/page.tsx
git commit -m "feat(upload): TopBar + illustration-led picker empty state"
```

---

### Task 12: Final verification gate (S1-equivalent)

**Files:** none (verification only).

- [ ] **Step 1: Full test suite**

Run: `npx vitest run`
Expected: all tests pass (56 baseline + new: 7 TopBar, 3 AuthShell, 3 DiscoveryPath additions, 6 Skeleton, 3 Sheet additions, 3 Carousel, 3 ProductRail ≈ 84).

- [ ] **Step 2: Typecheck + lint**

Run: `npm run typecheck; npm run lint`
Expected: clean.

- [ ] **Step 3: Production build (OneDrive-safe temp copy)**

```powershell
$tmp = "C:\Users\venug\AppData\Local\Temp\opencode\buildcheck-s2"
Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
Copy-Item -LiteralPath "C:\Users\venug\OneDrive\Desktop\SHRISTY" -Destination $tmp -Recurse -Exclude ".next","node_modules",".git","apps\admin\node_modules","apps\admin\.next"
# (then in a second command, run npm install --omit=dev? No — run with existing node_modules copied or npm ci)
```

Proven approach from S1: copy repo (excluding `.next`, `node_modules`, `.git`) to the temp dir, run `npm ci` there, then `npm run build`. Admin is untouched — main build is the gate.

- [ ] **Step 4: Browser spot-check (dev server :3000)**

Run `npm run dev` and verify: settings/activity/saved/profile/discover/search/upload headers render via TopBar; login/signup/forgot/reset show the DiscoveryPath brand zone; onboarding shows progress dot advancing; upload picker shows illustration; a feed post with multiple products shows the rail (use seed data with a 2-product video if available; else verify single-product behavior unchanged); Sheet still opens/closes with drag-to-dismiss; reduced-motion emulation shows static skeletons; light-mode emulation doesn't break contrast.

- [ ] **Step 5: Visual QA checklist**

- [ ] No legacy hand-rolled headers remain on touched pages.
- [ ] No orange on focus rings/progress dots/checklists.
- [ ] No translucent fills on chrome (glass only over video).
- [ ] 44px tap targets for back/close/actions.

- [ ] **Step 6: Commit any fixes + final gate**

Run: `npx vitest run; npm run typecheck; npm run lint` — all green, then:

```bash
git status
git add -A
git commit -m "chore(s2): final verification fixes"
```

- [ ] **Step 7: Update S2 spec status**

In `docs/superpowers/specs/2026-08-13-getnayi-s2-structural-surfaces-design.md`, set `Status: Approved (direction); pending final read-through` → `Status: Implemented`. Commit.

---

## Execution Handoff

Plan complete. Two execution options:

1. **Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks.
2. **Inline Execution** — I execute tasks in this session with checkpoints.

**Which approach?**
