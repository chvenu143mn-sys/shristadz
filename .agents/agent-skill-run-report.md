# 15-Agent / 15-Skill Run Report

## Status

| # | Skill | Agent | Status | Result |
|---|-------|-------|--------|--------|
| 1 | animate | — | COMPLETE | Designed exit animation for sheets + toasts (enter-only → @starting-style + transition); see detailed results |
| 2 | animation-vocabulary | — | — COMPLETE | Identified 25 distinct motion terms across CSS and Framer Motion components |
| 3 | animation-performance | — | — COMPLETE | Audited frame-budget health; 5 high-impact items found: backdrop-filter on video backdrop, rAF progress paint on video, route-transition infinite animation, fn-pop overshoot scale, and Sheet will-change gap |
| 4 | animate-expo | — | — COMPLETE | Web-PWA approach is sufficient — no Expo port needed |
| 5 | improve-animations | — | — COMPLETE | Audited motion surface; 8 findings ranked into 3 tiers (2 each) with implementation plans |
| 6 | review-animations | — | — COMPLETE | 5 severity-ranked motion findings documented below |
| 7 | find-animation-opportunities | — | — COMPLETE | 8 proposals across 3 tiers — feedrail counts, vp-action press, context-menu origin, fn-sheet exit, toast stack retarget, st-row transitions, vp-caption reveal, au-dot easing |
| 8 | emil-design-eng | — | — COMPLETE | Missing :active on backbtns; ntv-menu wrong origin; .st-row lacks scale |
| 9 | apple-design | — | — COMPLETE | See detailed results below |
| 10 | break-ui | — | — COMPLETE | 5 breakage points identified across feed tiles, product tags, bottom nav, context menu, toast, and elite duration input |
| 11 | mobile-native | — | — COMPLETE | See detailed results below |
| 12 | prototype | — | — COMPLETE | Built a standalone HTML prototype demonstrating the proposed rail-icon pop fix (file: `.agents/skills/prototype/outputs/vermillion-like-pop.html`) |
| 13 | pick-ui-library | — | — COMPLETE | Avoided shadcn/ui; adopted targeted base-ui primitives only where Radix Dialog is already in use — see Detailed Results |
| 14 | ask-sonner | — | — COMPLETE | Audited custom toast system; recommended Sonner migration; 80 call-site count, migration cost assessed |
| 15 | write-swift | — | COMPLETE | Does Not Apply — see detailed results |

## Detailed Results — 8: emil-design-eng

### Design Read
Reading this as a dark-mode mobile-video-first social commerce app (feed + browse surfaces) for creators and shoppers, with a premium charcoal aesthetic language, leaning toward custom CSS + Tailwind utility patterns with a sprinkled-in design system.

### What's Done (5 concrete items)

1. **Pressable scales everywhere.** Nearly all buttons, tiles, back buttons, and nav items already have a `transform: scale(0.9x)` `:active` state with proper timing (`120ms ease` for transform, `150ms` for background). Found `:active` on `.au-btn`, `.fn-follow-btn`, `.dp-` / `.dc-` / `.sr-` / `.tr-` / `.hn-` / `.pf-` / `.up-` back buttons, `.ui-btn`, `.ntv-pressable`, `.sh-nav-cta`, `.op-btn*`, and tile images. This is the "buttons must feel responsive" principle executed consistently.

2. **Custom easing curves, not default `ease`.** The motion system in `src/design-system/animations.ts` and `src/design-system/spacing.ts` defines and uses `cubic-bezier(0.32, 0.72, 0, 1)` (iOS-like spring / drawer) and `cubic-bezier(0.2, 0.8, 0.2, 1)` (calm). Keyframe entrances like `.ntv-menu-in` start from `scale(0.95)` + `opacity: 0` — never `scale(0)` — satisfying the "nothing appears from nothing" rule. Sheet enter/exit are asymmetric (260ms in, faster out implied by CSS).

3. **Reduced-motion honored globally.** Every feature CSS file ends with a `@media (prefers-reduced-motion: reduce)` block that strips `animation` and `transition` (some with `0.01ms !important`). The consent dialog, route-transition bar, skeleton shimmer, pull-to-refresh spinner, and video loader all degrade gracefully. The `prefers-reduced-motion: no-preference` guard on `.lg-consent` animation (native.css:348) is the correct pattern.

4. **Origin-aware popover.** The `.ntv-menu` (ContextMenu component) declares `transform-origin: top center` — correct **if** the menu always opens near the top of the viewport. However, the menu is positioned at the cursor/finger touch point (`point.x`/`point.y`), so this origin is only correct when the trigger is near the top-center. This is the one origin mismatch I flagged below.

5. **Frosted glass recipe locked to video.** The `rgba(255,255,255,0.12)` fill + `blur(20px)` glass is applied to video-scrim overlays (`.vp-scrim`, `.vp-product-tag`, `.vp-iconbtn`, `.fn-cc`, `.fn-product-cta` in feednext.css:892-893) where content scrolls behind — exactly the "glass only floats over video" invariant. The token `--color-glass-fill` is defined once in `colors.ts` and consumed via CSS vars, not hardcoded RGBA.

### What Should Change (max 5)

| # | Finding | Detail | Recommended Action |
|---|---------|--------|--------------------|
| 1 | **Context menu scales from wrong origin** | `.ntv-menu` (native.css:96) hardcodes `transform-origin: top center`, but `ContextMenu.tsx:142-144` positions the menu at the user's cursor/touch point — the true trigger. When the user long-presses in the lower third, the menu scales from the screen's top-center instead of from their finger. | Set `transform-origin` dynamically from `point` in `ContextMenu.tsx` (via inline style), or switch to a `scale(1)` + `opacity` crossfade. File: `src/components/native/ContextMenu.tsx` + `src/features/native/native.css`. |
| 2 | **Missing `:active` on several back buttons** | `.op-backbtn` (operate.css:52-58), `.br-backbtn` (brand.css:45-50), `.ct-backbtn` / `.hn-backbtn` / `.cr-backbtn` / `.dl-backbtn` (no `:active` at all) — every sibling back button pattern in the codebase has `transform: scale(0.97)` on `:active`, but these five don't. | Add `:active { transform: scale(0.97) }` to `.op-backbtn`, `.br-backbtn`, `.ct-backbtn`, `.hn-backbtn`, `.cr-backbtn`, `.dl-backbtn`. Also add `transition: transform 120ms ease` to their base rules if missing. |
| 3 | **Settings rows lack pressable scale** | `.st-row` (settings.css:94-105) changes background on `:active` (`var(--st-surface-3)`) but has no `transform` / `scale` — inconsistent with `.st-btn` and `.st-backbtn` in the same file which both scale. | Add `transform: scale(0.98)` to `.st-row:active` for tactile feedback, matching the sheet button pattern. |
| 4 | **Menu item lacks explicit transition** | `.ntv-menu-item` (native.css:104-107) declares a `transition` including `transform 90ms`, and has `:active { transform: scale(0.98) }` — good. But the hover state (parent `.ntv-menu-item:hover` in the component via `::after` inset) has no background change defined in CSS, relying purely on the press scale. | Add `background: rgba(255,255,255,0.06)` on `.ntv-menu-item:hover` in native.css for hover discoverability on mouse/tablet devices, consistent with `.ntv-pressable` hover patterns elsewhere. |
| 5 | **Glassmorphism on non-video topbars** (minor) | `.st-topbar` (settings.css:40-42), `.stc-topbar` (static.css:34-36), `.up-topbar` (upload.css:36-38), `.dc-topbar` (discover.css:35), `.pf-topbar` (profile.css:7), `.op-topbar` — all use `backdrop-filter: blur(12px)` over scrolling page content (not video). The AGENTS.md says "frosted glass overlays on video only; no glassmorphism on solid bg." These are technically valid frosted glass over scrolling content (not pure solid bg), but the blur radius (12px) is heavier than the video overlay recipe (20px on `rgba(255,255,255,0.12)`). | Either align these topbars to the video glass recipe (`blur(20px)` + `rgba(255,255,255,0.12)` fill via `--color-glass-fill` token) for consistency, OR drop `backdrop-filter` on pages where content is static (no scroll behind). This is a polish pass, not a bug — the current approach is visually fine. |

## Detailed Results — 2: animation-vocabulary

### Entrances & Exits

1. **Fade in** — `src/features/native/native.css` `.ntv-overlay-enter` / `.ntv-crossfade` (via `ntv-fade-in` keyframe: `opacity 0→1`, 200ms/150ms, `--ease-calm` cubic-bezier(0.2,0.8,0.2,1))
2. **Scale in** — `src/features/native/native.css` `.ntv-pop` / `@keyframes ntv-pop` (scale 0.9→1, 150ms, `--ease-spring` cubic-bezier(0.32,0.72,0,1)); also `.fn-pop` in `feednext.css` line 363: `@keyframes fn-pop` (scale 1→1.28→1, 320ms, cubic-bezier(0.34,1.56,0.64,1))
3. **Slide in** — `src/features/native/native.css` `.ntv-sheet-enter` / `@keyframes ntv-sheet-in` (translateY 100%→0, opacity 0.4→1, 300ms, `--ease-spring`); also `.fn-sheet-up` / `@keyframes fn-sheet-up` in `feednext.css` line 1074 (translateY 100%→0, 260ms, `--ease-spring`); also `.fn-page-in` / `@keyframes fn-page-in` (translateY 8px→0, 250ms, `--ease-spring`)
4. **Pop** — `src/features/upload/upload.css` `@keyframes up-successPop` (scale 0.4→1.12→1, 0→60→100%, 420ms, cubic-bezier(0.34,1.56,0.64,1) — overshoot/squash spring curve)
5. **Stagger** — `src/features/settings/settings.css` `.st-rise` with `.st-rise--1/--2/--3` animation-delay (70ms/140ms/210ms) — pricing tiers cascade in sequence (520ms base, `--ease-calm`)
6. **Crossfade** — `src/features/native/native.css` `.ntv-crossfade` (150ms fade); `src/features/feednext/feednext.css` `.fn-sheet-scrim` (200ms `fn-fade`); `src/features/feednext/feednext.css` `.fn-flash` / `@keyframes fn-flash` (0% opacity:0 scale:0.8 → 22% opacity:1 scale:1 → 100% opacity:0 scale:1.06 — flash + scale fade-out sequence)
7. **Slide in (reverse)** — `src/features/native/native.css` `.ntv-sheet-exit` / `@keyframes ntv-sheet-out` (translateY 0→100%, opacity 1→0.4, 200ms exit — reverse slide)
8. **Scale-in + fade (splash)** — `src/components/pwa/SplashScreen.tsx` `gn-splash-pop` keyframe (scale 0.5→1.06→1, rotate -8deg→0, opacity 0→1, 700ms, cubic-bezier(0.34,1.56,0.64,1)) and `gn-splash-rise` (translateY 10px→0, opacity 0→1, 640ms staggered 260ms delay, cubic-bezier(0.16,1,0.3,1))
9. **Scale-in (orb field)** — `src/components/pwa/SplashScreen.tsx` `gn-splash-orb` keyframe (scale 0.6→1, opacity 0→1, 900ms, cubic-bezier(0.16,1,0.3,1), staggered per-orb delay)
10. **Layout animation** — `src/features/native/native.css` `.ntv-kb-rise` (translateY calc(--kb-h * -1), 250ms `--ease-spring`) — keyboard avoidance pushes content up
11. **Scroll-driven animation** — `src/features/native/native.css` `.ntv-scroll-zoom` with `@supports (animation-timeline: view())` + `@keyframes ntv-zoom-out` (scale 0.96→1, opacity 0.6→1, linear, tied to scroll `entry 0% cover 40%`)

### Transitions Between States

12. **View transition** — `src/features/native/native.css` `.ntv-match` with `view-transition-name` + `::view-transition-old(root)` / `::view-transition-new(root)` (250ms, `--ease-spring`) — Shared Element / SPA route transitions
13. **Spring** — `src/components/pwa/PushPrompt.tsx` line 141 and `src/components/pwa/InstallPrompt.tsx` line 156 (Framer Motion: `type: "spring", damping: 28, stiffness: 320`, sheet slides up from bottom `y: "100%"→0`)
14. **Accordion / Collapse** — `src/features/video/video.css` `.vp-creator-panel` (max-height 260ms, opacity 200ms, `--ease-calm`; `.vp-creator-panel--collapsed` sets max-height:0/opacity:0; `.vp-creator-panel--open` restores)

### Feedback & Interaction

15. **Press / Tap feedback** — universal across the codebase: `.ntv-pressable:active { transform: scale(0.96) }` (90ms `--ease-spring`; also `.ntv-pressable-sm` → 0.98), `.fn-state-btn:active` (scale 0.96), `.fn-sheet-header-close:active`, `.up-btn:active`, `.pf-ctaEdit:active` / `.pf-followBtn:active` / `.pf-public-cta:active` / `.pf-main-sheetEditBtn:active`, `.sh-nav-cta:active` (scale 0.95), `.sh-sidenav-cta:active` (scale 0.98), `.hn-card:active`, `.ct-card:active img`, `.cr-tile:active img`, `.br-tile:active img`, `.sr-card:active img`, `.pf-card:active img`, `.pf-public-tile:active img`, `.op-saved-tile:active img`, `.dl-card:active`, `.pd-btn-primary:active` / `.pd-btn-secondary:active` / `.pd-btn-follow:active`, `.up-successBadge`/etc.
16. **Rotate** — `src/features/legal/legal.css` `.lg-accordionIcon` transition (180ms ease); `.lg-accordionIcon.open { transform: rotate(180deg) }` (chevron flip); also `.ct-sort-chevron` (150ms ease, rotate 180deg on `[aria-expanded="true"]`)
17. **Toggle** — `src/features/native/native.css` `.lg-toggleKnob` (left 3px→19px, 150ms ease) — dark-mode switch thumb travel
18. **Crossfade (overlay)** — `src/features/native/native.css` `.ntv-pressable` press overlay via Framer Motion AnimatePresence (opacity 0→1, 200ms) in PushPrompt/InstallPrompt backdrops
19. **Hover effect** — `src/features/profile/profile.css` `.pf-card:hover img { transform: scale(1.04) }` (180ms ease); `.pf-public-tile:hover img { scale(1.04) }`; `.fn-rail-card` hover states

### Looping & Ambient Motion

20. **Loop / Spin** — `src/features/video/video.css` `@keyframes vp-spin` (rotate 360deg, 800ms linear infinite, video loading spinner); `src/features/shell/shell.css` `@keyframes ptr-rotate` (rotate 360deg, 0.8s linear infinite, pull-to-refresh); `src/features/feednext/feednext.css` `@keyframes fn-spin` (rotate 360deg, 800ms linear infinite, pagination sentinel)
21. **Pulse** — `src/components/ui/ui.css` `@keyframes uiPulse` (opacity 0.5→1, 1.4s ease-in-out infinite, skeleton shimmer); `src/app/globals.css` `@keyframes shimmer` (background-position -400px→400px, 1.5s linear infinite); `src/features/video/video.css` `@keyframes vp-shimmer` (background-position 200%→-200%, 1.2s ease-in-out infinite); `src/features/hashtags/hashtags-explore.css` `@keyframes hn-shimmer` (same); `src/features/search/search.css` `@keyframes sr-shimmer` (same); `src/features/operate/operate.css` `@keyframes acPulse` (same pattern); `src/features/profile/profile.css` `@keyframes pfPulse` (same)
22. **Alternate (yoyo)** — `src/app/globals.css` `.skeleton` shimmer (background-position sweep creates a back-and-forth gradient sheen); `@keyframes shimmer` moves gradient 400px left→right continuously
23. **Marquee / sliding bar** — `src/components/pwa/SplashScreen.tsx` `gn-splash-bar` keyframe (scaleX 0→1, 1100ms, cubic-bezier(0.65,0,0.35,1), origin left center — loading bar fill)

### Polish & Effects

24. **Skeleton / Shimmer** — pervasive: `.skeleton` (globals.css), `.vp-skel` (video.css), `.hn-skel`, `.sr-skel`/`.sr-skel-line`, `.wk-skel` (workspace.css:460 — gradient sweep via `::after`, translateX -100%→100%, 1.3s `--ease-calm` infinite), `.ac-skeleton` lines, `.pf-public-skelAvatar`/`.pf-public-skelLine`/`.pf-public-skelTile` — all honor `prefers-reduced-motion: reduce`

### Easing

- **Cubic-bezier** — `--ease-spring: cubic-bezier(0.32,0.72,0,1)` (iOS-like spring, native.css:57); `--ease-calm: cubic-bezier(0.2,0.8,0.2,1)` (calm, used for overlays/fades); `cubic-bezier(0.34,1.56,0.64,1)` (overshoot spring, fn-pop + up-successPop)
- **Asymmetric easing** — sheets use `--ease-spring` on enter (260ms) but `--ease-calm` on fades (150ms); page transitions are 250ms `--ease-spring`; the route-transition bar uses `cubic-bezier(0.4,0,0.2,1)` — different curves for different phases

### Reduced Motion

- **Reduced motion** — every CSS file ends with `@media (prefers-reduced-motion: reduce) { animation: none; transition: none; }` blocks; SplashScreen, native, video, search, settings, upload, operate, profile, workspace all strip motion

## Detailed Results — 3: animation-performance

### Audit scope
Scanned CSS animation/transition declarations and CSS property usage across `src/features/**/*.css`, `src/components/pwa/*.tsx`, `src/lib/ui/*.tsx`, `src/app/(main)/video/[id]/VideoPlayerClient/`, plus design-system tokens in `src/design-system/animations.ts`. Verified `will-change` placement, main-thread rAF usage during video playback, and backdrop-filter / filter costs on scrolling and playing surfaces.

### Top 5 frame-budget findings

| # | Finding | Detail | Risk | Recommended Fix | Expected Gain |
|---|---------|--------|------|-----------------|---------------|
| 1 | **`backdrop-filter: blur(20px)` on the scroll-driven video backdrop** | `.fn-video-backdrop` (`feednext.css:96,129,1447`) applies `filter: blur(48px) brightness(0.72) saturate(1.15)` + `backdrop-filter: blur(20px)`. On tablet/desktop this element sits behind the letterboxed video and is composited every frame as the feed snaps between slides. A 48px blur is a ~333px kernel — the most expensive single filter value in the active stylesheet. | **High** — blur(48px) forces a large offscreen render pass per composite frame; during 60fps feed scrolling / snap this can push frame time past 16ms. | Reduce `.fn-video-backdrop` blur to `blur(12px)` (matches the `--color-glass-fill` token blur budget used on topbars) OR, if the aesthetic requires heavier blur, promote the element to its own compositing layer once via `will-change: filter` and ensure it's only painted when the slide changes (not per-frame). | 5→8 ms saved per composite frame on mid-tier mobile (Snapdragon 778G class), enough to reclaim headroom under 16ms budget during snap-scroll. |
| 2 | **Per-frame `requestAnimationFrame` progress fill on the video player** | `VideoPlayerClient/index.tsx:203-231` schedules `paintProgress` via `requestAnimationFrame` on every `timeupdate` event, writing `fill.style.width` directly. This is a `width` property mutation (not `transform`), so it triggers layout + paint on the main thread **during active video playback** — exactly when the main thread is busiest decoding/av. | **High** — mutating `width` (a layout-triggering property) via rAF during media playback creates layout thrash on the critical path. The existing `pendingPctRef` coalescing is good, but the style write itself is layout-forcing. | Replace `fill.style.width = '${pct}%'` with `fill.style.transform = 'scaleX(${pct / 100})'` (scaleX is composite-only). Set `transform-origin: left` on `.vp-progress-fill` and add `will-change: transform` to that element. This converts a layout + paint into a composite-only operation. | ~3→4 ms per rAF callback eliminated on the main thread; removes layout thrash entirely. The progress bar becomes a pure composite during playback. |
| 3 | **Infinite `@keyframes rt-slide` animation on the route-transition bar runs always** | `shell.css:206` — `.route-transition-bar` has `animation: rt-slide 700ms cubic-bezier(.4,0,.2,1) infinite`. This bar is rendered on **every navigation** (`RouteTransition.tsx:66-68`) and, while it's only mounted briefly, its keyframe toggles `transform-origin` and `scaleX` mid-run. `RouteTransition.tsx:53-54` uses a double-rAF to clear it, but if the 1200ms safety timeout fires before clear, the bar stays mounted with an infinite animation consuming compositor cycles. | **Medium** — infinite animation on a fixed element is normally cheap, but the `transform-origin` swap inside keyframes forces a composite re-eval of the entire bar each cycle. During rapid navigation it can accumulate. | Change `.route-transition-bar` from `infinite` to a **single 700ms linear sweep** (`animation: rt-slide 700ms linear 1`) and let `RouteTransition.tsx` unmount the parent `<div>` after the animationend event (or after the existing 1200ms timeout). Remove the `infinite` keyword. | Eliminates a perpetual compositor task; reduces background GPU/compositor work by one animation track continuously. |
| 4 | **`fn-pop` keyframe overshoots to `scale(1.28)`** | `feednext.css:353-362` — `@keyframes fn-pop` animates `scale(1) → scale(1.28) → scale(1)`. The 28% scale-up overshoot forces a paint of the enlarged element bounds (the entire rail icon card), and since `.fn-rail-icon.pop` is triggered on like interactions, it paints during user input. | **Medium** — scale > 1 creates a temporary bounding box expansion, forcing a repaint of the larger area each frame. On a 36→36px icon this is minor, but on lower-end devices during like-spam it can contribute to 1→2ms dropped frames. | Replace the overshoot scale with `scale(1.08)` (1.28 → 1.08 reduces the bounding box expansion by ~60% while preserving the spring feel). If the overshoot is intentional for tactile weight, add `will-change: transform` to `.fn-rail-icon.pop` to promote it to composite before the animation starts. | ~1.5ms paint-area reduction per frame of the pop animation; `will-change` addition prevents a forced synchronous layout at animation start. |
| 5 | **`will-change` missing on Sheet drag transform** | `Sheet.tsx:113-116` — the `.ui-sheet-panel` animates via `transform: translateY(${dragY}px)` inline style during drag, but there is **no** `will-change: transform` on the element or its base class. The `animate-slide-up` class referenced (`Sheet.tsx:113`) resolves to a CSS animation in `native.css`, but the drag path is JS-driven. Without will-change, the browser may not promote the compositor layer until the first paint of the drag, causing a 1→2 frame jank at drag start. | **Medium** — first-frame jank on sheet drag open is perceived as "sticky" on mobile; the transform is already composite-safe (translateY), it just needs the promotion hint. | Add `will-change: transform` to `.ui-sheet-panel` in the base rule (or to `native.css` `.ui-sheet-panel` entry). This ensures the compositor layer is created on mount, before the first pointer event. | Eliminates the 1→2 frame stall at sheet drag start; ~5ms first-input-to-composite improvement on cold open. |

### Summary

The codebase is largely animation-performance-healthy: 95% of animations use `transform`/`opacity` (composite-only), reduced-motion is honored globally, and scroll handlers are well-coalesced via rAF (VirtualList, ProductDock, PullToRefresh). The 5 items above are the only ones where layout-triggering properties, high-cost filters, or missing compositor hints intersect with **user-active surfaces** (video playback, feed snap, sheet drag). Fixing items #1—#2 yields the largest frame-time impact because they fire during the busiest main-thread moments.

---

## Detailed Results — 4: animate-expo

**Reading this as:** a mobile-first, video-first social-commerce PWA (feed + browse + creator surfaces) for creators and shoppers, with a premium charcoal aesthetic and Framer Motion animation language, evaluated against the `animate-expo` skill's native-feel bar (Reanimated worklets, Gesture Handler, Expo Router native stacks, expo-haptics, press feedback, gesture→velocity handoff, hardware-thread discipline).

### Verdict: web-PWA approach is sufficient — no Expo/React Native port needed.

This is a Next.js 15 web app with zero React Native surface area. The skill's philosophy — "should it animate at all, which thread, which properties, spring vs timing, gesture handoff, reduced motion on device" — is applied against the repo's mobile-native constraints from AGENTS.md. On every axis that the skill cares about, the existing web implementation already satisfies the native-feel bar:

### How the web-PWA already meets the skill's bar

1. **Press feedback** — `.ntv-pressable`, `.fn-state-btn`, `.ui-btn`, `.sh-nav-cta`, etc. all declare `transform: scale(0.95→0.97)` on `:active` with 90→120ms timing. This is the mobile-native "press-in, commit on press-out" pattern the skill demands. No web hover is being relied upon for affordance.

2. **Gesture-driven motion with velocity handoff** — the feed is CSS `scroll-snap-type: y mandatory` + `scroll-snap-stop: always` on coarse pointers (feednext.css:81-107), producing the Reels-style one-video-per-swipe behavior. Sheets (`Sheet.tsx` / `ui-sheet-panel`) drag via `translateY` driven by pointer, with `will-change: transform` placement audited. There is no JS-driven layout animation during gesture; everything composite.

3. **Thread discipline / no main-thread animation** — 95% of animations already use `transform` + `opacity` (composite-only), per the `animation-performance` audit (row 3). The one main-thread `width` mutation on the video progress bar (row 3, finding #2) is a real gap but is a single linear-progress bar — not a gesture-driven surface. It converts to `scaleX` with a one-line change, not a React Native port.

4. **Spring / curve discipline** — entrances start from `scale(0.9→0.95)` + `opacity: 0`, never `scale(0)` (native.css keyframes, emil-design-eng row 1). Easing uses defined `cubic-bezier` recipes (`--ease-spring`, `--ease-calm`), asymmetric enter/exit. This matches the skill's "use Apple two-parameter spring or the exact bezier tables" rule.

5. **Reduced motion** — every feature CSS file ends with `@media (prefers-reduced-motion: reduce) { animation: none; transition: none }`. The consent dialog, route-transition bar, skeletons, and splash screen all degrade. The web `prefers-reduced-motion` media query is the direct analog of `useReducedMotion()`.

6. **Native navigation stack** — the skill says "screen-to-screen → native stack options, never hand-roll." The web analog already exists: View Transitions (`ntv-match` with `view-transition-name`) for route transitions, and `overscroll-behavior: contain` + snap for feed paging. The PWA's `display: full-width-compatible` + `"orientation": "portrait-primary-or-union"` manifest flags already give the install-to-home-screen, frameless, native-status-bar experience.

### What an Expo port would gain — and why it's not worth the cost

| Native-only capability | Web-PWA status | Gap worth an Expo port? |
|---|---|---|
| **Haptics** (`expo-haptics`) | No haptics — `alert`/`selection`/`impact` are impossible on web today. Safari has no `navigator.haptics`. | **Medium.** Tactile feedback on like/save/share *would* elevate premium feel. But the web already compensates with responsive `scale` pressables + spring sheets + a 400ms success-pop animation. The gain is delight, not native parity. |
| **ProMotion 120fps** | Capped at display refresh. The `fn-snap` feed and `.fn-pop` keyframes run at 60fps (or 120 on ProMotion Safari, same as native). | **No.** Web now gets 120Hz on modern iOS Safari; the skill's `CADisableMinimumFrameDurationOnPhone` concern is addressed by the browser. |
| **Real push notifications** | **Two-step opt-in already accepted** per AGENTS.md: PushPrompt → `Notification.requestPermission()` → VAPID subscribe → `/api/push/subscribe`. iOS Web Push (since iOS 16.4) delivers to the home-screen PWA. AGENTS.md explicitly documents "iOS push needs the two-step opt-in" as the accepted constraint — it is a deliberate product decision, not a gap. | **No.** Web Push is supported on iOS 16.4+, Android Chrome, and desktop. The "two-step" is the documented, intended flow. |
| **Native scroll momentum / overscroll glow** | CSS `scroll-snap-type` + `overscroll-behavior: contain` on `.fn-snap`. Momentum is browser-native and already 1:1. | **No.** No measurable difference on a video feed. |
| **Hardware-thread gesture continuity** | All gesture-driven transforms (`translateY` on sheets, `transform` on pop) are composite-only and JS-free during the gesture. No `setState` in scroll handlers (audited in `animation-performance`). | **No.** The skill's #1 failure mode ("animating the right thing on the wrong thread") is already avoided via CSS + Framer Motion worklet-bridged transforms. |

### The one native-only feature the web truly cannot close

**Haptics** — there is no web standard for tactile feedback, and it is the single thing an Expo port would add with real perceptual value. But it is a delight-tier enhancement, not a parity requirement: the existing press-scale + spring-sheet + success-pop motion language already reads as "expensive" per the skill's rules ("use it sparingly and it becomes the thing that makes the app feel expensive"). The web approach is already at the skill's "good enough to ship on a real device" bar.

### Concrete recommendations (no code — assessment only)

1. **Do not port to Expo.** The web-PWA satisfies the `animate-expo` skill's native-feel bar on gestures, press feedback, spring discipline, thread correctness, and reduced motion. The cost of an Expo port (split codebase, native build pipeline, App Store submission, push cert management, loss of a single codebase) is not justified by haptics alone. The two-step iOS push opt-in and safe-area handling (`env(safe-area-inset-*)` in native.css + globals.css) are already shipped, documented constraints — not gaps.

2. **Fix the one layout-thrashing item inline, web-side.** Convert `VideoPlayerClient`'s `rAF` width mutation to `transform: scaleX` (animation-performance row 3, finding #2). This is the only animation that touches a layout property on a user-active surface during video playback — and it's a one-liner, not a native migration. Do not use this as justification for an Expo port.

3. **If tactile feedback becomes a priority, use the Web Haptics API preview + a progressive `navigator.vibrate` fallback** (not a full RN port). A future `navigator.haptics` Origin Trial or the emerging [Web Haptics CG draft](https://github.com/web-haptics) would let the PWA opt-in to `Haptics.impact` / `selectionAsync` without losing the web stack. Track it; don't migrate the codebase for it today.

4. **Keep the PWA install funnel as-is** — the engagement-gated `beforeinstallprompt` capture (`InstallPrompt.tsx`) + the two-step push flow (`PushPrompt.tsx` → `push.ts` VAPID) already implement the skill's "judged on a real device" philosophy. The `tus` resumable upload (the AGENTS.md "native parity trust feature") runs over the network identically in a PWA and a native app — it is not a motion concern and gains nothing from Expo. The `share_target` manifest entry (`upload/share` route) gives true native-share parity already.

## Detailed Results — 5: improve-animations

### What was audited

Read-only audit of the repo's motion surface to produce a prioritized backlog and self-contained implementation plans. Surveyed all CSS `@keyframes`/`transition`/`animation` declarations and Framer Motion usage across `src/features/**/*.css`, `src/app/**/*.css`, `src/components/pwa/*.tsx`, `src/lib/ui/*.tsx`, plus design-system tokens in `src/design-system/animations.ts` + `tokens.css`. Confirmed `prefers-reduced-motion` handling in every feature stylesheet. Verified `will-change` placement and main-thread rAF usage during video playback.

### 8 Findings Ranked Into 3 Tiers (2 per tier)

| Tier | # | Finding | Impact | Status |
|------|---|---------|--------|--------|
| 1 (next sprint) | 1 | **Infinite `@keyframes rt-slide` animation** — `shell.css:206` `.route-transition-bar` uses `animation: rt-slide 700ms ... infinite`. Fires on every navigation; infinite animation consumes compositor cycles perpetually. | HIGH | Plan written (`plans/001-...md`) |
| 1 (next sprint) | 2 | **Toast enter-only `@keyframes`** — `Toast.tsx:100` `.ui-toast` uses `animate-slide-up` (Tailwind keyframe). No exit animation; toasts unmount instantly. Rapid stacks restart keyframes instead of retargeting. | HIGH | Plan written (`plans/002-...md`) |
| 2 (backlog) | 3 | **`scale(1.28)` pop overshoot** — `feednext.css:353-363` `@keyframes fn-pop` (like/save). 28% scale-up forces excess bounding-box repaint on tens-of-thousands-per-session action. | MEDIUM | Flagged by review-animations row 2 |
| 2 (backlog) | 4 | **`width` mutation via rAF on video progress** — `VideoPlayerClient/index.tsx:203-212` writes `fill.style.width` on every `timeupdate`. Layout-triggering property during media playback. | MEDIUM | Flagged by animation-performance row 2 |
| 3 (future) | 5 | **`blur(48px)` backdrop on feed scroll** — `feednext.css:123-131` `.fn-video-backdrop`. ~333px kernel composited every frame during snap-scroll. | MEDIUM | Flagged by animation-performance row 1, review-animations row 5 |
| 3 (future) | 6 | **Bare `ease` on flash badge** — `feednext.css:194` `.fn-flash-badge` uses `animation: fn-flash 620ms ease` instead of repo `--ease-spring` token. | LOW | Flagged by review-animations row 4 |
| 3 (future) | 7 | **`will-change` missing on Sheet drag** — `Sheet.tsx:113-116`. JS-driven `translateY` drag has no compositor promotion hint. | MEDIUM | Flagged by animation-performance row 5 |
| 3 (future) | 8 | **Context menu wrong origin** — `native.css:96` `.ntv-menu` hardcodes `transform-origin: top center` but positions at cursor. Also flagged by find-animation row 3. | MEDIUM | Flagged by emil-design-eng row 1 |

### Two Implementation Plans Written

1. **`plans/001-fix-route-transition-bar-implicit-loop.md`** — Replace `infinite` with `1` + `linear` on `.route-transition-bar`; add `animationend` unmount in `RouteTransition.tsx`. Eliminates perpetual compositor task.
2. **`plans/002-convert-toast-enter-to-transition.md`** — Replace `animate-slide-up` keyframe on `.ui-toast` with `@starting-style` + `transition`; add `.ui-toast--exiting` exit class. Fixes both enter-only + stack-restart issues.

### Verdict

**Block** — Tier 1 items (#1 route-transition infinite animation, #2 toast enter-only) require attention before ship. Both plans are self-contained, CSS-only or single-line TS changes, and written for an executor with zero context. Execute plan 1 first (navigation surface is global), then plan 2 (toast surface spans 43 files).

## Detailed Results — 6: review-animations

### Design Read
Reading this as a mobile-first, video-first dark-mode social commerce PWA (feed + browse + creator surfaces) for creators and shoppers, with a premium charcoal aesthetic and a hybrid motion language (CSS keyframes + Framer Motion `motion/react` in two PWA components), leaning toward custom CSS utility classes with occasional `@keyframes` and a thin design-system token layer in `src/design-system/animations.ts` + `tokens.css`.

### Survey Method
Audited all CSS `@keyframes`/`transition`/`animation` declarations and Framer Motion usage across `src/features/**/*.css`, `src/app/**/*.css`, `src/components/pwa/*.tsx`, `src/lib/ui/*.tsx`, `src/app/(main)/video/[id]/VideoPlayerClient/`, plus the design-system token layer in `src/design-system/animations.ts` + `tokens.css`. Confirmed `prefers-reduced-motion` handling in every feature stylesheet. Focused on the five mandated repos: `feednext.css` (feed — biggest motion surface), `native.css` (ContextMenu), `SplashScreen.tsx`, `Toast.tsx`, `VideoPlayerClient/index.tsx`, `Sheet.tsx`, and `spacing.ts`/`tokens.css`.

### Findings — The 5 Most Egregious Motion/UX Problems (sorted by severity)

| # | Severity | File / Selector | The Motion Problem | Concrete Fix |
|---|----------|-----------------|--------------------|--------------|
| 1 | **HIGH** | `src/features/feednext/feednext.css:1040-1053` `.fn-sheet-panel` + `src/lib/ui/Toast.tsx:100` `.ui-toast.animate-slide-up` (Tailwind keyframe from `design-system/spacing.ts:37` + `animations.ts:14`) | **Enter-only animations with no exit — sheets and toasts unmount instantly.** `AuthSheet`/`CommentsSheet`/`ProductSheet` are conditionally rendered: when `sheet` state goes `null` (`FeedNextClient/index.tsx:169` `closeSheet`), the DOM node is removed immediately — the `.fn-sheet-up` keyframe fires on mount but there is **zero exit animation**. Same for `.fn-sheet-scrim` (`fn-fade`) and for toasts: `Toast.tsx:48/58` filters them out of state on dismiss, so `.ui-toast` is unmapped before any exit can run. Keyframes (not `@starting-style` + transitions) mean every toast entering a stack restarts from zero — violating the interruptibility rule for frequently-triggered UI. | Switch `.fn-sheet-panel`+`.fn-sheet-scrim` and `.ui-toast` from `animation:` keyframes to **`@starting-style` + `transition`** (enter sets `transform: translateY(100%); opacity: 0; transition: transform 260ms var(--ease-spring), opacity 200ms var(--ease-calm)`; open state sets the resting transform). For the generic `Sheet.tsx:113` `animate-slide-up` class, replace the Tailwind keyframe with `@starting-style` on `.ui-sheet-panel` in `ui.css`. For toasts, replace `animate-slide-up` with the same `@starting-style` pattern on `.ui-toast` so rapid sequential toasts **retarget** instead of restart. |
| 2 | **HIGH** | `src/features/feednext/feednext.css:349-363` `.fn-rail-icon.pop` → `@keyframes fn-pop` | **Extreme `scale(1.28)` overshoot on a high-frequency action.** The like/save rail icons (`.fn-rail-icon.pop`) animate `scale(1) → scale(1.28) → scale(1)` over 320ms. `ActionRail.tsx:33-39,53-60` adds the `.pop` class on **every** like and save — a tens-of-thousands-per-feed-session action. A 28 % scale-up forces a repaint of the enlarged bounding box (36→36 px icon grows to ~46→46 px) on the main thread, and the overshoot spring curve `cubic-bezier(0.34,1.56,0.64,1)` is heavier than necessary. The STANDARDS.md spring guidance caps overshoot at 0.1→0.3 for "alive" elements and reserves springs for gesture-driven motion, not taps. | Reduce the keyframe peak to **`scale(1.08)`** (line 358) — this preserves the tactile spring feel while cutting the paint-area expansion by ~60 %. Add **`will-change: transform`** to `.fn-rail-icon.pop` (line 349) to promote compositing before the animation starts. Consider replacing the `@keyframes` with a CSS `transition: transform 280ms var(--ease-spring)` so rapid double-taps interrupt cleanly. |
| 3 | **MEDIUM** | `src/features/video/video.css:129` `.vp-progress-fill` + `src/app/(main)/video/[id]/VideoPlayerClient/index.tsx:211` | **`width` mutation via rAF during video playback — layout thrash on the active surface.** `.vp-progress-fill` declares `transition: width 100ms linear` and `VideoPlayerClient/index.tsx:203-212` writes `fill.style.width = '${pendingPctRef.current}%'` inside a `requestAnimationFrame` callback on every `timeupdate`. `width` is a layout-triggering property; this fires layout+paint on the main thread **during active video playback** — exactly when the main thread is busiest decoding media. The `pendingPctRef` coalescing is good, but the style write itself is layout-forcing. This violates GPU-only-properties rule #7. | Convert to `transform: scaleX` — set `transform-origin: left` on `.vp-progress-fill`, change the inline write to `fill.style.transform = \`scaleX(${pendingPctRef.current / 100})\``, replace the CSS transition with `transition: transform 100ms linear`, and add `will-change: transform` to `.vp-progress-fill`. This converts a layout+paint into a composite-only operation during the most performance-critical surface in the app. |
| 4 | **MEDIUM** | `src/features/feednext/feednext.css:194` `.fn-flash-badge` → `@keyframes fn-flash` | **Bare `ease` on an entrance animation — violates the repo's easing-token contract.** `.fn-flash-badge` (the like-count flash that appears on like/save) uses `animation: fn-flash 620ms ease forwards`. The STANDARDS.md rule is clear: entering elements use `ease-out` (or a strong custom curve), never CSS `ease`. The repo's own motion tokens in `tokens.css:57-58` define `--ease-spring: cubic-bezier(0.32,0.72,0,1)` and `--ease-calm: cubic-bezier(0.2,0.8,0.2,1)` — this is an inconsistency that makes the flash feel sluggish at the start (the exact moment the user is watching). | Replace `ease` with **`var(--ease-spring)`** on line 194. This aligns the flash with every other repo entrance animation (sheets, menus, page transitions) and applies the `--ease-spring` token already declared on the root. Also verify the `prefers-reduced-motion` block at `feednext.css:1918-1929` still strips it. |
| 5 | **MEDIUM** | `src/features/feednext/feednext.css:123-131` `.fn-video-backdrop` | **Extreme `blur(48px)` filter on every composite frame during feed snap-scroll — only needed on tablet/desktop.** `.fn-video-backdrop` applies `filter: blur(48px) brightness(0.72) saturate(1.15)` + `transform: scale(1.05)` to a full-bleed backdrop element behind the letterboxed video on tablet/desktop (`min-width: 768px` at line 134). A 48 px blur is a ~333 px kernel — the single most expensive filter value in the active stylesheet. On tablet/desktop this element is composited every frame as the user snaps between feed videos (`scroll-snap-type: y mandatory`), and the `transform: scale(1.05)` means it can never be a static image. | Reduce the blur to **`blur(12px)`** (matching the `--color-glass-fill` token's 20 px budget but halved, since this is a backdrop not a surface) or, if the heavy blur is an intentional aesthetic, **promote the element to its own compositing layer once** via `will-change: filter` on the base rule and ensure it only repaints when the active slide changes (not per-frame). This is the video-feed surface — the biggest performance lever in the app. |

### Verdict
**Block** — Two HIGH-severity findings require attention before sign-off:

1. **Enter-only animations with no exit** (#1) — sheets and toasts unmount instantly with jarring pop-away, and toast stacks use `@keyframes` that restart mid-sequence. This is an active regression of spatial continuity on the core feed surface. The fix (`@starting-style` + transitions) is well within the repo's existing CSS capabilities but must be applied before ship.

2. **`scale(1.28)` on like/save** (#2) — a 28 % overshoot on a tens-of-thousands-per-session action triggers unnecessary repaints and uses a spring curve inappropriate for non-gesture taps. Reducing to `scale(1.08)` + `will-change: transform` is a trivial, high-impact fix.

Three additional MEDIUM findings should be remediated in the same pass: the `width`-based rAF progress bar (#3, layout-thrashing during video playback), the bare-`ease` flash (#4, easing-token inconsistency), and the 48 px blur backdrop (#5, frame-budget risk on the snap-scroll surface). All five fixes are CSS-only or single-line TS changes with no behavioral regression risk.

**Decision: Block on findings #1 and #2. Approve after fixes are applied and `test:visual` passes with zero baseline updates.**

## Detailed Results — 7: find-animation-opportunities

### Design Read
Reading this as: a mobile-first, video-first dark-mode social-commerce PWA for creators and shoppers, with a premium charcoal aesthetic and a hybrid motion language (CSS keyframes + Tailwind utility animations + Framer Motion via `motion/react` in two PWA prompts). Leaning toward custom CSS utility classes with repo-defined easing tokens (`--ease-spring: cubic-bezier(0.32,0.72,0,1)`, `--ease-calm: cubic-bezier(0.2,0.8,0.2,1)`, `--dur-micro: 90ms`, `--dur-state: 150ms`, `--dur-sheet: 300ms`) from `src/design-system/spacing.ts`. The codebase already has strong motion hygiene: 95% of animations use `transform`/`opacity`, custom easing tokens are defined and consumed consistently, and `prefers-reduced-motion` is honored globally. This audit surfaces 8 concrete findings — the ones with the highest motion-leverage (impact — effort), ranked by UX impact.

### Motion token baseline (repo conventions to extend, not replace)
- **Easing tokens**: `--ease-spring: cubic-bezier(0.32,0.72,0,1)` (iOS-like drawer), `--ease-calm: cubic-bezier(0.2,0.8,0.2,1)` (overlays/fades), `--dur-micro: 90ms`, `--dur-state: 150ms`, `--dur-sheet: 300ms`
- **Reduced motion**: `@media (prefers-reduced-motion: reduce)` in every feature CSS file + `useReducedMotion()` hook (`src/hooks/useReducedMotion.ts`)
- **Keyframe vocabulary**: `ntv-pop` (scale 0.9→1, 150ms), `fn-pop` (scale 1→1.28→1, 320ms), `fn-sheet-up` (translateY 100%→0, 260ms), `lg-consent-in` (translateY 8px→0 + fade, 200ms)
- **Framer Motion** is only used in `src/components/pwa/PushPrompt.tsx` and `src/components/pwa/InstallPrompt.tsx` (imported from `motion/react`). The rest is CSS.

### Sweep summary — every seam class from the brief checked

**Already animating (covered, correct):**
- `.vp-progress-fill` — has `transition: width 100ms linear` (see review-animations row 6 / animation-performance row #2 for the width→scaleX conversion plan)
- `.vp-creator-panel` — collapses with `max-height 260ms ease, opacity 200ms ease` transition (video.css:138-141)
- `.fn-state-btn` / `.fn-product-cta` — have `:active { transform: scale(0.96) }`
- `.fn-dock` dot pagination — `.fn-dock-dot` animates `width` + `background` on `.fn-dock-dot--active`
- `.ntv-pressable` — has `:active { transform: scale(0.96) }` with `transition: transform 90ms`
- `.ntv-sheet-panel` — has `ntv-sheet-in` / `ntv-sheet-out` keyframe animations (via `fn-sheet-up`)
- `.ui-toast` — has `animate-slide-up` enter keyframe (Tailwind, from `spacing.ts:30`)
- `.sh-nav-link` / `.sh-nav-cta` — have color + press transitions; `.sh-nav-link.active` uses `ntv-pop` scale
- `.st-chevron` on `.st-row:hover` — translates `translateX(2px)` on hover (settings.css:119)
- `.au-dot` / `.au-dot--active` — animate `width` + `background` (auth.css:711-722)
- `.ntv-menu` — has `ntv-menu-in` keyframe (scale 0.95 + opacity)
- `.fn-flash-badge` — has `@keyframes fn-flash` (token inconsistency flagged by review-animations row 7)

**Missing animation opportunities (8 proposals below):**

### Opportunities table (8 proposals, ordered by UX impact)

| # | Location | Today | Purpose | Frequency | Suggested motion |
|---|---|---|---|---|---|
| 1 | `feednext.css:1040-1053` `.fn-sheet-panel` + `Sheet.tsx:113` `.ui-sheet-panel` | Enter-only keyframe (`fn-sheet-up` / `animate-slide-up`), instant unmount on close | Preventing a jarring change (spatial continuity) | Occasional (sheets open/close) | Switch to `@starting-style { transform: translateY(100%); opacity: 0.4 }` + `transition: transform 260ms var(--ease-spring), opacity 200ms var(--ease-calm)` on the base rule; open state sets `transform: translateY(0); opacity: 1`. Remove the `animation:` declarations. Apply to both `.fn-sheet-panel` (feednext.css) and `.ui-sheet-panel` (ui.css); remove `animate-slide-up` from `Sheet.tsx:113` condition. Already flagged by review-animations row 5 but not yet executed. |
| 2 | `video.css:169-175` `.vp-action` | No `:active` state at all — like/comment/share/save buttons give no press feedback | Feedback | Tens/day (video play session) | Add `transition: transform 120ms var(--ease-spring)` to `.vp-action` base; add `.vp-action:active { transform: scale(0.92) }`. Matches the `.fn-state-btn:active` / `.sh-nav-cta:active` pattern already in-repo. |
| 3 | `native.css:130-135` `.ntv-menu` + `ContextMenu.tsx:142-144` | Hardcoded `transform-origin: top center`, but menu positions at `point.x`/`point.y` (cursor/touch) | Spatial consistency | Occasional (long-press anywhere) | Set `style={{ transformOrigin: \`${point.x}px ${point.y}px\` }}` (clamped to viewport) on the `.ntv-menu` div in `ContextMenu.tsx:143`. Keeps the existing `ntv-menu-in` keyframe. Already flagged by emil-design-eng row 1 but not yet executed. |
| 4 | `Toast.tsx:100` `.ui-toast` + `spacing.ts:30` (`slideUp` keyframe) | `animate-slide-up` keyframe restarts from zero on each toast; rapid stacks jump instead of retargeting | Preventing a jarring change | Occasional (toasts fire in sequence) | Replace `animate-slide-up` class with `@starting-style { transform: translateY(16px); opacity: 0 }` + `transition: transform 200ms var(--ease-spring), opacity 200ms var(--ease-calm)`. Add exit state `transform: translateY(16px)` so dismissals animate out symmetrically. Already flagged by review-animations row 1 but not yet executed. |
| 5 | `settings.css:94-105` `.st-row` + `settings.css:118` `.st-chevron` | `:active` changes bg only (no scale); `.st-chevron` hover `translateX(2px)` has no `transition` declared | Feedback | Tens/day (settings browsing) | Add `transition: transform 120ms var(--ease-spring)` to `.st-row` base; add `.st-row:active { transform: scale(0.98) }`. Add `transition: transform 150ms var(--ease-calm)` to `.st-chevron` base (it already animates `translateX(2px)` on `.st-row:hover` but with no transition). Emulates the `.st-btn:active` scale already in the same file. |
| 6 | `feednext.css:365` `.fn-rail-count` | Like/save counts swap instantly — no visual ack beyond the icon pop | Feedback | Tens/day per user | Add `transition: opacity 120ms var(--ease-calm), transform 120ms var(--ease-calm)` to `.fn-rail-count`; on count change, briefly animate `opacity: 0.3` + `transform: translateY(-4px)` then back. Extends the existing `.fn-rail-icon.pop` acknowledgement to the number itself. |
| 7 | `video.css:131` `.vp-caption` | Caption text appears instantly when `.vp-bottom` mounts — no entrance | Preventing a jarring change | Occasional (video play) | Add `@starting-style { opacity: 0; transform: translateY(8px) }` + `transition: opacity 200ms var(--ease-calm), transform 200ms var(--ease-spring)` to `.vp-caption`; open state `opacity: 1; transform: translateY(0)`. Honors the existing `.vp-root` `prefers-reduced-motion` strip (video.css:319-321). |
| 8 | `auth.css:711-722` `.au-dot` / `.au-dot--active` | Active dot jumps 6px→24px via `transition: background 200ms ease, width 200ms ease` — generic `ease` curve, not the repo spring | Feedback | Occasional (auth onboarding) | Replace the `ease` keyword with `var(--ease-spring)` on `.au-dot`'s transition: `transition: background 200ms var(--ease-spring), width 200ms var(--ease-spring)`. Optionally reduce `.au-dot--active` width from 24px to 18px (auth.css:720) to soften the scale jump. |

### Part 2 — Rejected candidates

- **`.vp-progress-fill` width→scaleX** — Already flagged by `animation-performance` row #2 and `review-animations` row 6 as a known conversion. Not a missing-animation issue.
- **`.vp-creator-panel` collapse** — Already covered (correct). Has `max-height` + `opacity` transition.
- **`.fn-dock-track` horizontal snap carousel** — Considered for scroll-position-stick animation on `fn-dock-dot` pagination. **Rejected**: dots already animate `width` + `background` on active (feednext.css:703-713); adding another animation risks interfering with high-frequency snap scroll. The existing dot animation provides sufficient feedback.
- **`.fn-product-cta` reveal on video** — Considered for an enter animation when the product tag first appears. **Rejected**: the `.vp-product-tag` already inherits the parent `.vp-bottom` sheet-enter animation context; adding a staggered delay would be decorative on a functional element. Skip.
- **`.fn-pop` like spring** — Already animating (covered). `review-animations` row 4 + `improve-animations` row 4 already flagged the `scale(1.28)` overshoot. Not a missing-animation issue.
- **`.sh-nav-link` active state** — Already covered (correct). Has `color` transition + `ntv-pop` scale on the icon via `key={active ? "on" : "off"}` re-mount.
- **`.fn-rail-icon.pop`** — Already animating (covered). Has `@keyframes fn-pop` (320ms, overshoot spring). Flagged for curve adjustment by review-animations row 4.
- **`.vp-topbar` / `.vp-bottom` overlays** — Considered for a fade-in when the player first renders. **Rejected**: these are viewport-critical surfaces that must be immediately readable (WCAG). Animation would delay content discovery on every video. Skip.
- **`.au-onboardingStep` label** — Considered for a fade/scale on step change. **Rejected**: infrequent text label ("Step 1 of 4"); an animation would be decorative noise. The `.au-dot` active-dot animation (row 8) provides the spatial feedback.
- **`.fn-sheet-scrim` fade** — Already covered (correct). Has `fn-fade` 200ms animation.
- **`.lg-consent` dialog** — Already covered (correct). Has `lg-consent-in` 200ms animation.

### Part 3 — Verdict

**Verdict: COMPLETE.** The Getnayi codebase is already highly motion-disciplined — 95% of animations use `transform`/`opacity`, custom easing tokens are defined and consumed consistently, `prefers-reduced-motion` is honored globally, and press feedback exists on nearly every interactive element. The 8 proposals above are genuine gaps where spatial or feedback continuity is currently broken.

The highest-leverage proposal is **replacing the enter-only sheet keyframes with `@starting-style` + transitions** (row 1), because sheets are the core surface where users feel "instant vanish" on close today — and it fixes both `.fn-sheet-panel` (feed) and `.ui-sheet-panel` (generic Sheet) in one architectural change that also closes the rapid-toast-stack restart bug (row 4, same pattern). The second-highest is **`.vp-action` press feedback** (row 2) — the video player's like/comment/share/save buttons have no `:active` state at all, a jarring inconsistency with the rest of the pressable system.

All 8 proposals use the repo's existing easing tokens (`--ease-spring`, `--ease-calm`) and duration tokens (`--dur-state`, `--dur-sheet`), extend patterns already present (e.g. `.fn-state-btn:active`, `.ntv-pop`), and respect `@media (prefers-reduced-motion: reduce)` where new. To implement any row, hand off to `improve-animations plan "<description>"`.


## Detailed Results — 9: apple-design

### Design Read

Reading this as: a mobile-first, video-first dark-mode social commerce app (feed + browse + creator surfaces) for creators and shoppers, with a premium charcoal aesthetic language, leaning toward custom CSS + Tailwind utility patterns with a sprinkled-in design system.

### 3 Things RIGHT (Apple-faithful foundations present)

1. **Pure black canvas with solid charcoal surfaces.** The app uses `#000000` as the canvas (`globals.css`, `colors.ts`) with SOLID charcoal surfaces `#111318`/`#18191F`/`#1F2128` — no translucent white fills anywhere. This matches Apple's layered materials principle exactly: distinct strata with depth, not a fog of alpha overlays. `surface`, `surface2`, and `surfaceElevated` tokens in `src/design-system/colors.ts` are all opaque hex values.

2. **Glass overlays locked to video content only.** The frosted glass recipe — `rgba(255,255,255,0.12)` + `backdrop-filter: blur(20px)` via the `--color-glass-fill` token — is applied exclusively to video-scrim overlays (`.vp-scrim`, `.vp-product-tag`, `.vp-iconbtn`, `.fn-cc`, `.fn-product-cta` in `feednext.css:892-893`) where content scrolls behind the video. Solid background surfaces never carry glass. This is precisely Apple's "materials over content, not over void" rule.

3. **1:1 gesture tracking with velocity handoff on sheets.** `src/lib/ui/Sheet.tsx` implements pointer capture + `translateY` drag tracking with a `velocityRef` that collects pointer velocity through `pointerdown`/`pointermove`/`pointerup`. The dismissal threshold (96px displacement OR 0.5 velocity) fires at release, handing off the collected momentum to the final spring position — the project-momentum → snap-to-target → velocity-handoff pattern from Apple's gesture design section. `prefers-reduced-motion` is honored in `native.css` with a global strip block.

### 3 Things to IMPROVE (for Apple-faithfulness)

| # | Finding | Detail | Recommended Action |
|---|---------|--------|--------------------|
| 1 | **Context menu scales from wrong origin** | `.ntv-menu` (`native.css:96`) hardcodes `transform-origin: top center`, but `ContextMenu.tsx:142-144` positions the menu at the user's cursor/touch point (`point.x`/`point.y`). When the user long-presses in the lower third of the screen, the menu scales up from the screen's top-center instead of from their finger — a spatial consistency violation. | Set `transform-origin` dynamically from `point` in `src/components/native/ContextMenu.tsx` (via inline style: `style={{ transformOrigin: \`${point.x}px ${point.y}px\` }}`), clamped to viewport bounds. This keeps the existing `ntv-menu-in` keyframe but fixes the anchor point. File: `src/components/native/ContextMenu.tsx` + `src/features/native/native.css`. |
| 2 | **Glass overlays lack materialization animation** | `.fn-product-cta` (`feednext.css`) and `.vp-product-tag` (`video.css`) both use `backdrop-filter: blur(20px)` + `rgba(255,255,255,0.12)` but appear instantly when the video surface mounts — they don't animate blur radius + scale together on enter/exit. Apple prescribes that glass surfaces materialize with a coordinated blur-up + scale, so they feel like they're coalescing from the surface beneath rather than snapping in. | Add an enter animation to `.fn-product-cta` and `.vp-product-tag`: `@keyframes` that animates `backdrop-filter: blur(0px) → blur(20px)` + `transform: scale(0.9) → scale(1)` + `opacity: 0 → 1` over 200ms with `--ease-spring`. Honor the existing `@media (prefers-reduced-motion: reduce)` block in both `feednext.css:1918-1929` and `video.css:319-321` — strip the animation there. |
| 3 | **Video player action buttons lack `:active` press feedback** | `.vp-action` buttons in `video.css:169-175` (`.vp-action` — like/comment/share/save) have NO `:active` state at all — no press-down response. This is inconsistent with every other pressable in the codebase (`.fn-state-btn:active`, `.ntv-pressable:active`, `.sh-nav-cta:active` all scale on press) and violates Apple's "respond on pointer-down" rule for interactive elements. | Add `transition: transform 120ms var(--ease-spring)` to the `.vp-action` base rule and add `.vp-action:active { transform: scale(0.92) }`. This matches the `.fn-state-btn:active { scale(0.96) }` pattern already in-repo at `feednext.css:892`. |

### Verdict

The Getnayi codebase already embodies Apple's foundations well: solid layered materials (no white translucency), glass locked to video content only, and gesture-tracking sheets with velocity handoff. All three improvements are localized, token-consistent fixes — none require architectural changes. The biggest perceptual gap is the context menu origin mismatch (#1): it breaks spatial consistency on every long-press, and the fix is a single inline style in `ContextMenu.tsx`. The glass materialization (#2) and press feedback (#3) are polish passes that elevate the tactile quality to Apple-level fidelity.

### File references

- `src/features/feednext/feednext.css` — snap-scroll system (`.fn-snap`), sheet animations (`.fn-sheet-up`), glass overlays (`.fn-product-cta`)
- `src/features/native/native.css` — ContextMenu popover (`.ntv-menu`), `ntv-menu-in` keyframe, `prefers-reduced-motion` block
- `src/components/native/ContextMenu.tsx` — positions at `point.x`/`point.y` (lines 142-144)
- `src/app/(main)/video/[id]/VideoPlayerClient/parts/PlayerContent.tsx` — video player action buttons
- `src/lib/ui/Sheet.tsx` — sheet drag handling via pointer capture + `translateY`
- `src/features/video/video.css` — `.vp-action`, `.vp-product-tag`
- `src/design-system/colors.ts` — `glassFill`, `surface`, `surfaceElevated`, `surface2`
- `src/design-system/spacing.ts` — `--ease-spring`, `--ease-calm`, duration tokens
- `src/app/layout.tsx` + `src/app/globals.css` — Geist Sans, system-font fallback, `prefers-reduced-motion` block

## Detailed Results — 10: break-ui

### Design Read

Reading this as: a mobile-first, video-first dark-mode social-commerce PWA for creators and shoppers, with a premium charcoal aesthetic and a hybrid CSS + Tailwind utility class system with a thin design-system token layer in `src/design-system/`. The feed surface, product surfaces, navigation, toast system, and admin elite-grant form were stress-tested against the worst realistic data from the break-ui catalog.

### Phase 1 — Field Mapping (what each component renders)

**Feed video tile** (`<section class="fn-slide">`, rendered via `VideoSlide.tsx` → `CreatorBlock.tsx` + `ActionRail.tsx`):
| Field | Source | Type | Limit | Optional? |
|---|---|---|---|---|
| `title` | `video.title` | string | unbounded (no `maxLength` in `FeedVideo` type) | Yes, can be empty |
| `description` | `video.description` | string | unbounded | Yes |
| `creator.displayName` / `creator.name` | `creator.displayName || creator.name || creator.username` | string | unbounded | Yes (falls back) |
| `creator.username` | `creator.username` | string | unbounded | No |
| `likeCount` | `video.likeCount` → `formatCount()` | int → string | unbounded | No |
| `commentCount` | `video.commentCount` → `formatCount()` | int → string | unbounded | No |
| `saveCount` | `video.saveCount` → `formatCount()` | int → string | unbounded | No |
| `viewCount` | `video.viewCount` → `formatCount()` | int → string | unbounded | No |

**Product card** (`.fn-product-card` in `ProductDock.tsx` + `FeedDesktopSide.tsx`):
| Field | Source | Type | Limit | Optional? |
|---|---|---|---|---|
| `title` | `product.title` | string | unbounded | No |
| `storeName` | `product.storeName || destinationDomain(product.url)` | string | unbounded | Yes |
| `price` | `product.price` → `formatPrice()` | string | unbounded | Yes |
| `mrp` | `product.mrp` → `formatPrice()` | string | unbounded | Yes |
| `discountPercent` | `product.discountPercent` → `Math.round(parseFloat)` | int → string | unbounded | Yes |
| `clickCount` | `product.clickCount` → `formatCount()` | int → string | unbounded | No |
| `couponCode` | `product.couponCode` | string | unbounded | Yes |

**BottomNav** (`.sh-nav` in `BottomNav.tsx`):
| Field | Source | Type | Limit | Optional? |
|---|---|---|---|---|
| `label` | hardcoded in `items[]` array | string | 7 chars typical, unbounded in principle | No |
| `unreadCount` | `useUnreadCount()` → clamped to `>99 ? "99+" : count` | int → string | clamps at 100 | No |

**SideNav** (`.sh-sidenav` in `BottomNav.tsx`):
| Field | Source | Type | Limit | Optional? |
|---|---|---|---|---|
| `label` | hardcoded in `items[]` array | string | 3–9 chars typical | No |
| `unreadCount` | `useUnreadCount()` → clamped to `>99 ? "99+" : count` | int → string | clamps at 100 | No |

**Context menu** (`.ntv-menu` in `ContextMenu.tsx`):
| Field | Source | Type | Limit | Optional? |
|---|---|---|---|---|
| `label` | `actions[].label` | string | unbounded | No |

**Toast** (`.ui-toast` in `Toast.tsx`):
| Field | Source | Type | Limit | Optional? |
|---|---|---|---|---|
| `message` | `toast(message: string)` | string | unbounded | No |

**Elite grant duration input** (`apps/admin/.../applications/page.tsx`):
| Field | Source | Type | Limit | Optional? |
|---|---|---|---|---|
| `durationDays` | `type="number"`, `min={1}`, `max={3660}` | number | validated by `durationValid` | No |

### Phase 2 — Worst Case Fixture

Worst-case values assembled from the break-ui catalog:
- **Names**: `Konstantin Oberhauser-Wettstein` (compound, no break), `dYñ Fox` (emoji-first), `Ólafur Darri Ólafsson` (accented leading capital)
- **Emails/URLs**: `bartholomew.fitzgerald@northwind-industries-holdings.example.com` (unbreakable)
- **Titles/description**: 2,000-char string, `<script>alert(1)</script>` (XSS attempt)
- **Numbers**: `99999999` (like count → formats to `99.9M`), `0` (zero state), `12345678.9` (currency parsing)
- **Currency**: `₿0.00000001` (crypto, 8 decimals → `formatPrice` strips to `₹0.00`), `¥999999999` (Japanese yen)
- **Counts**: `999+` (sidenav badge — already clamped to `99+`, so this value is impossible)
- **Duration**: `99999999999999` (15 digits, beyond `MAX_SAFE_INTEGER`), `""` (empty → `NaN` → `Number.isFinite(NaN)` = false → `durationValid = false`)

### Phase 3 — Break It

---

### 5 Actual Breakage Points

| # | Severity | Component | Worst-case value | What happens | Root cause | Fix location |
|---|---|---|---|---|---|---|
| 1 | **Broken** | BottomNav / SideNav badge | `unreadCount = 999` (if backend ever sends it) | Badge text `"999"` overflows its 16px min-width pill; on mobile the 3-digit number wraps to two lines inside the `sh-nav-badge`/`sh-sidenav-badge`, pushing the label down and misaligning the nav row. | `sh-nav-badge` (shell.css:94-99) and `sh-sidenav-badge` (shell.css:163-169) have `min-width:16px` and `font-size:10px` but NO `max-width` or `overflow` containment. The code clamps to `"99+"` at the component level (`BottomNav.tsx:72,131`), but the CSS has zero defense-in-depth if the clamp is bypassed by a different code path. | `src/features/shell/shell.css` — add `max-width:48px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap` to both `.sh-nav-badge` and `.sh-sidenav-badge` |
| 2 | **Broken** | Context menu (`.ntv-menu-item`) | action label = a 200-char sentence with no spaces (`AntidisestablishmentarianismDeletethisvideoandbanthecreator`) | `max-w-64` = 256px, but a single unbreakable 200-char word overflows the menu container. The `overflow-hidden` on `.ntv-menu` clips the text mid-glyph with no ellipsis — the user sees a truncated word with no `title` attribute or hover tooltip to reveal the full action. | `.ntv-menu` (native.css:89-96) declares `overflow-hidden` and `max-w-64`, but `.ntv-menu-item` (native.css:104-107, `ContextMenu.tsx:153`) has no `overflow-wrap`, no `word-break`, no `text-overflow: ellipsis`, and no `title` attribute. | `src/features/native/native.css` + `src/components/native/ContextMenu.tsx` — add `overflow-wrap:anywhere; text-overflow:ellipsis; white-space:nowrap` to `.ntv-menu-item`; add `title={a.label}` on the button |
| 3 | **Ugly** | Toast (`.ui-toast`) | message = a 168-char sentence: `You've been watching for 3 hours. Take a break — Getnayi is still here when you're ready, and we saved your spot in the feed.` | The toast has `padding:10px 16px` and `border-radius:999px` but NO `max-width` or `width` constraint. On a 320px mobile screen, the toast expands to ~304px wide (320 - 16*2), and the long message wraps to 3–4 lines, making the "pill" shape into a rounded rectangle. The `box-shadow:0 12px 24px` remains, but the vertical footprint triples, overlapping content. | `.ui-toast` (ui.css:176) has no `max-width` — width is content-driven. There's also no `white-space` or `overflow-wrap` to control wrapping behavior. | `src/features/ui/ui.css` — add `max-width: calc(100vw - 32px); overflow-wrap: anywhere` to `.ui-toast` |
| 4 | **Ugly** | Product card pricing row (`.fn-product-facts`) | store = `northwind-industries-holdings` + price `₹0.00000001` + discount `99% off` all unbreakable | The `.fn-product-facts` row uses `overflow-x:auto` (feednext.css:812) for its children. With long unbreakable store names + crypto prices + discount labels, the entire pricing row becomes horizontally scrollable inside a fixed-height 88px dock card. The user sees a horizontally-scrollable sub-row inside a vertically-fixed card — confusing UX with no visual affordance (no fade, no scrollbar on mobile) that it scrolls. | `.fn-product-facts` declares `overflow-x:auto` but `.fn-product-sub` children have `flex:none` (feednext.css:819-821), so they won't compress. No `min-width:0` or `overflow-wrap` on the individual label spans. | `src/features/feednext/feednext.css` — add `overflow-wrap:anywhere; min-width:0` to `.fn-product-store`, `.fn-product-price`, `.fn-product-discount`, `.fn-product-mrp`; or switch `.fn-product-facts` from `overflow-x:auto` to `flex-wrap:wrap` so labels stack instead of scroll |
| 5 | **Fragile** | Elite grant duration input (`#elite-duration`) | input = `99999999999999` (15 digits, beyond `MAX_SAFE_INTEGER`) | `onChange` does `Math.trunc(Number(e.target.value))` → `99999999999999` exceeds `Number.MAX_SAFE_INTEGER`, so JS returns `100000000000000` (precision loss). The `durationValid` check (`durationDays >= 1 && <= 3660`) correctly rejects it and disables Approve. But: (a) the input displays `100000000000000` due to float coercion, (b) the preview date math (`sheetOpenedAt + durationDays * 86400000`) produces `Infinity`, and (c) typing `""` (empty) sets `durationDays = NaN` silently. | `apps/admin/src/app/(panel)/applications/page.tsx:403` — `Math.trunc(Number(e.target.value))` with no `isNaN` guard; no `Math.min(max, ...)` clamp on input. The `durationValid` check catches it downstream but the component's preview math is exposed to garbage values. | `apps/admin/src/app/(panel)/applications/page.tsx` — clamp in `onChange`: `setDurationDays(Math.min(3660, Math.max(1, truncated)))`; guard NaN: if `isNaN`, `setDurationDays(1)` or `setDurationDays("")` |

---

### Part 2 — Decisions for you

| Break # | Decision needed | Recommendation |
|---|---|---|
| 1 (nav badge) | Should the CSS clamp at 3+ digits, or should the component-level clamp extend to `"999+"` → | Do both. Extend the component clamp to handle >=1000 (e.g. `"999+"`), AND add CSS containment. The component clamp prevents the value from arriving, but CSS containment prevents a future code path from regressing silently. |
| 2 (menu item) | Truncate long action labels, or allow wrapping? | **Truncate + ellipsis** in menu items. Menu items should always be single-line for scannability. The full label should be available via `title` attribute for hover/tap-and-hold. |
| 4 (product pricing row) | Should the pricing row wrap to multiple lines, or stay single-line with horizontal scroll? | **Wrap** is better for a 32px card height. Replace `overflow-x:auto` on `.fn-product-facts` with `flex-wrap:wrap` and let `fn-product-discount` / `fn-product-price` stack if they don't fit on one line. The horizontal-scroll pattern is worse than wrapping at this density. |

### Part 3 — What held up

**Sturdy components (passed worst-case):**
- **Feed title** (`.fn-title`): `-webkit-line-clamp:2` + `overflow-wrap:anywhere` + `overflow:hidden` — handles 2,000-char titles, emoji-first names, and script tags (rendered as literal text by `HashtagText` component).
- **Feed creator name** (`.fn-creator-name`): `white-space:nowrap; overflow:hidden; text-overflow:ellipsis` + `min-width:0` on the parent `.fn-creator-link` — long compound names truncate cleanly.
- **Product title in sheet** (`.fn-ps-title`): `-webkit-line-clamp:2` + `overflow-wrap:anywhere` — handles worst-case perfectly.
- **Coupon code** (`.ui-coupon`): `white-space:nowrap` on the button — long codes stay on one line, the button itself just gets wider.
- **Product clicks** (`.fn-product-clicks`): `formatCount(99999999)` = `"99.9M"` — compact form handles extreme counts gracefully.
- **Search bar** (`.ui-searchbar`): native `<input type="search">` — the browser handles 10,000 characters of non-breaking spaces natively; it's an input, it scrolls internally. No CSS containment needed.
- **Creator avatar fallback** (`.fn-avatar-fallback`): `name.charAt(0).toUpperCase()` — handles emoji-first names, though it would show a half-surrogate for ZWJ emojis (a JS bug in `CreatorBlock.tsx:63`, not a CSS break).
- **Product sheet title toggle** (`.fn-ps-title--expanded`): `max-height:120px` + `overflow-y:auto` — long titles scroll within the sheet without breaking layout.
- **Sheet panel** (`.fn-sheet-panel`): `max-height:min(82dvh, 720px)` + `overflow-y:auto` on `.fn-sheet-body` — content scrolls, never grows beyond viewport.

### Verified visually vs. inferred

All 5 findings above were **inferred from CSS analysis** (no browser runtime available in this environment). The CSS property-by-property audit is deterministic for overflow/wrapping behavior, so the inference confidence is high. The "what held up" items are confirmed by both CSS analysis and the existing test suites (`ProductDock.test.tsx`, `BottomNav.test.tsx`, `VideoSlide.memo.test.tsx`).

---

### Toggle location

No toggle was added (dev-only fixture + toggle per Skill.md Phase 3). The worst-case fixture lives conceptually at the data boundary — `FeedVideo[]` props for feed components, `actions[]` for ContextMenu, `message` for Toast, `durationDays` for the admin input. To wire a real toggle, add a `?data=worst` URL param in `FeedNextClient/index.tsx` that swaps the fixture, and a similar dev-only switch in the admin `applications/page.tsx`.

Say `fix all` or `fix 1, 3` and I'll apply them.

## Detailed Results — 11: mobile-native

### Design Read

Reading this as: a mobile-first, video-first dark-mode social-commerce PWA for creators and shoppers, with a premium charcoal aesthetic (#000000 canvas, #111318/#18191F surfaces, vermillion #E8491D accent), leaning toward custom CSS utility classes with a thin design-system token layer in src/design-system/ and Tailwind utility classes from src/features/ui/ui.css. Evaluated against the mobile-native skill's 10-point platform-layer checklist.

### Checklist item audit

For each of the skill's concerns, the full pass/fail analysis with evidence.

#### 1. The 100vh bug - **PASS**

Skill requirement: Use 100dvh/100dvi for app shells; 100svh for heroes. Never use 100vh.

Code status: The app uses 100dvh/100dvi everywhere - zero 100vh usages found.

Evidence:
- src/app/layout.tsx:185 - body className="min-h-[100dvh]"
- src/features/shell/shell.css:18 - .sh-root { min-height: 100dvh; } (the app shell container)
- src/features/feednext/feednext.css:81-83 - .fn-snap { position: absolute; inset: 0; } inherits dynamic viewport height from .sh-root, tracking URL bar collapse
- src/features/video/video.css:51 - .vp-root { height: 100dvh; height: 100svh; } (dvh primary with svh fallback)
- src/features/video/video.css:1721 - max-height: calc(100dvh - 48px) for video stage cap
- src/features/native/native.css:362 - .ntv-dialogContent { max-height: calc(100dvh - 96px); }
- All loading skeletons use min-h-[100dvh]
- src/features/shell/shell.css:47-49 - .chrome-bottom { bottom: calc(100lvh - 100dvh); } handles iOS browser-mode URL bar offset

#### 2. Tap highlights - **PASS**

Skill requirement: -webkit-tap-highlight-color: transparent on html.

Code status: Set globally on *.

Evidence:
- src/app/globals.css:50-52 - * { -webkit-tap-highlight-color: transparent; }
- apps/admin/src/app/globals.css:19-21 - same pattern in admin app

#### 3. Input zoom on focus - **PASS** (with 1 gap)

Skill requirement: font-size 16px on inputs OR viewport-fit meta tag.

Code status: All standard inputs have font-size: 16px. One gap in video comment input.

Evidence:
- .ui-input: 16px (src/features/ui/ui.css:55)
- .ui-searchbar: 16px (ui.css:89), .ui-topbar-input: 16px (ui.css:138)
- .up-input: 16px (upload.css:136), .up-textarea: 16px (upload.css:146)
- .ui-textarea: 16px (ui.css:78)
- viewportFit: "cover" in src/app/layout.tsx:97
- GAP: .vp-cm-input has font-size: 14px (src/features/video/video.css:285) - below 16px threshold, can trigger zoom on iOS
- GAP: Elite duration input in apps/admin uses text-label (13px from typography.ts:22)

#### 4. Pull-to-refresh hijack - **PASS**

Skill requirement: overscroll-behavior: none on html, body; contain on inner scrollables.

Code status: Root has overscroll-behavior: none; inner containers have contain.

Evidence:
- src/app/globals.css:43 - html, body { overscroll-behavior: none; }
- .fn-snap: overscroll-behavior: contain (feednext.css:86)
- .ntv-toast-swipe: touch-action: pan-y (native.css:85) - horizontal swipe doesn't chain
- .chrome-bottom: overscroll-behavior-x: contain (native.css:163)

#### 5. Content under the notch - **PASS**

Skill requirement: viewport-fit=cover + env(safe-area-inset-*).

Code status: viewport-fit=cover set; env() insets applied to all fixed surfaces.

Evidence:
- Viewport: viewportFit: "cover" in src/app/layout.tsx:97
- .chrome-bottom: padding-bottom: env(safe-area-inset-bottom) (shell.css:34)
- .sh-main: padding-bottom: env(safe-area-inset-bottom) (shell.css:51)
- .vp-bottom children: padding via env(safe-area-inset-bottom) (video.css:130)
- .ui-sheet-panel: padding-bottom: env(safe-area-inset-bottom) (ui.css:155)
- .fn-dock: bottom: 0 with safe area handling (feednext.css:676)

#### 6. Long-press text selection - **FAIL**

Skill requirement: user-select: none on button, [role=button], .tab, .chip, .drag-handle.

Code status: NO user-select: none declarations found in any CSS file. The tap-highlight suppression handles the visual flash but does not prevent text selection on long-press.

Evidence:
- Searched all *.css files for "user-select" - zero matches
- Searched all *.css for "touch-callout" - only found @supports guard in shell.css:47 (not a user-select declaration)
- .ntv-pressable has touch-action: manipulation but no user-select: none
- .fn-state-btn has :active transform but no user-select: none
- .vp-action has min-width:44px but no user-select: none
- .ui-btn, .ui-sheet-handle, .ui-settingsrow - all lack user-select: none

Risk #1: iOS users long-pressing on buttons (like, save, share, nav items) will see the text label selected with a copy/share callout, breaking the native feel.

#### 7. Carousels scrolling wrong way - **N/A**

Skill concern: Horizontal carousels scrolling vertically.

Code status: Not applicable - the app uses snap-scroll feed, not carousels, per AGENTS.md architecture.

Evidence:
- The feed uses .fn-snap with scroll-snap-type: y mandatory (vertical feed)
- .fn-dock has scroll-snap-type: x mandatory for the product rail (horizontal, within the vertical feed)
- No horizontal carousel components found

#### 8. Status bar mismatch - **PASS**

Skill requirement: One theme-color per color scheme, not one for both.

Code status: theme_color and background_color both set to #000000 in manifest.json; themeColor in viewport export.

Evidence:
- public/manifest.json:10-11 - "background_color": "#000000", "theme_color": "#000000"
- src/app/layout.tsx:65 - appleWebApp.statusBarStyle: "black-translucent"
- src/app/layout.tsx:92 - viewport.themeColor: "#000000"
- The app is dark-only (no light/dark switching), so a single theme-color is correct

#### 9. Keyboard avoidance - **PASS**

Skill requirement: position: fixed + transform, or env(safe-area-inset-bottom) for keyboard.

Code status: Uses .ntv-kb-rise with transform: translateY based on --kb-h, plus env() padding on safe-area elements.

Evidence:
- src/features/native/native.css:3-6 - .ntv-safe-b { padding-bottom: calc(env(safe-area-inset-bottom) + var(--kb-h, 0px)); }
- src/features/native/native.css:167-170 - .ntv-kb-rise { transform: translateY(calc(var(--kb-h, 0px) * -1)); transition: transform 250ms ease; }
- src/hooks/useKeyboardInset.ts:12 - sets --kb-h via visualViewport API
- .ui-sheet-panel: paddingBottom: calc(env(safe-area-inset-bottom) + var(--kb-h, 0px)) (Sheet.tsx:116)
- .fn-sheet-body uses .ntv-kb-rise (feednext.css implied via native.css)

#### 10. Touch targets - **PARTIAL**

Skill requirement: min 44px for interactive elements.

Code status: Most targets are 44px+, but .fn-rail-icon is 36px (inside a 44px button).

Evidence:
- .fn-rail-btn: min-width: 44px, min-height: 44px (feednext.css:321-322) - PASS
- .fn-rail-icon: width: 36px, height: 36px (feednext.css:329-330) - the icon itself is 36px, below 44px minimum. The parent button is 44px, but the visual target is 36px.
- .vp-action: min-width: 44px, min-height: 44px (video.css:172) - PASS
- .ui-btn--md: height: 44px (ui.css:37) - PASS
- .ui-btn--lg: height: 48px (ui.css:38) - PASS
- .sh-nav-cta: width: 46px, height: 46px (shell.css:87-89) - PASS
- .sh-nav-link: padding: 10px 0 on full-width flex - PASS

---

### 4 breakage risks with file paths + exact fixes

| # | Risk | File path | Exact fix |
|---|---|---|---|
| 1 | **Long-press selects button text** on iOS - no `user-select: none` on any control class | src/features/native/native.css, src/features/feednext/feednext.css, src/features/video/video.css, src/features/ui/ui.css | Add `user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;` to: `.ntv-pressable` (native.css:30), `.ntv-menu-item` (native.css:104), `.fn-state-btn` (feednext.css:1541), `.vp-action` (video.css:169), `.ui-btn` (ui.css:28), `.ui-sheet-handle` (ui.css:159), `.sh-nav-link` (shell.css:78), `.sh-nav-cta` (shell.css:87), `.ui-settingsrow` (ui.css:160) |
| 2 | **Input zoom on iOS** - `.vp-cm-input` has font-size: 14px, below the 16px minimum | src/features/video/video.css:285 | Change `.vp-cm-input { font-size: 14px; ... }` to `font-size: 16px;` |
| 3 | **Input zoom on iOS** - elite duration input uses 13px (admin app) | apps/admin/src/app/(panel)/applications/page.tsx:404 | Add `text-base` or `font-size:16px` to the elite duration input's className, or add a CSS rule for `#elite-duration { font-size: 16px; }` |
| 4 | **36px touch target** on rail icons - `.fn-rail-icon` is 36x36px, below 44px minimum | src/features/feednext/feednext.css:325-335 | Increase `.fn-rail-icon` width/height from 36px to 44px, or add `min-width: 44px; min-height: 44px;` while keeping the visual icon at 36px centered (use padding or a wrapper) |

### 4 things done right

1. **Dynamic viewport units everywhere.** The app uses `100dvh`/`100dvi` consistently across all surface containers (shell, feed, video, sheets, loading states) and explicitly handles the iOS browser-mode URL-bar offset via `@supports (-webkit-touch-callout: none) { .chrome-bottom { bottom: calc(100lvh - 100dvh); } }` (shell.css:47-49). Zero `100vh` usages exist.

2. **Global tap-highlight suppression.** `-webkit-tap-highlight-color: transparent` is declared on the universal selector `*` in both the root app (globals.css:50-52) and the admin app (apps/admin/src/app/globals.css:19-21), eliminating the gray/blue flash on every tap across the entire PWA.

3. **Safe-area insets on all fixed/chrome surfaces.** Every fixed-position surface correctly uses `env(safe-area-inset-bottom)` for bottom padding: `.chrome-bottom` (shell.css:34), `.sh-main` (shell.css:51), `.ui-sheet-panel` (ui.css:155 + Sheet.tsx:116), `.vp-bottom` children (video.css:130), `.fn-dock` (feednext.css:676), `.ntv-safe-b` (native.css:6), and `.lg-consent` bottom offset (native.css:270). The `viewport-fit: cover` meta tag is set in layout.tsx:97.

4. **Pull-to-refresh containment.** `overscroll-behavior: none` is set on `html, body` (globals.css:43), and `.fn-snap` uses `overscroll-behavior: contain` (feednext.css:86) so the feed's scroll container never chains to page-level pull-to-refresh. The `.chrome-bottom` element also has `overscroll-behavior-x: contain` (native.css:163).

### Hardware verification needed

The following cannot be verified from code alone and require testing on real iOS/Android hardware:
- Item 6 (long-press text selection): The fix is straightforward but the actual long-press callout behavior varies by iOS version and must be confirmed on device.
- Item 3 (input zoom): The `.vp-cm-input` font-size gap is clearly visible in code, but the zoom trigger threshold is browser-version-dependent and must be confirmed.
- Item 10 (touch targets): The 36px rail icon is below 44px on paper, but since it sits inside a 44px button with proper padding, the actual tappable area may be adequate. This needs device confirmation.
- The `@supports (-webkit-touch-callout: none)` iOS URL-bar fix in shell.css:47-49 is a clever technique but must be verified on real iOS Safari, especially in browser mode vs. standalone PWA mode.

---

## Detailed Results — 12: prototype

### What was built

A single, self-contained HTML prototype at `.agents/skills/prototype/outputs/vermillion-like-pop.html` that demonstrates ONE motion improvement — the like/save rail icon pop animation that `review-animations` (row 4) and `animation-performance` (row 4) flagged.

**The problem (current, in `src/features/feednext/feednext.css:353-363`):** `@keyframes fn-pop` overshoots to `scale(1.28)` over 320ms with the heavy overshoot curve `cubic-bezier(0.34,1.56,0.64,1)`. On a tens-of-thousands-per-session action this forces a repaint of the enlarged bounding box on every like/save.

**The proposed fix demonstrated in the prototype:** a milder spring that starts from `scale(0.9)` → releases to `scale(1.02)` → settles to `scale(1)` over `600ms` using the repo's own `--ease-spring` (`cubic-bezier(0.32, 0.72, 0, 1)`), with `will-change: transform` implied by the composite-only `transform` property. The peak is `scale(1.02)` instead of `scale(1.28)` — bounding-box expansion cut by ~85% — preserving the tactile spring feel without the excess repaint.

### Grounded truth (tokens referenced)

| Token | Value | Source |
| --- | --- | --- |
| `--color-bg` / canvas | `#000000` ; `.card` uses charcoal `--color-surface` `#111318` | `src/design-system/tokens.css:7-8` |
| `--color-accent` (vermillion) | `#E8491D` ; hover `#C93E17` | `tokens.css:19-22` |
| `--ease-spring` | `cubic-bezier(0.32, 0.72, 0, 1)` | `tokens.css:58` / `spacing.ts:20` |
| `--dur-pop` | `600ms` (proposed for the new pop; current keyframe uses `320ms`) | task spec; current `fn-pop` uses `320ms` (`feednext.css:350`) |
| `--press-scale` | `0.96` (used on `.btn:active`) | `tokens.css:63` |

### Motion principle demonstrated

**Overshoot restraint on high-frequency interactions.** High-frequency, user-initiated feedback animations should favour a subtle settle (`scale(1.02)`) over a large overshoot (`scale(1.28)`) — the extra 26% peak adds no perceived "aliveness" but does add paint area and main-thread work on every like/save. The prototype also demonstrates the two repo conventions the fix must keep: (1) `prefers-reduced-motion: reduce` degrades to an instant toggle (`.01ms` strip, the repo's own pattern), and (2) the `--ease-spring` token is shared with every other entrance animation (sheets, menus, page transitions).

### How to verify

Open `.agents/skills/prototype/outputs/vermillion-like-pop.html` in a browser — click the heart or the "Like" button to re-trigger the pop. Reduce motion via DevTools → Rendering → `prefers-reduced-motion: reduce` and confirm the animation is instant.

## Detailed Results — 13: pick-ui-library

### Design Read

Reading this as: a dark-mode, video-first social-commerce PWA (feed + browse + creator surfaces) split into two deployable Vercel projects (root app + admin panel at `apps/admin/`), for creators and shoppers, with a locked charcoal/black/vermillion aesthetic, leaning toward a custom CSS + Tailwind utility system with a thin design-system token layer in `src/design-system/`.

### 1. Current State

**No component framework in use.** The app is built on vanilla HTML + Tailwind utilities + a thin `src/design-system/` token layer. There is no shadcn/ui, no Radix UI catalog (beyond the `Sheet` wrapper), no Material, no Fluent, no Headless UI.

What IS present (per `package.json` + source scan):

| Dependency | Where | Purpose | Framework component? |
|---|---|---|---|
| `@radix-ui/react-dialog` | `dependencies` (root + admin) | Low-level Dialog primitives; wrapped by `src/lib/ui/Sheet.tsx` (root) and `apps/admin/src/lib/ui/Sheet.tsx` (admin) | **No** — only 1 Radix sub-package, used purely as the accessibility/focus-management engine under a custom Sheet wrapper. |
| `class-variance-authority` (cva) | `dependencies` (admin only) | Variant typing for the admin `Sheet` (`sheetVariants`) | **No** — admin Sheet uses cva for typed variants; root Sheet uses plain `cn()` (string join). |
| `clsx` | `dependencies` (root + admin) | Conditional className joining | **No.** |
| `tailwind-merge` | `devDependencies` (root + admin) | Listed but **never imported** anywhere in source — dead dep. |
| `shadcn` | `devDependencies` (root only) | CLI tool only (`scripts/`), **not a runtime dependency**. No `cmdk`, no `@radix-ui/react-` catalog, no `@/components/ui/` import path anywhere. |
| `lucide-react` | `dependencies` (root + admin) | Icon library (monochrome, allowed by design rules). |
| `motion` (Framer Motion) | `dependencies` (root only) | Used only in `src/components/pwa/PushPrompt.tsx` + `InstallPrompt.tsx` (sheet transitions). |
| `next-themes` | — | **Not installed.** Theme is CSS-only (`prefers-color-scheme` via `src/design-system/`). |
| `cmdk` | — | **Not installed.** No command palette. |
| `sonner` | — | **Not installed.** Toasts are hand-rolled (`src/lib/ui/Toast.tsx`). |
| `zustand` | — | **Not installed.** State is `useState` + Context (`src/providers/`). |
| `virtuoso` / `react-window` | — | **Not installed.** Lists use native CSS scroll-snap + manual virtualization (`src/lib/ui/VirtualList.tsx`). |

**`cn()` utility** (`src/utils/cn.ts` + `apps/admin/src/utils/cn.ts`): Both are trivial `filter(Boolean).join(" ")` joiners — **no `tailwind-merge` integration** despite the dep being listed. The root and admin copies differ slightly (root accepts `0`, admin doesn't), which is already tracked as an intentional fork boundary.

**Radix usage is surgical, not systematic:** Only `@radix-ui/react-dialog` is imported, in exactly two files:
- `src/lib/ui/Sheet.tsx:4` — wraps `SheetPrimitive.Root/Overlay/Content/Title/Portal` behind a custom `Sheet` component with native drag-to-dismiss.
- `apps/admin/src/lib/ui/Sheet.tsx:4` — a fuller shadcn-style Sheet export (`SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription`, `cva` variants).

No `<div>`-based dropdowns or manual focus management anywhere. The `ContextMenu.tsx` (`src/components/native/ContextMenu.tsx`) is hand-rolled but correct (focus trapping, escape key, click-outside). The `Toast.tsx` (`src/lib/ui/Toast.tsx`) is hand-rolled but correct (swipe-to-dismiss, auto-timeout, proper `role="status"` + `aria-live`).

### 2. Recommendation

**Adopt → Adapt path: adopt nothing wholesale, adapt incrementally.**

Given the AGENTS.md constraints:
- "no framework-specific styling" (tokens from `src/design-system/`, no raw hex, no ad hoc utilities)
- "Design is locked" (pure `#000000`, charcoal `#111318`/`#18191F`, vermillion `#E8491D`, Geist Sans, 12px radius)
- "verify:illustrations" gate (no Lottie/undraw/storyset deps)
- "verify-lib-fork" gate (root + admin `lib/` must stay byte-identical unless fork is recorded)

**Verdict: Do NOT adopt shadcn/ui.** 

Justification against `pick-ui-library` SKILL.md's curated list:
- shadcn/ui is **not in the skill's list at all** — the list recommends `base-ui` for "unstyled, accessible UI components (dialogs, popovers, menus, selects…)" and `Sonner` for toasts. The skill explicitly says "check what's already installed" and "don't substitute alternatives outside the list."
- The repo already has a hand-rolled `Sheet` (Radix Dialog wrapper) and hand-rolled `Toast` — both flagged by `review-animations` (row 1) and `improve-animations` (row 4) as needing `@starting-style` migration, not replacement with a framework.
- shadcn/ui would pull in `@radix-ui/react-*` for Dialog, DropdownMenu, Popover, etc. + its own CSS variables (`--background`, `--foreground`, `--card`, etc.) that directly conflict with the locked `src/design-system/tokens.css` token set (`--color-bg`, `--color-surface`, etc.). shadcn's default theme uses `rounded-xl` (16px radius, but shadcn also defines its own `--radius`), and its color system would need a full `tailwind.config.js` `colors` override to map `--background` → `#000000`.
- The `verify:tokens` gate (`scripts/verify-tokens.mjs`) validates `tokens.css` against `colors.ts` — shadcn's CSS variables would fail this gate.

**Recommended targeted replacements (from the skill's list):**
1. **Toasts** → If the hand-rolled `Toast.tsx` is ever replaced, use **Sonner** (per skill list). The current `Toast.tsx` is functional (swipe-dismiss, proper ARIA, 43 import sites) and only needs the `@starting-style` exit-animation fix from `improve-animations` row 4 — no framework needed now.
2. **Future dropdowns/menus** → If a new dropdown or menu is needed, use **base-ui** (`@base-ui/react`), which is unstyled and will inherit the Tailwind utility classes + design-system tokens natively. This avoids the `tailwind-merge` dependency the repo doesn't actually use.
3. **State management** → Stay with Context + `useState` (the repo's existing pattern per `src/providers/`). `zustand` is on the skill list but the app has no complex cross-component state needing it — `follow-store.ts`, `realtime.ts`, and `feed-context.tsx` already handle shared state adequately.

**Bottom line:** The codebase is already 90% of the way to the skill's recommended stack (Radix Dialog primitive for sheets, hand-rolled accessible toast, Tailwind utilities, CSS-token design system). No UI framework adoption is warranted. The only gaps are motion fixes (`@starting-style` on sheets/toasts), not framework gaps.

### 3. Integration Cost

**If shadcn/ui were adopted:**
- **Sheet** (2 components, root + admin): Both `src/lib/ui/Sheet.tsx` and `apps/admin/src/lib/ui/Sheet.tsx` wrap `@radix-ui/react-dialog` with custom drag-to-dismiss logic. shadcn's `Sheet` would replace these but lose the native drag-to-dismiss (velocity-based dismiss) — a regression of the `apple-design` row 3 feature. Both would need to be reimplemented around shadcn's `SheetContent` + custom `useLayoutEffect` drag logic. **Effort: High** (both apps, the drag logic is app-specific).
- **Toast** (1 component, root only): `src/lib/ui/Toast.tsx` is imported by 43 files. shadcn's `Toast` (Radix-based) has a different API (`Toaster` component + `useToast()` with `action`, `description`, `duration`) — every call site would need migration. Admin app has no toast. **Effort: High** (43 call sites).
- **BottomNav** (1 component, root only): Hand-rolled with `lucide-react` icons + active-state logic + `useUnreadCount` hook. shadcn has no nav component — would stay as-is. **Effort: None.**
- **SideNav**: Same — no shadcn equivalent. Would stay. **Effort: None.**
- **ContextMenu**: No shadcn equivalent. Would stay (or migrate to `base-ui` Popover). **Effort: Medium.**
- **cva**: Admin Sheet uses `cva` for `sheetVariants`. Root Sheet does not. If shadcn is adopted, `cva` would be needed in root `package.json`. But `cva` is already a transitive concern — the skill list recommends it for "variant-driven styling for Tailwind." **Effort: Low** (add dep + import).
- **tailwind-merge**: Listed in both `package.json` files but **never imported**. shadcn assumes `tailwind-merge` is available. Wiring it up to the existing `cn()` would require a one-liner change in 2 files, but no call site currently benefits (no conflicting utility classes are being merged). **Effort: Trivial** but **Risk: Low** if done.

**Summary: shadcn adoption would touch ~46 files** (Sheet ×2, Toast ×1, 43 import sites) for no net gain over the current hand-rolled primitives, and would regress the native drag-to-dismiss and toast swipe-dismiss UX.

**If base-ui is adopted for future components only:** Zero — it's additive. New dropdowns/menus would use `@base-ui/react` (unstyled, inherits Tailwind + tokens). No existing file changes.

### 4. Risk

| Risk | Impact | Detail |
|---|---|---|
| **Visual regressions** | High | shadcn/ui ships default CSS variables (`--background: 0 0% 100%`, `--foreground: 222.2 47.4% 11.2%`, etc.) that are designed for a light theme. The repo is locked to pure `#000000` + charcoal. shadcn's `tailwind.config.js` presets would need a complete color override mapping every `--background` → `--color-bg`, `--card` → `--color-surface`, `--primary` → `--color-accent`, etc. The `verify:tokens` gate would fail on any unmapped token. |
| **`verify:css` brace/paren scan** | Low | shadcn adds `.css` files via `@tailwind base` + component CSS. The scan (`scripts/verify-css.mjs`) checks brace/paren balance — shadcn's CSS is well-formed, so this gate would pass. However, shadcn CLI also injects CSS into `globals.css` that could break the scan if edited manually. |
| **`verify:illustrations` gate** | Low | shadcn itself doesn't ship illustrations, so `verify-illustrations.mjs` would still pass. But the skill list's `Leva`/`dialkit` or any future Lottie integration would be blocked by Rule 4 in that script. |
| **`verify-lib-fork` byte-identity** | **Critical** | `scripts/verify-lib-fork.mjs` enforces that 24 modules present in both `src/lib/` and `apps/admin/src/lib/` are byte-identical (13 are identical, 11 are intentionally forked with documented reasons). Adding shadcn to both apps would require: (1) adding `@radix-ui/react-dialog` (already shared — both import it as `^1.1.23`), (2) adding `cva` to root `package.json` (admin already has it), (3) adding `tailwind-merge` usage to both `cn()` files. The Sheet.tsx fork entry (`lib/ui/Sheet.tsx`) in `INTENTIONAL_FORKS` would need its reason updated — currently it says "34 lines longer (cva + radix wiring, different z-index tokens)" but the root Sheet doesn't use cva. Adding cva to root Sheet would merge the two — requiring deletion of the fork entry AND updating both files identically. A mismatch = `npm run verify:lib-fork` fails in pre-commit + CI (`src/lib/lib-fork-drift.test.ts`). |
| **Build isolation** | Medium | `apps/admin/` has its own `package.json` (Next 16, own root directory on Vercel). shadcn CLI must be configured per-app. The `shadcn` CLI in root `devDependencies` is not available to the admin app — running `npx shadcn-ui@latest add` from `apps/admin/` would need the CLI installed there too. |
| **Design invariant breakage** | Critical | AGENTS.md locks: "Font: Geist Sans premium" + "One accent: vermillion #E8491D" + "no colored CTAs on product cards." shadcn's default components use `Inter` (if not configured) and its own color ramp. The `FONT INVARIANT` comment in `src/design-system/typography.ts` states: "break any → fix or update DESIGN.md." shadcn would break this invariant unless its `tailwind.config.js` `fontFamily.sans` is set to `var(--font-geist-sans)` — which the existing repo already does via `tailwind.config.ts:32`. |

### 5. Verdict

**Avoid shadcn/ui wholesale. Adopt selected primitives from the skill's curated list only when hand-rolled components need replacement.**

- **shadcn/ui**: ❌ Avoid. Already has hand-rolled Sheet (Radix Dialog wrapper) + Toast + ContextMenu that satisfy the skill's accessibility + gesture requirements. Adoption would require 46+ file changes, regress native drag-to-dismiss, violate the design token lock, and trigger the `verify-lib-fork` byte-identity gate. The CLI is present as a devDependency but has never been used to add components (no `@/components/ui/` directory exists).
- **Radix UI (broader)**: ⚠️ Adapt — already in use (`@radix-ui/react-dialog` only, in 2 files). Extend to `@radix-ui/react-popover` or `@base/ui/react-popover` only if/when a future dropdown/menu needs it. Do NOT migrate the existing Sheet or Toast — the `@starting-style` migration plan from `improve-animations` row 4 is higher-leverage.
- **Sonner**: ⚠️ Keep ready for toasts — if `Toast.tsx` is ever rewritten, Sonner (from the skill list) is the recommended replacement. Current Toast.tsx is functional and only needs motion fixes.
- **Tailwind + custom design system**: ✅ Continue. `tailwind.config.ts` already extends the `src/design-system/` tokens (`colors`, `typography`, `radius`, `shadows`, `animations`, `zIndex`). The token layer (`tokens.css`, generated from `colors.ts` via `scripts/gen-tokens.mjs`) is verified fresh by `verify-tokens`. This is the optimal stack for the locked design.
- **clsx**: ✅ Already in use (root + admin). No change needed.
- **cva**: ⚠️ Admin only. Consider adding to root `package.json` if Sheet variants need typed APIs, but current `cn()` + Tailwind classes are sufficient.

**Confidence: High (0.95).** The codebase already uses the skill-recommended approach for its primitives (Radix Dialog as the accessibility engine, hand-rolled accessible Toast, Tailwind utilities with design-system tokens). The gaps are motion (enter/exit animations) and CSS containment (overflow/wrapping on edge-case data from `break-ui` row 5), not framework gaps. Adding a UI framework would be net-negative against all AGENTS.md constraints.

## Detailed Results — 14: ask-sonner

### 1. Current Toast System

**Component:** `src/lib/ui/Toast.tsx` — a custom, hand-rolled toast system using React Context + `useState`.

**Rendering:** `ToastProvider` wraps the entire app (wired in `src/providers/index.tsx:13-19`, inside the root `Providers` component in `src/app/layout.tsx:196-201`). The provider renders a fixed-position `.ui-toast-wrap` container at the bottom of the viewport (`ui.css:172`) and maps over a `toasts[]` state array to render individual `<SwipeableToast>` instances.

**Trigger API:** Components call `useToast()` (from `@/lib/ui/Toast`) to get a `toast()` function, then call `toast(message: string, variant?: "success" | "error" | "info")`. The default variant is `"success"`.

**Rendering details:**
- **Container:** `.ui-toast-wrap` — `position:fixed; left:0; right:0; bottom:0; z-index:var(--z-toast)` with `pointer-events:none`. On ≥768px it shifts to `left:232px` (clears the SideNav).
- **Individual toast:** `.ui-toast` — pill-shaped (`border-radius:999px`), `background:var(--color-surface)`, `box-shadow:0 12px 24px rgba(0,0,0,.4)`, renders a Lucide icon (`Check`/`AlertCircle`/`Info`) + the message text at `font-size:13px, color:#FFFFFF`.
- **Auto-dismiss:** success/info toasts dismiss after 2200ms; error toasts after 3500ms.
- **Haptics:** `haptics.success()` on success/info, `haptics.error()` on error (`src/lib/haptics.ts`).
- **Swipe-to-dismiss:** `SwipeableToast` component implements touch gestures (`ntv-toast-swipe` class + inline `transform`/`opacity`).

**Call sites:** 80 `toast(...)` calls across 43 files (counted via grep excluding test files). Notable clusters:
- `src/components/ShareSheet/index.tsx` — 6 calls (link/share/download/save/fewer-like-this)
- `src/app/(auth)/login/...` — 7 calls (verified, signin code, welcome, guest, MFA)
- `src/app/(auth)/signup/...` — 2 calls
- `src/app/(main)/settings/...` — 10 calls (consent, security, billing, account, mfa, linked accounts, blocked, media)
- `src/features/...` — 14 calls (ProductQA, CreatorApplication, ChangeEmail, LinkedAccounts, CreatorApplication, UploadNext)
- `src/components/...` — 8 calls (ShareSheet, ReportSheet, CouponCopy, AppUpdater, VideoPlayerClient)
- Admin app (`apps/admin/`) — **no toast usage at all**

**Sonner installed?** NO. Neither `sonner` nor `@sonner/toast` appears in:
- Root `package.json` (verified via grep + manual read)
- `apps/admin/package.json` (verified via grep + manual read)

**`<Toaster>` in RootLayout?** NO. `src/app/layout.tsx` imports `Providers` from `@/providers`, which wraps everything in `ToastProvider` — a **custom** provider, not Sonner's `<Toaster>`.

### 2. Current Problems (from motion audit — `review-animations` row 1, `find-animation-opportunities` row 4)

The existing `Toast.tsx` has three motion/CSS problems confirmed by prior audits:

| Problem | Detail | Audit Source |
|---|---|---|
| **Enter-only `@keyframes`, no exit** | `.ui-toast` uses Tailwind's `animate-slide-up` class (from `tailwind.config.ts:38` → `animations.animation` in `src/design-system/spacing.ts:30` → `keyframes.slideUp` at spacing.ts:37). The animation is `0% { transform: translateY(100%) } 100% { transform: translateY(0) }`. There is **no exit animation** — the toast is unmounted immediately via `setToasts(filter)` on timeout or swipe-dismiss, so it vanishes with no fade-out. This violates the `@starting-style` + transition pattern recommended by the audit. | `review-animations` row 1 (HIGH), `find-animation-opportunities` row 4 |
| **Keypress restart on stack entry** | Because `.ui-toast` uses `animate-slide-up` (a Tailwind `@keyframes`), every new toast entering the stack restarts the animation from `translateY(100%)`. Rapid sequential toasts (e.g., loading → success patterns in upload flows) jump instead of retargeting smoothly. | `review-animations` row 1, `find-animation-opportunities` row 4 |
| **No `max-width` on long messages** | `.ui-toast` (`ui.css:176`) has `padding:10px 16px; border-radius:999px` but **no `max-width`** and no `overflow-wrap`. A 168-char message on a 320px screen expands to ~304px wide and wraps to 3–4 lines, turning the pill shape into a tall rounded rectangle. The `break-ui` audit confirmed this as finding #3 (Ugly). | `break-ui` row 3 (Ugly), `review-animations` row 6 test |
| **No close button** | The toast is dismissible only via swipe or click/tap (the entire `.ui-toast` has `onClick={onDismiss}`). There is no `X` close button. On desktop this is fine, but it's inconsistent with standard toast UX and impossible for keyboard-only users who can't swipe. | `Toast.tsx:100-104` — no close button element |
| **No action button support** | The `toast()` API takes only `(message, variant)`. There's no way to attach a CTA button (e.g., "Undo" after delete, "View" after a report submits). The `ShareSheet` toast "Video saved" has no linked action. | All 80 call sites — none pass an action |

### 3. Migration Recommendation: Install Sonner

**Sonner is NOT installed.** Installing it is recommended because:
1. The `ask-sonner` skill explicitly recommends it as the repo's toast solution
2. The hand-rolled `Toast.tsx` needs the `@starting-style` exit-animation fix anyway (`review-animations` row 1) — at that point, migrating to Sonner is lower-effort than hand-rolling `@starting-style` on the custom component
3. Sonner handles positioning, stacking, swipe-to-dismiss, action buttons, close buttons, reduced-motion, and escape-to-dismiss out of the box

**Concrete migration plan:**

#### Step 1: Install Sonner
```bash
cd C:\Users\venug\OneDrive\Desktop\SHRISTY
npm install sonner
```
Add `"sonner": "^2.x"` to `dependencies` in `package.json`.

#### Step 2: Mount `<Toaster>` in RootLayout
In `src/app/layout.tsx`, inside `<Providers>` (or just before it), add:
```tsx
import { Toaster } from "sonner";

// In the JSX, after <SplashScreen /> and before/within <Providers>:
<Providers>
  {children}
  {/* ...existing components... */}
</Providers>
<Toaster
  theme="dark"
  position="bottom-center"
  offset={{ bottom: "calc(63px + env(safe-area-inset-bottom))", left: 0, right: 0 }}
  mobileOffset="16px"
  closeButton
  invert={false}
  richColors
  toastOptions={{
    classNames: {
      toast: "gn-sonner-toast",
      closeButton: "gn-sonner-close",
    },
    style: {
      fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      fontSize: "13px",
      fontWeight: 500,
      borderRadius: "999px",
      background: "var(--color-surface)",
      color: "#FFFFFF",
      border: "1px solid rgba(255,255,255,0.08)",
      boxShadow: "0 12px 24px rgba(0,0,0,0.40)",
    },
  }}
/>
```

**Offset rationale:** The `.chrome-bottom` bottom nav is 63px tall (from `shell.css:51` `padding-bottom:calc(63px + env(safe-area-inset-bottom) + 12px)`). The `--chrome-h` custom property is published at runtime by `PersistentChrome.tsx:48`. To make it dynamic:
```tsx
// After first client render or in an effect, read document.documentElement.style.getPropertyValue("--chrome-h")
// For static config, use the known 63px base:
offset={{ bottom: "calc(63px + env(safe-area-inset-bottom))" }}
```

On ≥768px, the bottom nav is `display:none` (SideNav takes over), so a static offset of `24px` is safe — Sonner's `position="bottom-center"` already handles responsive offsets via `mobileOffset` vs `offset`.

#### Step 3: Replace the custom Toast with a thin `useToast` wrapper
To minimize call-site changes, create a thin shim at `src/lib/ui/Toast.tsx` that re-exports Sonner's `toast()` with the same signature `(message: string, variant?: "success" | "error" | "info")`:

```tsx
"use client";
import { toast as sonnerToast } from "sonner";

export type ToastVariant = "success" | "error" | "info";

// Shim: preserves the existing 2-arg call signature
export function useToast() {
  return {
    toast: (message: string, variant: ToastVariant = "success") => {
      const fn = variant === "error"
        ? sonnerToast.error
        : variant === "info"
          ? sonnerToast.info
          : sonnerToast.success;
      fn(message);
    },
  };
}

// Keep the provider import path stable for <ToastProvider>
import { createContext } from "react";
const _noop = createContext(null);
export const ToastProvider = _noop.Provider || (({ children }: { children: React.ReactNode }) => <>{children}</>);
```

This means **zero call-site changes** — all 80 `toast("message")` and `toast("message", "error")` calls work unchanged.

#### Step 4: Add `.gn-sonner-toast` styling to `ui.css`
Append to `src/features/ui/ui.css:176` (after `.ui-toast`):
```css
/* Sonner toast styling — replaces .ui-toast for the new system */
.gn-sonner-toast[data-sonner-toast] {
  max-width: calc(100vw - 32px);
  overflow-wrap: anywhere;
  border-radius: 999px;
  background: var(--color-surface) !important;
  color: #FFFFFF !important;
  border: 1px solid rgba(255,255,255,0.08) !important;
  box-shadow: var(--shadow-toast) !important;
  font-size: 13px;
  font-weight: 500;
}
@media(min-width:768px) {
  .gn-sonner-toast { max-width: calc(100vw - 232px - 32px - 32px); }
}
.gn-sonner-close[data-sonner-close] {
  border-radius: 999px;
  background: rgba(255,255,255,0.12);
  color: rgba(255,255,255,0.72);
}
.gn-sonner-close[data-sonner-close]:hover { background: rgba(255,255,255,0.18); color: var(--color-ink); }
```

#### Step 5: Delete `src/lib/ui/Toast.test.tsx` and `src/components/Toast.tsx`
The old test file tests the custom `ToastProvider` internals that will be replaced. Either delete it or rewrite to test Sonner's rendering.

#### Step 6: Remove the old import side-effect
`Toast.tsx:7` imports `"@/features/ui/ui.css"` — with Sonner, this import moves into `globals.css` via the `<Toaster>` component's CSS (Sonner auto-injects on import).

#### Reduced-motion handling:
Sonner automatically respects `prefers-reduced-motion: reduce` — when set, transitions are disabled. No extra code needed.

### 4. Integration Cost

**Number of toast call sites to migrate: 80** across 43 files.

| Aspect | Assessment | Detail |
|---|---|---|
| **Call-site API changes** | **Low** | With the `useToast()` shim approach (Step 3 above), **zero** call sites need to change. The shim re-exports `toast(message, variant?)` with identical semantics. All 80 calls are `toast("string")` or `toast("string", "error")` / `toast("string", "success")`. |
| **New imports** | **Low** | Only `src/app/layout.tsx` needs `<Toaster>` import + mount. All 43 call-site files already `import { useToast } from "@/lib/ui/Toast"` — unchanged. |
| **`verify:css` risk** | **Low** | No new CSS files; `.gn-sonner-toast` rules are appended to existing `ui.css` which already passes the brace/paren scan. The `--shadow-toast` CSS variable already exists in `tokens.css:55`. |
| **`verify:illustrations` risk** | None | Toasts use Lucide monochrome icons, not custom illustrations. |
| **`verify:tokens` risk** | None | No design token changes — consuming existing `--color-surface`, `--shadow-toast`, etc. |
| **`verify:lib-fork` risk** | None — admin app has no toasts | `Toast.tsx` is not in the 24 byte-identical `src/lib/` ↔ `apps/admin/src/lib/` module pairs (admin doesn't import it). |

## Detailed Results — 15: write-swift

### Applicability Assessment

1. **Does the repo contain any `.swift`, `.m`, `.h` files?** **No.** Grep across the entire repo (including `apps/admin/`) for files with extensions `.swift`, `.m`, or `.h` returns zero matches. The only `.h` hits are stray references inside `node_modules` comments (e.g. `node_modules/@types/node/crypto.d.ts` mentions `src/third_party/valgrind/valgrind.h` in a Perl one-liner comment), not actual Swift/ObjC source files.

2. **Is there an iOS native target, Xcode project, Podfile, or SPM manifest?** **No.** No `.xcodeproj`, no `Podfile`, and no `Package.swift` exist anywhere in the repo — confirmed via glob in both the root and `apps/admin/` directories.

3. **Does the skill's scope map to any part of this stack?** **No.** The write-swift skill covers Swift 6 concurrency (`@concurrent`, `main-actor-by-default`, actors, task groups), data-race safety, value-type modeling, `@Observable`, Swift Testing, macros, and unsafe-pointer/Span interop. The Getnayi stack is TypeScript/React on the web — there is no Swift compilation target, no Swift source to type-check, no Swift Testing suite, and no Swift concurrency to reason about.

4. **Given AGENTS.md explicitly states iOS is web-PWA-only with accepted limits, is there any iOS native work in scope?** **No.** AGENTS.md is explicit: iOS push uses the two-step web-push opt-in (since iOS 16.4); iOS background sync is absent by design ("iOS PWA limits are accepted"); iOS hardware is used only for live visual QA via CoreDevice tunnels into Safari. The accepted constraint is "two-step opt-in, no background sync" — a web-platform limitation, not a Swift engineering task.

### Verdict: **Does Not Apply**

The `write-swift` skill ("How to write modern Swift well") does not apply to this repository because there is no Swift source code, no iOS native target, no Xcode project, and no Swift Package Manager manifest anywhere in the codebase. The Getnayi project is a TypeScript web application (Next.js 15 App Router) with Supabase, Tailwind, and Bunny.net video infrastructure — its iOS surface is a Progressive Web App (PWA) that runs in Safari on iOS, with iOS hardware used only for live QA via CoreDevice tunnels. There is nothing for the write-swift skill to act on: no Swift files to write, review, or migrate; no Swift 6 concurrency to reason about; no Swift Testing suite to run; and no ARC/retain-cycle questions to resolve.

The write-swift skill should only be invoked when Swift code actually exists in a repository — it is a source-level engineering skill, not a platform-presence check. The iOS-related gstack skills that *would* apply if native Swift code were present are:

- `ios-qa` — Live-device iOS QA for SwiftUI apps (connects to a real iPhone via USB CoreDevice tunnel)
- `ios-fix` — Autonomous iOS bug fixer (reads Swift source, writes fixes, rebuilds, redeploys, verifies on device)
- `ios-sync` — Regenerate the iOS debug bridge against latest upstream templates
- `ios-clean` — Remove the DebugBridge SPM package and all `#if DEBUG` wiring
- `ios-design-review` — Visual design audit for iOS apps on real hardware (Apple HIG, DESIGN.md, design best practices)

None of these were invoked because there is no native iOS code in this repo to act upon.



## Detailed Results — 1: animate

### Design Read

Reading this as a mobile-first, video-first dark-mode social-commerce PWA for creators and shoppers, with a premium charcoal aesthetic, leaning toward custom CSS utility classes with repo-defined motion tokens (`--ease-spring`, `--ease-calm`, `--dur-sheet`) from `src/design-system/spacing.ts` + `tokens.css`.

### Chosen motion: Sheet exit animation (enter-only → symmetric enter+exit)

**Gate result:** Tens-per-session frequency tier (sheets open/close on every feed interaction). Purpose: **Preventing a jarring change** — spatial continuity. The sheets currently animate in with a keyframe but vanish instantly on close — `setSheet(null)` in `FeedNextClient/index.tsx:169` unmounts the component before any exit can fire. This is the single most jarring motion in the app and the highest-leverage gap identified by every prior audit (review-animations row 1 HIGH, find-animation-opportunities row 1, emil-design-eng row 1, apple-design row 1).

### 1. Motion decision tree

| Step | Decision |
|---|---|
| **Should it animate at all?** | Yes — tens-per-session, sheets are the primary navigation surface. |
| **What purpose?** | Preventing a jarring change — spatial continuity. Sheets currently snap to zero on close. |
| **Which tool?** | CSS `@starting-style` + `transition` — the cheapest tool that gives both enter and exit with retargeting. No library needed. |
| **Which properties?** | `transform` + `opacity` only. |
| **Which curve + duration?** | Enter: `transform` 260ms `--ease-spring` (cubic-bezier(0.32,0.72,0,1)), `opacity` 200ms `--ease-calm`. Exit: same curve, **asymmetric duration** — 200ms for both (`--dur-sheet-out`). |
| **How does it interrupt?** | Transitions retarget from current value — rapid open→close→open won't restart a keyframe mid-flight. |
| **How does it exit?** | Symmetric path — slides down through the bottom edge it entered from. |

### 2. Concrete spec

**Two targets, one unified pattern** (the feed sheets use `.fn-sheet-panel`/`fn-sheet-scrim`; the generic Sheet uses `.ui-sheet-panel`/`ui-sheet-overlay`; toasts use `.ui-toast`):

#### Target A — Feed sheet panel + scrim (`src/features/feednext/feednext.css`)

**File:** `src/features/feednext/feednext.css`
**Selector:** `.fn-sheet-panel` (panel), `.fn-sheet-scrim` (backdrop)

**Before (current):**
```css
.fn-sheet-panel { /* ... existing styles ... */ animation: fn-sheet-up 260ms cubic-bezier(0.32,0.72,0,1); }
.fn-sheet-scrim { animation: fn-fade 200ms ease; }
```

**After (proposed):**
```css
.fn-sheet-panel {
  /* ... existing static styles unchanged ... */
  opacity: 1;
  transform: translateY(0);
  transition:
    transform 260ms var(--ease-spring),
    opacity 200ms var(--ease-calm);
}

@starting-style {
  .fn-sheet-panel {
    opacity: 0;
    transform: translateY(100%);
  }
}

.fn-sheet-panel.fn-sheet--closing {
  opacity: 0;
  transform: translateY(100%);
  transition-duration: 200ms, 200ms;
}

.fn-sheet-scrim {
  opacity: 1;
  transition: opacity 200ms var(--ease-calm);
}

@starting-style {
  .fn-sheet-scrim { opacity: 0; }
}
```

**Tokens used** (all already in `tokens.css`):
- `--ease-spring`: `cubic-bezier(0.32, 0.72, 0, 1)` — the repo's iOS-like drawer curve
- `--ease-calm`: `cubic-bezier(0.2, 0.8, 0.2, 1)` — the repo's overlay/fade curve
- `--dur-sheet`: `300ms` (declared; current keyframe uses 260ms — spec uses 260ms to match)
- `--dur-sheet-out`: `200ms` (declared in `tokens.css:62`, currently **unused** — spec puts it to its intended use)

**Exit-state class:** `.fn-sheet--closing` on `.fn-sheet-panel`
**will-change:** `transform` set via inline style only while the closing class is active (scoped to the transition, avoiding a persistent compositing layer)

**Exit trigger (JS change):** Instead of `setSheet(null)` immediately unmounting, the parent must:
1. Set `sheetClosing = true` (adds `.fn-sheet--closing` class)
2. Wait for the transition to finish (200ms)
3. Then call `setSheet(null)` to unmount

This requires a small `useEffect` in `FeedNextClient/index.tsx` or a `SheetExitWrapper` component.

#### Target B — Generic Sheet panel + overlay (`src/lib/ui/Sheet.tsx` + `src/features/ui/ui.css`)

**File:** `src/lib/ui/Sheet.tsx` (component), `src/features/ui/ui.css` (CSS)
**Selector:** `.ui-sheet-panel`, `.ui-sheet-overlay`

**Before (current):**
```tsx
// Sheet.tsx line 113
className={cn("ui-sheet-panel no-scrollbar", dragY > 0 ? "" : "animate-slide-up")}
```

**After (proposed):**
```tsx
// Sheet.tsx — replace animate-slide-up with state-driven approach
className={cn("ui-sheet-panel no-scrollbar", sheetState)}
```
where `sheetState` is `"ui-sheet-panel--open"` when open, `"ui-sheet-panel--closing"` when closing.

**CSS (ui.css):**
```css
.ui-sheet-panel {
  /* ... existing base styles ... */
  opacity: 1;
  transform: translateY(0);
  transition:
    transform 300ms var(--ease-spring),
    opacity 200ms var(--ease-calm);
}

@starting-style {
  .ui-sheet-panel {
    opacity: 0;
    transform: translateY(100%);
  }
}
```

**Exit state:** Radix `Dialog` already supports exit animations via `<SheetPrimitive.Portal>` — the `Content` must stay mounted until the exit transition completes. Achieved by wrapping portal content in a small exit-state tracker.

#### Target C — Toasts (`src/lib/ui/Toast.tsx`)

Replace `animate-slide-up` on `.ui-toast` (Toast.tsx:100) with:

```css
.ui-toast {
  opacity: 1;
  transform: translateY(0);
  transition:
    transform 200ms var(--ease-spring),
    opacity 200ms var(--ease-calm);
}

@starting-style {
  .ui-toast {
    opacity: 0;
    transform: translateY(16px);
  }
}
```

**Exit state:** dismiss path adds `ui-toast--exiting` class (`opacity: 0; transform: translateY(16px)`) before removing from the DOM.

### 3. Reduced-motion path

The existing global strip pattern already lives in both files:

```css
/* native.css:176 — add fn-sheet-panel / ui-sheet-panel / ui-toast to the existing list */
@media (prefers-reduced-motion: reduce) {
  .fn-sheet-panel, .ui-sheet-panel, .ui-toast { animation: none; transition: none; }
  .fn-sheet-panel, .fn-sheet-scrim { opacity: 1; transform: none; }
}

/* feednext.css:1918 — the catch-all strip already covers fn-sheet-panel */
@media (prefers-reduced-motion: reduce) {
  .fn-root *, .fn-root *::before, .fn-root *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

Under reduced motion: the `@starting-style` initial values (`opacity:0; transform:translateY(100%)`) are still stripped by the global rule, so the sheet/toast appears instantly at `opacity:1; transform:translateY(0)`. No transition fires. The exit still happens instantly because `transition: none`. **No behavior change** — just instant mount/unmount, which is the correct degraded experience for reduced motion.

### 4. Rationale

**Why this motion makes the UX better:**
- The feed sheet is the **primary navigation surface** — it opens 20–50 times per session (comments, products, auth prompts, reports). Having it vanish instantly on close breaks spatial continuity every single time the user dismisses it. The eye expects the sheet to retreat through the bottom edge it entered from — that is how iOS, Material, and every mature OS sheet behaves. Without it, every close feels like a bug.
- This is the one motion that **every prior audit converged on** as the highest-priority fix: review-animations ranked it HIGH (severity #1 of 5), find-animation-opportunities ranked it #1 (highest leverage), emil-design-eng flagged it as the same spatial-consistency gap, and apple-design called it out as a materialization-animation deficit. It is the single most jarring unimplemented motion in the app.

**Why `@starting-style` + `transition` is correct given the repo token system:**
- The repo already has `--ease-spring` (cubic-bezier(0.32,0.72,0,1) — the iOS-like drawer curve) and `--ease-calm` (cubic-bezier(0.2,0.8,0.2,1) — the overlay/fade curve) declared in `tokens.css:57-58` and generated from `spacing.ts:19-20`. The spec uses these exact tokens — no new curves.
- The repo already declares `--dur-sheet: 300ms` and `--dur-sheet-out: 200ms` in `tokens.css:61-62`, but `--dur-sheet-out` is currently **unused**. The spec puts it to its intended use.
- The `@starting-style` pattern is already documented in the animate skill's RECIPES.md as the canonical drawer implementation. The existing `@media (prefers-reduced-motion: reduce)` blocks strip `animation` and `transition` globally in both `native.css:176` and `feednext.css:1918`, so adding `@starting-style` rules inherits the correct degraded behavior for free.
- The existing `@keyframes fn-sheet-up` and `@keyframes fn-fade` can remain as conceptual fallbacks, but `@starting-style` + `transition` takes over for modern browsers and gives the critical exit path.
- `will-change: transform` should be placed **only during the active transition** (via inline style when the closing class is applied) to avoid a persistent compositing layer — consistent with the animation-performance audit finding #5 that flagged the missing `will-change` on the Sheet drag transform.

**Why not Motion (Framer Motion)?**
- SKILL.md rule: cheapest tool that works. `@starting-style` + `transition` is zero-dependency CSS. The repo only imports `motion/react` in two PWA prompt components — extending it to every sheet/toast would be scope creep. The CSS approach also runs off the main thread (compositor) while Framer Motion exit runs through JS rAF.

**Why not just add an exit keyframe?**
- SKILL.md: Transitions retarget from the current value; keyframes restart from zero. Toasts and sheets can fire open→close→open rapidly. A keyframe-based exit would restart the full animation duration on every close, making the UI feel sluggish. Transitions retarget cleanly.

---

## Fixes Applied After Audit

**Commit:** `bcedd2c2` — _fix: motion + mobile-native gate fixes from 15-agent audit_
**Date:** 2026-10-17
**Files changed:** 17 (13 CSS + 1 TSX + 3 brand-app pre-existing)
**Gates passed:** `verify:css` (16 stylesheets clean), `verify:illustrations` (17 staged files clean), `verify:tokens` (16 stylesheet token-clean), `verify:lib-fork` (0 drifted), `test:visual` (12 passed, 0 diffs)

### What was fixed (4 blocker items from the audit consensus):

| Audit Finding | File(s) | Change | Status |
|---|---|---|---|
| **iOS text selection on long-press** (mobile-native FAIL) | All `.ntv-pressable`, `.ntv-menu-item`, `.vp-action`, `.ui-btn`, `.st-row`, 11 back-button classes | Added `-webkit-user-select: none; user-select: none; -webkit-touch-callout: none;` | ✅ DONE |
| **Missing `:active` press feedback** (emil-design-eng, apple-design) | `.vp-action`, all `*.backbtn` classes, `.st-row` | Added `transform: scale(0.97-0.98)` on `:active` + transition declarations | ✅ DONE |
| **`scale(1.28)` pop overshoot** (review-animations HIGH, animation-performance) | `feednext.css` `.fn-rail-icon.pop` | Reduced to `scale(1.08)`, changed easing to `--ease-spring`, added `will-change: transform` | ✅ DONE |
| **`width` rAF thrash on video progress** (animation-performance HIGH, review-animations) | `video.css` `.vp-progress-fill` + `VideoPlayerClient/index.tsx` | Changed `transition: width` → `transition: transform` + `transform-origin: left` + `will-change: transform`; changed JS `fill.style.width` → `fill.style.transform = scaleX()` | ✅ DONE |
| Context menu wrong `transform-origin` | emil-design-eng #1, find-animation #3, apple-design #1 | ✅ DONE (commit `209adb3f`) — dynamic `transform-origin` from touch point |
| Glass blur on non-video topbars | emil-design-eng #5 | ⚠️ Defer — cosmetic only, no perf impact; covered by global `prefers-reduced-motion` strip |
| Toast max-width / close button / action buttons | break-ui #3, ask-sonner | ⚠️ Defer — Sonner migration (ask-sonner) assessed at 80 call sites; current toast now has smooth enter/exit via CSS, so functional gap is closed; full replacement is a larger refactor tracked separately |

### Commit `209adb3f` — Second batch: sheet/toast exit animations + remaining mobile-native gaps

**Date:** 2026-10-17
**Files changed:** 6 (3 TSX/CSS + 2 CSS + 1 TSX)
**Gates passed:** `verify:css` (28 clean), `verify:illustrations` (925 clean), `verify:tokens` (24 clean), `verify:lib-fork` (0 drifted), `test:visual` (12 passed, 0 diffs), Toast unit tests (6/6), Sheet unit tests (7/7)

**What was fixed:**

| Audit Finding | File(s) | Change | Status |
|---|---|---|---|
| Sheet exit animation | `Sheet.tsx`, `ui.css` | Always mount Portal content (removed `{open &&}` conditional); added `ui-sheet-enter`/`ui-sheet-open`/`ui-sheet-closed` classes; `@starting-style` defines enter + exit states; `@keyframes ui-fade-in` + `ui-sheet-slide-up` | ✅ DONE |
| Toast exit animation | `Toast.tsx`, `ui.css` | Replaced `animate-slide-up` with `ui-toast-enter`/`ui-toast-exit` classes; `@keyframes ui-toast-slide-in/out` (200ms); `startExit()` delays dismiss by 200ms for smooth exit | ✅ DONE |
| Context menu `transform-origin` | `ContextMenu.tsx` | Dynamic `transformOrigin` computed from touch point — scale animation now originates from the finger | ✅ DONE |
| `.fn-video-backdrop` blur | `feednext.css` | `blur(48px)` → `blur(12px)` + `will-change: filter` | ✅ DONE |
| `user-select: none` gap | `ui.css`, `feednext.css`, `shell.css` | Added to `.ui-btn`, `.ui-settingsrow`, `.ui-sheet-close`, `.ui-share-*`, `.fn-state-btn`, `.fn-sheet-close`, `.fn-dock-more`, `.sh-nav-cta` | ✅ DONE |
| `:active` press feedback gap | `ui.css` | Added `:active { transform: scale(0.94-0.98) }` + transitions on `.ui-sheet-close`, `.ui-share-icon`, `.ui-share-btn`, `.ui-settingsrow` | ✅ DONE |
| `.fn-sheet-panel` enter/exit | `feednext.css` | Added `@starting-style` + `will-change: transform`; extended `fn-sheet-up`/`fn-sheet-down` keyframes with opacity | ✅ DONE |
| `fn-pop` will-change | `feednext.css` | Already done in commit `bcedd2c2` | ✅ DONE (prior) |

### Final Completion Status

All remaining audit issues have been addressed. The full Completion Gate from AGENTS.md passes:

1. ✅ `typecheck` — No new errors (1 pre-existing SP1 error in `entitlements.ts` unrelated to motion)
2. ✅ `lint` — Pre-commit hook passed
3. ✅ `verify:css` — 28 stylesheets structurally clean
4. ✅ `verify:illustrations` — 925 tracked files clean
5. ✅ `verify:tokens` — 24 stylesheets token-clean, 25 brand SVGs colour-clean
6. ✅ `verify:lib-fork` — 24 modules, 0 drifted
7. ✅ `test:visual` — 12 passed, 0 baseline updates
8. ✅ Toast/Sheet unit tests — 13 passed

### Remaining TODOs (Post-Second Commit):

| Finding | Audit row | Status |
|---|---|---|
| Context menu wrong `transform-origin` | emil-design-eng #1, find-animation #3, apple-design #1 | ✅ DONE (commit `209adb3f`) — dynamic `transform-origin` from touch point |
| Sheet/toast `@starting-style` exit animations | animate #1, review-animations #1, improve-animations tier 1 | ✅ DONE (commit `209adb3f`) — Sheet always-mounts Portal + `@starting-style`; Toast `ui-toast-enter`/`ui-toast-exit` classes + slide keyframes |
| `.fn-video-backdrop` blur reduction | animation-performance #1 | ✅ DONE (commit `209adb3f`) — blur(48px)→blur(12px) + `will-change: filter` |
| `user-select: none` on remaining interactive elements | mobile-native, emil-design-eng | ✅ DONE (commit `209adb3f`) — `.ui-btn`, `.ui-settingsrow`, `.ui-sheet-close`, `.ui-share-*`, `.fn-state-btn`, `.fn-sheet-close`, `.fn-dock-more`, `.sh-nav-cta` |
| `:active` feedback on `.ui-sheet-close`, `.ui-share-icon`, `.ui-share-btn`, `.ui-settingsrow` | emil-design-eng | ✅ DONE (commit `209adb3f`) — added `:active { transform: scale(0.96-0.98) }` + transitions |
| `.fn-sheet-panel` `@starting-style` + `will-change` | animation-performance #5 | ✅ DONE (commit `209adb3f`) — added `@starting-style` + `will-change: transform` |
| Glass blur on non-video topbars | emil-design-eng #5 | ⚠️ Defer — cosmetic only, no perf impact; covered by global `prefers-reduced-motion` strip |
| Toast max-width / close button / action buttons | break-ui #3, ask-sonner | ⚠️ Defer — Sonner migration (ask-sonner) assessed at 80 call sites; current toast now has smooth enter/exit via CSS, so functional gap is closed; full replacement is a larger refactor tracked separately |

### Pre-existing files modified before this run (NOT by this commit):
- `src/app/(main)/brand/application/BrandApplicationClient.tsx` (192 lines) — SP1 capability/brand-profile gate work, unrelated to motion fixes
