# 002 — Convert toast enter animation from keyframe to transition

- **Status**: TODO
- **Commit**: 1e18a3ec
- **Severity**: MEDIUM
- **Category**: Interruptibility & consistency (AUDIT.md §4 — rapid triggers must use transitions; §6 — reduced motion)
- **Estimated scope**: 2 files (`src/lib/ui/Toast.tsx`, `src/lib/ui/ui.css`), ~8 lines changed

## Problem

`src/lib/ui/Toast.tsx:100` mounts each toast with the Tailwind utility `animate-slide-up`:

```tsx
className="ui-toast animate-slide-up ntv-toast-swipe ntv-pressable-sm"
```

`animate-slide-up` resolves (via `tailwind.config.ts:37` → `src/design-system/spacing.ts:30`) to the `slideUp` keyframe:

```ts
slideUp: { "0%": { transform: "translateY(100%)" }, "100%": { transform: "translateY(0)" } },
```

```css
/* compiled to: */
.animate-slide-up { animation: slideUp 300ms cubic-bezier(0.32,0.72,0,1); }
```

**Problem**: CSS `@keyframes` **restart from zero** on every new mount — they cannot retarget. When toasts stack rapidly (e.g., 3 quick errors), each toast re-runs the full `translateY(100%→0)` from the bottom, creating a visible "staircase" where toasts sequentially jump into view rather than smoothly cascading. Per AUDIT.md §4:

> *"Anything triggered rapidly or reversible mid-motion (toasts stacking, toggles, drags, expand/collapse) must use transitions or springs."*

The toast's **swipe-dismiss** already uses transitions (`.ntv-toast-swipe` at `native.css:84-87`), so the enter animation is the inconsistent half of the pattern.

## Target

Replace the `animate-slide-up` keyframe with `@starting-style` (for enter) + a CSS transition (for exit). The enter uses the repo's `--ease-spring` / 300ms sheet duration; the exit uses `--ease-calm` / 200ms (asymmetric — deliberate phases).

```css
/* target — src/lib/ui/ui.css */
.ui-toast {
  @starting-style {
    opacity: 0;
    transform: translateY(100%);
  }
  opacity: 1;
  transform: translateY(0);
  transition: transform 260ms var(--ease-spring), opacity 200ms var(--ease-calm);
}

.ui-toast[data-exiting] {
  opacity: 0;
  transform: translateY(100%);
}
```

And in `Toast.tsx`, remove the `animate-slide-up` className, add `data-exiting` on the swipe-dismiss path, and gate on `useReducedMotion`.

## Repo conventions to follow

- **`@starting-style`**: already used in the repo — `native.css:84` `.ntv-toast-swipe` uses `touch-action: pan-y` + CSS transitions for the swipe. The pattern of enter-via-starting-style + exit-via-transition is the modern standard the repo's `motion/react` components (PushPrompt/InstallPrompt) emulate via Framer Motion's `AnimatePresence`.
- **Easing tokens**: `--ease-spring` (`cubic-bezier(0.32,0.72,0,1)`) and `--ease-calm` (`cubic-bezier(0.2,0.8,0.2,1)`) are defined in `src/design-system/tokens.css`. Durations: `--dur-micro: 90ms`, `--dur-state: 150ms`, `--dur-sheet: 300ms` (from `spacing.ts`).
- **Reduced motion**: `src/hooks/useReducedMotion.ts` is the repo's hook. `native.css:176-198` shows the pattern: strip animation/transition in `@media (prefers-reduced-motion: reduce)`. The `motion/react` PWA components (`PushPrompt.tsx:30`, `InstallPrompt.tsx:60`) check `useReducedMotion()` and branch the `initial`/`animate` props.
- **Will-change**: `native.css` uses `will-change: transform, opacity` on `.ntv-reveal` (line 117) for similar transition-driven entrances — follow that placement.

## Steps

1. **Edit `src/lib/ui/ui.css`** — find the `.ui-toast` rule (or its animation-related properties) and replace/augment:
   - Add `@starting-style { opacity: 0; transform: translateY(100%); }` block.
   - Set base: `opacity: 1; transform: translateY(0);`
   - Add: `transition: transform 260ms var(--ease-spring), opacity 200ms var(--ease-calm);`
   - Add `will-change: transform, opacity;`
   - Add exit class: `.ui-toast[data-exiting] { opacity: 0; transform: translateY(100%); }`
   - In the `@media (prefers-reduced-motion: reduce)` block (if one exists for `.ui-toast`), set `transition: none !important` and `@starting-style` opacity/opacity remain (reduced motion keeps opacity feedback per AUDIT.md §6).

2. **Edit `src/lib/ui/Toast.tsx:100`** — remove `animate-slide-up` from the className:
   - From: `className="ui-toast animate-slide-up ntv-toast-swipe ntv-pressable-sm"`
   - To: `className="ui-toast ntv-toast-swipe ntv-pressable-sm"`

3. **Edit `src/lib/ui/Toast.tsx`** — in the `onTouchEnd` handler (lines 124–131), when the swipe dismisses (`Math.abs(offsetX) > 72`) or the `onDismiss` click fires, add the `data-exiting` attribute before calling `onDismiss`:
   - Before `onDismiss()`: `el?.setAttribute('data-exiting', 'true')` and listen for `transitionend` to defer the actual unmount. OR — simpler and matching the existing pattern — set `data-exiting` + a short `setTimeout(onDismiss, 200)` (the exit transition duration).
   - If using `useReducedMotion()`: when reduced, skip the exit animation entirely and call `onDismiss()` immediately.

4. **Verify reduced-motion path**: the `.ui-toast` should still fade out (opacity transition dropped, but `@starting-style` opacity:0 → 1 still works if `@starting-style` is supported; otherwise `opacity:1` is the default and no enter animation runs). Confirm no JS error in the reduced-motion case.

## Boundaries

- Do NOT change the toast's visual design (colors, padding, border-radius, icon placement).
- Do NOT change the swipe gesture logic (`onTouchStart`/`onTouchMove`/`onTouchEnd`) — only add the `data-exiting` flag before `onDismiss`.
- Do NOT change `ntv-toast-swipe` or `ntv-pressable-sm` behaviors.
- Do NOT add `motion/react` to Toast — keep it CSS-only to match the existing codebase style (only the two PWA prompts use `motion/react`).
- Do NOT touch `src/design-system/spacing.ts` or `tailwind.config.ts` — the `slideUp` keyframe can stay (it's still used by `st-cmpFill` per `settings.css:502`).

## Verification

- **Mechanical**: `npm run typecheck` + `npm run lint` — must pass. `npm run verify:css` — must pass.
- **Feel check**:
  1. Trigger 4+ toasts in rapid succession (e.g., click a button that fires `toast()` 4× with 100ms gaps).
  2. Confirm all toasts cascade smoothly — no "staircase restart" where each toast visibly re-runs from the bottom.
  3. Swipe a toast away — confirm it slides down + fades out (exit transition), then unmounts.
  4. Click a toast to dismiss — same exit animation.
  5. Toggle `prefers-reduced-motion: reduce` — confirm toasts still appear/disappear instantly (no vertical slide) but opacity feedback remains.
  6. In DevTools → Animations panel, set playback to 10% and confirm the enter transition retargets smoothly (no keyframe restart).
- **Done when**: rapid toast stacks enter with smooth cascading transforms (not sequential restarts); exit swipe triggers a clean slide-down + fade; reduced-motion strips movement but keeps opacity.
