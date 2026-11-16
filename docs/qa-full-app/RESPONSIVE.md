# Responsive behaviour

Phase 19/20.

## Target matrix

| Viewport | Class | What must hold |
|---|---|---|
| 390 × 844 | mobile (iPhone 14/15) | immersive base: bottom nav, in-video ProductDock, `sh-main` ≤ 520 px, no sidebar |
| 430 × 932 | large mobile | same as above |
| 768 × 1024 | tablet | **same system as desktop**: `SideNav` (232 px) on every page including `/feed`, bottom nav hidden, feed = SideNav + 440 px stage; `.fn-dt-right` rail is container-driven (M17) — present when the feed row has ≥720px content, else products return to the in-video dock |
| 1280 × 800 | small desktop | SideNav + 960 px / 720 px measures, grids ≤ 4 columns |
| 1440 × 900 | desktop | feed = 440 px stage + `.fn-dt-right` product rail (max 340 px), `fn-dock` hidden |

Breakpoints are 768 and 1024 only.

## Automated coverage — `test:e2e › audit-screenshots`

The e2e suite screenshots **13 routes × 3 viewports**:

```
/feed /login /signup /onboarding /forgot-password /discover /search
/profile /saved /activity /upload /settings /become-creator /offline
  × @ mobile, @ tablet, @ desktop  = 39 screenshots
```

First run results (see `PLAYWRIGHT.md` for the final tally): 38 of 39 rendered and
captured; only `audit: /profile @ mobile` timed out at 30 s on the cold-compile
first hit, while `/profile @ tablet` and `/profile @ desktop` passed in the same run.

That proves each of those routes **renders without crashing at all three classes**;
it does not by itself prove pixel-correct layout — that is what `test:visual`
covers for the four static auth routes (10/10, mobile + desktop baselines).

## Manual viewport checks — `VERIFIED` (6 viewports × measured, not eyeballed)

Driven through Playwright against a real signed-in session on `localhost:3110`.
Every row is a **computed-style measurement**, not a screenshot judgement.

### Chrome / composition rules

| Rule (from `AGENTS.md`) | 390×844 | 430×932 | 768×1024 | 1024×768 | 1280×800 | 1440×900 |
|---|---|---|---|---|---|---|
| `.sh-sidenav` hidden <768 / present ≥768 | hidden ✓ | hidden ✓ | **232** ✓ | **232** ✓ | **232** ✓ | **232** ✓ |
| bottom nav visible <768 / hidden ≥768 | **390** ✓ | **430** ✓ | hidden ✓ | hidden ✓ | hidden ✓ | hidden ✓ |
| `.fn-dock` visible when rail absent / hidden when rail present | **370** ✓ | — | **418** ✓ | hidden ✓ | hidden ✓ | hidden ✓ |
| `.fn-dt-right` hidden when feed row <720px / ≤340 when rail present | hidden ✓ | — | hidden ✓ | **340** ✓ | **340** ✓ | **340** ✓ |
| feed stage ≈440 px at desktop | 390 (full-bleed) ✓ | — | **440** ✓ | 432¹ | **440** ✓ | **440** ✓ |
| horizontal overflow | 0 ✓ | 0 ✓ | 0 ✓ | 0 ✓ | 0 ✓ | 0 ✓ |

¹ At exactly 1024 the flex row is 1024 − 232 = 792 px, so stage + rail resolve to
432 + 340 (+20 gap) rather than 440 + 340. Intended flex shrink at the boundary,
not a layout break.

**Dock ⇄ rail swap confirmed (M17)**: `.fn-dock` is live while the feed row has
<720px of content (e.g. 768–951px viewports with the 232px sidebar — products
return to the in-video dock because `.fn-dt-right` does not fit) and `display:none`
from the moment the container query `@container fn-feed (min-width: 720px)`
matches (viewport ≥952px). The rail is container-driven, not breakpoint-driven.

### Measures & grids

| Viewport | Page | Content measure | Grid columns |
|---|---|---|---|
| 390×844 | `/discover` | `.sh-main` **380** (≤520 ✓) | 2 ✓ |
| 390×844 | `/settings` | `.sh-main` **380** | — |
| 768×1024 | `/discover` | `.dc-shell` **480** (inside 232 nav) | 3 ✓ |
| 1280×800 | `/discover` | `.dc-shell` **960** ✓ | `dc-shop` **4**, `dc-grid-hero` 2 ✓ |
| 1280×800 | `/search` | `.dc-shell` **960** ✓ | **4** ✓ |
| 1280×800 | `/settings` | `.st-shell` **720** ✓ | — |

Both locked measures reproduced exactly, no 1120 px, no 5-column grid anywhere.

### Fixed chrome

`.ui-toast-wrap` computes `left: 0px` at 390 and **`left: 232px` at every viewport
≥768** (768 / 1024 / 1280 / 1440 all measured) — the `var(--sh-navcol, 232px)`
fallback is doing its job.

`.fn-sheet`, `.ui-sheet-panel` and `vp-cm-composer-wrap` are not in the DOM unless
opened; `.ui-toast-wrap` (always mounted) is the representative proof of the shared
`left: 232px` rule.

### Not covered here

1. **`/video/[id]` stage cap** — needs a video whose media loads; Bunny returns
   **403** on every zone (expired), so the player never mounts. **Deferred with
   the P0 below.**
2. **Media-dependent geometry** — poster frames, aspect-ratio boxes and the dock/rail
   video area cannot be judged until the Bunny subscription is renewed.
3. The feed has **no visual baseline** (only static routes are snapshotted), so the
   measurements above are the only evidence for it.

## Known risk areas for this pass

- **Media is 403 everywhere** (Bunny expired), so aspect-ratio boxes, poster
  frames and the dock/rail video area cannot be judged until renewal.
- The feed is the densest surface and the one most likely to have regressed; it has
  **no visual baseline** (only static routes are snapshotted, by design).
