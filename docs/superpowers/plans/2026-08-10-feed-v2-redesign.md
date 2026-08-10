# Feed V2 Redesign — Implementation Plan

**Date:** 2026-08-10  
**Spec:** `docs/superpowers/specs/2026-08-10-feed-v2-redesign.md`  
**Status:** Ready for execution  

---

## Summary

6 tasks, each independently committable. Tasks 1–2 are foundation (new components). Task 3 is the big refactor. Tasks 4–5 wire everything together. Task 6 is cleanup + verify.

**No backend changes. No hook changes. No type changes. Pure UI.**

---

## Pre-flight (already done)

- [x] ShareSheet already has Report button (lines 179–189 of `ShareSheet.tsx`) — **no change needed**
- [x] `ease-settle` does NOT exist in `spacing.ts` — use `ease-calm` for sheet exit, `ease-spring` for sheet enter
- [x] `duration-sheet` = 300ms, `duration-sheetOut` = 200ms, `duration-micro` = 90ms, `duration-state` = 150ms
- [x] Sheet component (`@/components/ui/Sheet`) uses Radix Dialog Portal — renders at document root, will NOT remount VideoCard
- [x] VideoCard's iframe is keyed on `active && post.embedUrl` — sheet overlays are siblings, won't touch this

---

## Task 1 — Create FloatingTabs Component

**File:** `src/features/feed/components/FloatingTabs.tsx` (NEW)  
**Commits:** 1  
**Depends on:** nothing  

### What

Replace `FeedTabs.tsx` (130 lines of header bar + categories + Live + logo + back button) with a minimal floating tab component.

### Code

```tsx
"use client";

import { cn } from "@/utils/cn";

type FeedMode = "following" | "foryou";

type FloatingTabsProps = {
  mode: FeedMode;
  onModeChange: (mode: FeedMode) => void;
};

export function FloatingTabs({ mode, onModeChange }: FloatingTabsProps) {
  return (
    <div
      className="fixed inset-x-0 top-0 z-30 flex justify-center"
      style={{ paddingTop: "calc(12px + env(safe-area-inset-top))" }}
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onModeChange("following")}
          className={cn(
            "text-label transition-colors duration-state ease-calm",
            mode === "following" ? "font-semibold text-ink" : "text-ink-3"
          )}
        >
          Following
        </button>
        <span className="text-ink-3" aria-hidden>·</span>
        <button
          type="button"
          onClick={() => onModeChange("foryou")}
          className={cn(
            "text-label transition-colors duration-state ease-calm",
            mode === "foryou" ? "font-semibold text-ink" : "text-ink-3"
          )}
        >
          For You
        </button>
      </div>
    </div>
  );
}
```

### Spec compliance

- `fixed top-0 inset-x-0 z-30 flex justify-center` ✓
- `pt-[calc(12px+env(safe-area-inset-top))]` ✓
- Active = `text-ink font-semibold`, Inactive = `text-ink-3` ✓
- Separator = `·` in `text-ink-3` ✓
- No background — relies on `.scrim-top` ✓
- Removed: logo, back, Live, More, categories ✓
- Props: `mode`, `onModeChange` only ✓

---

## Task 2 — Create ContentSheet Component

**File:** `src/features/feed/components/ContentSheet.tsx` (NEW)  
**Commits:** 1  
**Depends on:** nothing  

### What

Bottom sheet with two states: peek (~20% viewport) and expanded (~40% viewport). Uses CSS transforms for GPU-composited animation. Does NOT use the existing Sheet component (which is a Radix Dialog Portal — we need a lighter overlay that doesn't lock scroll).

### Design decisions

- **NOT using `@/components/ui/Sheet`** — that component sets `body.overflow = hidden` which would break the snap-scroll feed. ContentSheet is a local overlay within VideoCard.
- Uses `translateY(100%)` → `translateY(0)` for enter, reverse for exit.
- Backdrop is a semi-transparent click-catcher that closes the sheet.
- `will-change: transform` for GPU compositing.
- Peek height = `22dvh`, expanded height = `40dvh`.

### Code

```tsx
"use client";

import { useEffect, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import type { VideoPost } from "@/types";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { cn } from "@/utils/cn";

type ContentSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: VideoPost;
  onProductTap: () => void;
};

export function ContentSheet({ open, onOpenChange, post, onProductTap }: ContentSheetProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!open) setExpanded(false);
  }, [open]);

  return (
    <div
      className={cn(
        "fixed inset-0 z-40 transition-opacity duration-state ease-calm",
        open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      )}
      aria-hidden={!open}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={() => onOpenChange(false)}
      />

      {/* Sheet */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex flex-col rounded-t-rlg border-t border-line bg-surface shadow-sheet",
          "transition-transform will-change-transform"
        )}
        style={{
          height: expanded ? "40dvh" : "22dvh",
          transform: open ? "translateY(0)" : "translateY(100%)",
          transitionDuration: open ? "300ms" : "200ms",
          transitionTimingFunction: open
            ? "cubic-bezier(0.32,0.72,0,1)"
            : "cubic-bezier(0.2,0.8,0.2,1)",
        }}
      >
        {/* Drag handle */}
        <button
          type="button"
          onClick={() => (expanded ? setExpanded(false) : onOpenChange(false))}
          className="mx-auto mt-2.5 mb-1 h-1 w-9 shrink-0 rounded-full bg-surface-2"
          aria-label="Close content"
        />

        {/* Close button */}
        <button
          type="button"
          aria-label="Close"
          onClick={() => onOpenChange(false)}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink"
        >
          <X size={16} strokeWidth={1.75} />
        </button>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
          {/* Creator row */}
          <div className="flex items-center gap-3 pb-3">
            <Avatar src={post.creator.avatarUrl} alt={post.creator.displayName} size={44} />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="truncate text-headline text-ink">{post.creator.displayName}</span>
                {post.creator.verified && <VerifiedBadge size={14} />}
              </div>
              <span className="text-caption text-ink-3">
                @{post.creator.id} · <span className="tabular-nums">{post.creator.followers}</span> followers
              </span>
            </div>
          </div>

          {/* Caption */}
          <p className={cn(
            "text-body leading-snug text-ink-2",
            expanded ? "" : "line-clamp-2"
          )}>
            {post.caption}
          </p>

          {/* Expanded-only: product summary + CTA */}
          {expanded && (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onProductTap();
              }}
              className="mt-3 flex w-full items-center gap-2.5 rounded-rmd bg-surface-2 px-3 py-2.5 text-left transition-colors duration-state ease-calm hover:bg-white/8 active:scale-[0.99]"
            >
              <span className="h-9 w-9 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
                <OptimizedImage src={post.product.imageUrl} alt="" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-label text-ink">{post.product.title}</span>
                <span className="text-caption font-bold text-ink tabular-nums">₹{post.product.price}</span>
              </div>
              <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-ink-2" />
            </button>
          )}

          {/* Expand affordance */}
          {!expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="mt-2 text-caption text-ink-3 transition-colors duration-state ease-calm hover:text-ink"
            >
              Tap to expand
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
```

### Spec compliance

- Peek ~22% ✓, expanded ~40% ✓
- Drag handle 4px×36px → 1×36 (h-1 w-9) ✓
- Creator avatar 44px ✓
- Full caption in expanded ✓
- Product summary + VIEW PRODUCT CTA in expanded ✓
- CSS transforms, GPU-composited ✓
- Does NOT lock body scroll ✓
- Sibling overlay, VideoCard not remounted ✓
- 300ms enter / 200ms exit ✓

---

## Task 3 — Refactor VideoCard

**File:** `src/features/feed/components/VideoCard.tsx` (MAJOR REFACTOR)  
**Commits:** 1  
**Depends on:** Tasks 1, 2  

### What changes

**Remove:**
- `MoreHorizontal` button (lines 85–93)
- `ProgressBar` component + usage (lines 83, 170–176)
- `Music2` music row (lines 134–137)
- `Follow` button + `useFollow` hook (lines 113–130, 40)
- `FeedHints` component + usage (lines 163, 287–307)
- `Flag` / Report from ActionRail (lines 216–223)
- `ProductTag` glass pill (lines 255–285) — replaced by flat ProductDock
- `ChevronUp`, `ChevronDown`, `Music2`, `MoreHorizontal`, `Flag`, `UserPlus`, `Check` imports
- `useFollow` import

**Add:**
- `ContentSheet` import + state (`contentSheetOpen`)
- `ContentDock` — compact creator row + caption preview + expand affordance
- `ProductDock` — flat row `[36px thumb] name price →`
- `ChevronDown` (14px) as expand affordance at end of caption
- `ChevronRight` (16px) in ProductDock

**Modify:**
- `ActionRail`: icons 26px (from 28px), `gap-6` (from `gap-5`), remove Report button, remove `onReport` prop
- Bottom container: `pb-[calc(80px+env(safe-area-inset-bottom))]` (from 76px)
- Action rail position: `absolute right-3 bottom-[calc(140px+env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-6` (standalone, not inside the flex row)

### New VideoCard structure

```
<article> (relative h-full w-full)
  ├── Poster image (absolute inset-0) — unchanged
  ├── iframe (active) — unchanged
  ├── iframe (preload) — unchanged
  ├── .scrim — unchanged
  ├── .scrim-top — unchanged
  │   [ProgressBar REMOVED]
  │   [MoreHorizontal button REMOVED]
  │
  ├── ContentDock (absolute bottom-0 left-0 z-20 p-4 pb-[calc(80px+env(safe-area-inset-bottom))] pr-16)
  │   ├── Creator link (avatar 36px + name + verified)
  │   ├── Caption preview (line-clamp-2, max-w-[280px], with ChevronDown affordance)
  │   └── ProductDock (flat row, tap → onProductTap)
  │
  ├── ActionRail (absolute right-3 bottom-[calc(140px+env(safe-area-inset-bottom))] z-20)
  │   ├── Like (Heart 26px)
  │   ├── Comment (MessageCircle 26px)
  │   ├── Save (Bookmark 26px)
  │   └── Share (Share2 26px)
  │   [Report REMOVED]
  │
  ├── ContentSheet (sibling overlay, z-40)
  ├── ShareSheet (existing, z-50)
  │   [FeedHints REMOVED]
```

### Key details

1. **ActionRail is now positioned independently** — no longer inside the bottom flex container. This decouples it from the content dock layout.

2. **ContentDock replaces the bottom flex container** — single left-aligned column with `pr-16` to avoid rail collision.

3. **ProductDock is inside ContentDock** — directly below caption, flat row, no glass/border/shadow.

4. **ContentSheet trigger** — tapping creator name, caption, or ChevronDown opens ContentSheet.

5. **Video does not reload** — ContentSheet is a `fixed` sibling overlay. The iframe condition (`active && post.embedUrl`) is unaffected.

### Implementation

Full rewrite of VideoCard.tsx. See code block below (will be generated during execution).

---

## Task 4 — Simplify FeedClient

**File:** `src/app/(main)/feed/FeedClient.tsx` (SIMPLIFY)  
**Commits:** 1  
**Depends on:** Task 1  

### What changes

**Remove:**
- `FeedTabs` import → `FloatingTabs` import
- `category` state (line 26) — categories removed entirely
- `shareFor` state (line 27) — header-level share removed
- `openShare` callback (lines 41–45)
- Feed-level `ShareSheet` (lines 117–123) — each VideoCard has its own ShareSheet
- `category` prop from `FeedTabs` usage
- `onMore` prop from `FeedTabs` usage

**Modify:**
- `<FeedTabs mode={mode} onModeChange={handleModeChange} active={category} onChange={setCategory} onMore={openShare} />`  
  → `<FloatingTabs mode={mode} onModeChange={handleModeChange} />`

- `useFeed(mode === "following" ? "following" : category, ...)`  
  → `useFeed(mode === "following" ? "following" : "all", ...)`

- `categoryKey={mode === "following" ? "following" : category}`  
  → `categoryKey={mode === "following" ? "following" : "all"}`

### Result

FeedClient drops ~20 lines. No more category fetch, no more header share state. Each VideoCard manages its own ShareSheet (already does via `shareOpen` state).

---

## Task 5 — Delete FeedTabs.tsx

**File:** `src/features/feed/components/FeedTabs.tsx` (DELETE)  
**Commits:** 1 (same commit as Task 4, or separate)  
**Depends on:** Task 4  

### What

Delete the file. Verify no other imports exist.

### Grep check (pre-deletion)

```
grep -r "FeedTabs" src/ --include="*.tsx" --include="*.ts"
```

Expected: only `FeedClient.tsx` (which will already be updated to use `FloatingTabs`).

---

## Task 6 — Typecheck, Lint, Build, Visual Verify

**Commits:** 0 (verification only)  
**Depends on:** Tasks 1–5  

### Steps

1. `npm run typecheck` — must pass
2. `npm run lint` — must pass
3. `npm run build` — must pass (use temp copy for OneDrive: `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`)
4. `npm run dev` — visual check:
   - Floating tabs visible top-center, no header bar
   - No logo, no Live, no back button, no categories
   - Action rail: 4 items only (Like, Comment, Save, Share), no Report
   - No progress bar at bottom
   - No music row
   - No Follow button
   - No desktop chevron hints
   - No three-dot menu
   - Product dock: flat row, no glass pill
   - Tap caption/creator → ContentSheet slides up (peek)
   - Tap "Tap to expand" → sheet grows
   - Tap backdrop → sheet closes
   - Video does NOT reload when sheet opens/closes
   - Tap product dock → ProductSheet opens
   - Tap Share → ShareSheet opens (has Report at bottom)
5. Check responsive: mobile (full-bleed), tablet (centered column), desktop (keyboard arrows work)

---

## Execution Strategy

### Parallelizable

Tasks 1 and 2 are fully independent — can be dispatched to two subagents simultaneously.

### Sequential

- Task 3 depends on 1 + 2 (imports FloatingTabs? No — imports ContentSheet only. FloatingTabs is used by FeedClient, not VideoCard.)
- Actually: Task 3 depends on Task 2 (ContentSheet) only.
- Task 4 depends on Task 1 (FloatingTabs) only.
- Task 3 and Task 4 are independent of each other.
- Task 5 depends on Task 4.
- Task 6 depends on all.

### Optimal dispatch

```
Phase 1 (parallel): Task 1 + Task 2
Phase 2 (parallel): Task 3 + Task 4
Phase 3: Task 5 (quick delete)
Phase 4: Task 6 (verify)
```

### Subagent assignments

- **Subagent A:** Task 1 (FloatingTabs) → Task 3 (VideoCard refactor)
- **Subagent B:** Task 2 (ContentSheet) → Task 4 (FeedClient simplify)
- **Main agent:** Task 5 (delete) + Task 6 (verify)

---

## Risk Mitigation

| Risk | Mitigation |
|---|---|
| VideoCard refactor breaks iframe | iframe condition unchanged (`active && post.embedUrl`); sheets are siblings |
| ContentSheet locks scroll | Custom overlay, NOT using Radix Sheet — no body overflow lock |
| ProductDock tap conflicts with ContentSheet tap | ProductDock is a separate button with its own onClick; stopPropagation not needed since it's a sibling element |
| Action rail position shifts on different devices | Uses `env(safe-area-inset-bottom)` + fixed calc offset |
| Category removal breaks useFeed | useFeed accepts string key — "all" is the default, same as before |
| ShareSheet Report already exists | Confirmed — no change needed to ShareSheet |
| `ease-settle` doesn't exist | Use `ease-calm` (cubic-bezier(0.2,0.8,0.2,1)) for exit |

---

## File Impact Summary

| File | Action | Lines (est.) |
|---|---|---|
| `FloatingTabs.tsx` | CREATE | ~40 |
| `ContentSheet.tsx` | CREATE | ~110 |
| `VideoCard.tsx` | REWRITE | ~180 (from 308) |
| `FeedClient.tsx` | EDIT | ~120 (from 140) |
| `FeedTabs.tsx` | DELETE | 0 (from 130) |
| `ShareSheet.tsx` | NO CHANGE | 202 |
| `ProductSheet.tsx` | NO CHANGE | 102 |
| `VideoFeed.tsx` | NO CHANGE | 214 |

**Net:** -130 (FeedTabs deleted) + 40 (FloatingTabs) + 110 (ContentSheet) - 128 (VideoCard slimmed) - 20 (FeedClient slimmed) = **-128 lines net**
