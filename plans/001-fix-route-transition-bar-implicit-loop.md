# 001 — Fix route-transition bar implicit infinite animation

- **Status**: TODO
- **Commit**: 1e18a3ec
- **Severity**: HIGH
- **Category**: Performance (AUDIT.md §5 — constant motion should be linear; §2 — duration)
- **Estimated scope**: 2 files, ~15 lines changed

## Problem

`src/features/shell/shell.css:206` defines the route-progress bar animation as:

```css
.route-transition-bar{
  position:absolute;top:0;left:0;right:0;height:2.5px;
  background:linear-gradient(90deg,transparent,var(--sh-accent),transparent);
  animation:rt-slide 700ms cubic-bezier(.4,0,.2,1) infinite;
}
@keyframes rt-slide{
  0%{transform:scaleX(0);transform-origin:left}
  50%{transform:scaleX(1);transform-origin:left}
  51%{transform-origin:right}
  100%{transform:scaleX(0);transform-origin:right}
}
```

This bar is rendered on every navigation by `src/components/navigation/RouteTransition.tsx` (`RouteTransition.tsx:66-68` mounts `<div className="route-transition-bar" />`). The animation is `infinite` with a spring-bezier curve (`cubic-bezier(.4,0,.2,1)`). Two problems:

1. **Perpetual compositor task**: `infinite` means the bar's `@keyframes rt-slide` runs forever — even after the page has loaded, the compositor keeps re-evaluating the animation every cycle, consuming a GPU/compositor track continuously.
2. **Mid-keyframe `transform-origin` swap** (line 51%): swapping `transform-origin` from `left` to `right` mid-animation forces a composite re-eval of the entire bar each cycle, adding cost.

Per AUDIT.md §2: **"Constant motion (marquee, progress) → `linear`"**. A spring curve on a looping progress indicator is incorrect by the repo's own rules.

## Target

The bar should sweep once (700ms) using a **linear** curve, then be unmounted. No `infinite` keyword.

```css
/* target — shell.css */
.route-transition-bar{
  position:absolute;top:0;left:0;right:0;height:2.5px;
  background:linear-gradient(90deg,transparent,var(--sh-accent),transparent);
  animation:rt-slide 700ms linear 1;
}
@keyframes rt-slide{
  0%{transform:scaleX(0);transform-origin:left}
  100%{transform:scaleX(0);transform-origin:right}
}
```

And in `RouteTransition.tsx`, add an `animationend` listener so the bar unmounts after one sweep instead of relying on the 1200ms safety timeout.

## Repo conventions to follow

- **Easing tokens** live in `src/design-system/spacing.ts` → compiled to CSS in `src/design-system/tokens.css` as `--ease-spring` and `--ease-calm`. For constant/linear motion, the AUDIT.md rule is `linear` — no custom token needed. Exemplar: `vp-spin` (`video.css:87`) uses `800ms linear infinite` for a spinner; `fn-spin` (`feednext.css:1611`) uses `800ms linear infinite`. So `linear` is already an established pattern for constant motion in this repo.
- **Unmounting after animation**: `RouteTransition.tsx:53-56` already uses a `requestAnimationFrame` double-raf to clear after animation. Follow that pattern — add an `animationend` event listener alongside the existing rAF/timeout logic.
- **Reduced-motion handling**: the existing `@media (prefers-reduced-motion: reduce)` block at `shell.css:214-217` swaps to `rt-blink`. Keep that — it only runs if the bar is mounted, and the bar still unmounts after `animationend` (the blink cycle also completes one iteration since we remove `infinite`).

## Steps

1. **Edit `src/features/shell/shell.css:206`** — change the `animation` declaration:
   - From: `animation:rt-slide 700ms cubic-bezier(.4,0,.2,1) infinite;`
   - To: `animation:rt-slide 700ms linear 1;`
   - Also simplify the keyframes — remove the 51% `transform-origin` swap since we no longer loop. The bar now sweeps left→right once:
     ```css
     @keyframes rt-slide{
       0%{transform:scaleX(0);transform-origin:left}
       100%{transform:scaleX(0);transform-origin:right}
     }
     ```
     *(Note: `scaleX(0)` at 100% leaves a 1px trace — this matches the existing visual. If a clean wipe is preferred, set `opacity:0` at 100% instead. Either is fine.)*

2. **Edit `src/components/navigation/RouteTransition.tsx`** — add `animationend` unmount alongside the existing cleanup:
   - Inside the `useEffect` that runs when `visible` is true (`RouteTransition.tsx:44-61`), add an `animationend` listener on the bar element that calls `clear()` (same as the rAF path does).
   - The existing `raf1` + `timeout` cleanup logic stays as a fallback.

3. **Verify the reduced-motion block** (`shell.css:214-217`) still makes sense — with `infinite` removed, the `rt-blink` animation should also end after one cycle. No code change needed here, but confirm visually.

## Boundaries

- Do NOT touch the bar's visual appearance (gradient, height, position).
- Do NOT change the `z-index: 35` or the `pointer-events: none`.
- Do NOT remove the `prefers-reduced-motion` block.
- Do NOT change `RouteTransition.tsx`'s click-detection hook (`onClick` at line 24) or the `replayPageEnter()` function.

## Verification

- **Mechanical**: `npm run typecheck` + `npm run lint` — must pass. `npm run verify:css` — must pass (brace/paren scan).
- **Feel check**:
  1. Navigate between any two routes (e.g., `/` → `/search` → `/settings`).
  2. Confirm the top progress bar sweeps once (left→right, ~700ms) and then disappears — it should NOT loop.
  3. In Chrome DevTools → Performance tab, record a navigation and confirm there is no continuous `rt-slide` animation track running in the Frames timeline after the bar disappears.
  4. Toggle `prefers-reduced-motion: reduce` (Rendering panel) and confirm the bar still sweeps once (now blinking opacity instead of sliding) and disappears.
  5. Spam 3+ rapid navigations — each should show a fresh single sweep; no animation accumulation.
- **Done when**: bar sweeps once and unmounts on every navigation; no residual `infinite` animation track in Performance recordings.
