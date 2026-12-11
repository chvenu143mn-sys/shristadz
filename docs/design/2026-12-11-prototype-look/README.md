# Prototype look — Phase 1 evidence

Visual proof for the feed pilot: production at `6b5442dc` (before) versus the
restyled branch (after). Screenshots are Chromium at 390x844 and 1440x900,
`/feed`, signed out, 5s settle.

| File | Viewport | Commit | Notes |
|---|---|---|---|
| before-390.png | 390x844 | 6b5442dc | production feed, requirement-vermillion palette, mobile |
| before-1440.png | 1440x900 | 6b5442dc | production feed, desktop product rail visible |
| after-390.png | 390x844 | _filled at Task 5_ | prototype composition, warm obsidian palette |
| after-1440.png | 1440x900 | _filled at Task 5_ | prototype composition + container-driven rail |

The rail appears at >=952px viewport and stays hidden below it. That is
`src/features/feednext/geometry.ts` + `@container fn-feed`, not a breakpoint;
it must not change in this phase.

## Before — measured, not eyeballed

The PNGs are backed by computed-style probes so the delta is checkable without
reading pixels (see `probe-feed.mjs` in the plan's task log):

| Selector | Property | Before |
|---|---|---|
| `.fn-root` | background | `rgb(0, 0, 0)` |
| `.fn-slide` | background | `rgb(0, 0, 0)` |
| `.fn-scrim-top` | background-image | `rgba(0,0,0,0.32) 0% -> transparent` |
| `.fn-follow-btn` (filled) | background / color | `#C93E17` / `#FFFFFF` |
| `.fn-follow-btn` | height / radius | `28px` / `999px` |
| `.fn-creator-name` | size / weight | `15px` / `700` |
| `.fn-title` | size / line-height | `14px` / `20.3px` |
| `.fn-desc` | size / colour | `12px` / `#B8B8B8` |
| `.fn-rail-icon` | width / height | `36px` / `36px` |
| `.fn-product-card` | background / radius | `rgba(17,19,24,0.96)` / `12px` |
| `.fn-product-img` | size / radius | `52px` / `8px` |
| `.fn-product-cta` | background / color | `rgba(255,255,255,0.12)` / `#FFFFFF` |
| `.fn-dock` | height | `88px` (pinned by `geometry.ts`) |
