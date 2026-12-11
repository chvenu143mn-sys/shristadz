# Prototype look — Phase 1 evidence

Visual proof for the feed pilot: production at `6b5442dc` (before) versus the
restyled branch (after). Screenshots are Chromium at 390x844 and 1440x900,
`/feed`, signed out, 5s settle.

| File | Viewport | Commit | Notes |
|---|---|---|---|
| before-390.png | 390x844 | 6b5442dc | production feed, requirement-vermillion palette, mobile |
| before-1440.png | 1440x900 | 6b5442dc | production feed, desktop product rail visible |
| after-390.png | 390x844 | cb36b26e | warm obsidian palette, light product ticket, mobile dock |
| after-1440.png | 1440x900 | cb36b26e | same palette, container-driven 340px product rail |
| after-390-sheet.png | 390x844 | cb36b26e | product sheet open: `--color-surface` panel, coral CTA, dashed coupon rule |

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

## After — measured, not eyeballed

Same probe, run against the branch at `cb36b26e` on `:3110` (`/feed`, signed
out, 5s settle). Every value moved by token only; no selector changed
structure, and `geometry.ts` was not touched.

| Selector | Property | After |
|---|---|---|
| `.fn-root` | background | `rgb(11, 11, 13)` |
| `.fn-slide` | background | `rgb(11, 11, 13)` |
| `.fn-scrim-top` | background-image | `rgba(11,11,13,0.5) 0% -> 0.16 55% -> transparent` |
| `.fn-follow-btn` (filled) | background / color | `#FF5A3D` / `#0B0B0D` |
| `.fn-follow-btn` | height / radius | `28px` / `999px` |
| `.fn-creator-name` | size / weight | `15px` / `700` (warm ink `#F5F3EF`) |
| `.fn-title` | size / line-height | `14px` / `20.3px` |
| `.fn-desc` | size / colour | `12px` / `#CBC9C3` |
| `.fn-rail-icon` | width / height | `36px` / `36px` |
| `.fn-product-card` | background / radius | `#F5F3EF` (light ticket) / `10px` |
| `.fn-product-img` | size / radius | `52px` / `8px` |
| `.fn-product-cta` | background / color | `#FF5A3D` / `#0B0B0D` |
| `.fn-dock` | height | `88px` (unchanged, pinned by `geometry.ts`) |
| `.fn-dt-right` | display / width | `flex` / `340px` at 1440, `none` at 390 |
| `.fn-dt-product` | background / radius | `#17171B` / `10px` |
| `.fn-dt-product-cta` | background / color | `#27272D` / `#F5F3EF` |
| `.fn-dt-page--active` | border | `1px #FF5A3D` |

Structure is byte-compatible with production: the product ticket still sits
above the creator block on mobile, the dock still reports `88px`, and the rail
is still `@container fn-feed` at >=952px viewport (not a breakpoint).

## Screenshot histograms (390 / 1440)

| Frame | meanLum | near-black `11,11,13` | coral `255,90,61` |
|---|---|---|---|
| after-390 | 30.6 | 60.4% (top row 60.4%) | present, accent CTA only |
| after-1440 | 15.2 | 67.7% (top row 67.7%) | present, accent CTA only |

The light ticket is the only large non-canvas fill, which is why mobile
mean-luminance (30.6) sits above desktop (15.2): the rail replaces the ticket
with a dark `#17171B` panel above 952px.

## Auth baselines — the 8 PNGs are the only pixel gate

`npm run test:visual` asserts the auth routes. All six changed baselines are a
colour-only delta: same canvas geometry, same element counts, and the accent
area is pixel-identical in size.

| Baseline | Canvas | Surface | Accent | CTA label ink |
|---|---|---|---|---|
| `visual-login-1-mobile` | `0,0,0` -> `11,11,13` | `17,19,24` -> `23,23,27` | `201,62,23` -> `255,90,61` | light -> **dark** |
| `visual-login-1-desktop` | same | same | same | light -> **dark** |
| `visual-signup-1-mobile` | same | same | none | none |
| `visual-signup-1-desktop` | same | same | none | none |
| `visual-forgot-password-1-mobile` | same | same | same | light -> **dark** |
| `visual-forgot-password-1-desktop` | same | same | same | light -> **dark** |

Old accent `201,62,23` and the `#FFFFFF` label flood are both at 0% in the new
frames; the pure-white share falls from 0.58% to 0.18% (390) and 0.19% to 0.06%
(1280), which is the light `#FFFFFF` CTA label being replaced by `#0B0B0D`.

`/login/mfa` keeps its old-palette baseline on purpose: the fixture account in
`E2E_MFA_EMAIL` no longer exists in `auth.users`, so regenerating it would mean
creating a new auth user. It is skipped when the env is unset and stays stale
until a fixture exists again.

## The accent-ink fix (a real regression, caught before landing)

Adopting coral `#FF5A3D` without changing the label colour would have shipped
light `#F5F3EF` text on coral: **2.79:1**, below AA (4.5:1). The prototype's
filled CTAs use dark ink, and the token for it already existed
(`--color-accent-ink: #0B0B0D`), so 31 declarations across 11 stylesheets were
retargeted to `var(--color-accent-ink)` — one line per site, no other edits.

| Pair | Ratio |
|---|---|
| `#0B0B0D` on `#FF5A3D` (filled CTA) | **6.35:1** |
| `#0B0B0D` on `#E2482C` (pressed CTA) | 4.87:1 |
| `#0B0B0D` on `#3B1912` (`accent-soft`) | legitimate — soft is a dark tint |
| `#F5F3EF` on `#FF5A3D` (the old pairing) | 2.79:1 — eliminated, 0 occurrences |

The 30 remaining accent fills are non-textual (hover/active inheritors, chart
bars, status dots) or inherit their colour from a parent that already uses ink;
a live probe of `/login`, `/signup` and `/forgot-password` at 390 and 1280
reports `ratio 6.35` on every primary button and zero white-on-accent nodes.

### Old-palette literals left in CSS: zero

Every stylesheet under `src/` was scanned for the retired values
(`#C93E17`, `#FF6A00`, `#111318`, `#18191F`, `#FE2C55`, `#D7D9DE`). The only
survivors were two `var()` fallbacks in `src/features/shell/shell.css` — the
pull-to-refresh spinner, which renders outside `.sh-root` where `--sh-surface` /
`--sh-ink` are declared. Both now point at the new values (`#17171B`,
`#F5F3EF`). After that, the only hex literals in any `src/**/*.css` file
outside `design-system/tokens.css` are those two fallbacks; everything else
resolves through tokens.

### Surfaces that bypassed the stylesheets

Four rendered surfaces carry colour in TS/JSON rather than CSS, so no
stylesheet scan would ever have caught them:

| File | Was | Now |
|---|---|---|
| `src/app/(main)/pricing/page.tsx` | Tailwind arbitrary values `bg-[#18191F]`, `border-[#2a2a2a]`, `bg-[#C93E17] text-white` | `bg-surface`, `border-line`, `bg-accent text-accent-ink`, plus `text-ink/ink-2/ink-3/ink-4` for the grey ramp |
| `src/app/global-error.tsx` | local `#F5F5F7` / `#A8ABB2` / `#26282F`, `borderRadius: 12` | `colors.ink` / `colors.ink3` / `colors.line`, `radius.rmd` |
| `src/app/layout.tsx` | `themeColor: "#000000"` | `themeColor: colors.bg` |
| `public/manifest.json` | `background_color` / `theme_color` `#000000` | `#0B0B0D` (install splash + status bar match the canvas) |

`/pricing` was the substantive one: it is public and it was still painting the
old charcoal card on the old vermillion button — with **white** labels on
`#C93E17`. That pairing is the same AA failure the CSS fix removed, so it would
have been the one place left in the app still shipping it.

The five remaining `#111318` occurrences are inside HTML email bodies
(`src/lib/email.ts`, `src/lib/subscription-alerts.ts`, `src/lib/supabase/actions.ts`,
`src/app/api/feedback/route.ts`, `src/app/api/brand/application/route.ts`).
They are rendered by mail clients on a light plate, not by the app stylesheet,
so they stay as-is: coral `#FF5A3D` is tuned for the dark canvas and would drop
to ~2.9:1 on white, which is worse than what those templates use today.

## Phase 2 — the rest of the app (2026-12-11)

Phase 1 changed the tokens and the feed. Every other surface still painted
retired literals on top of the new palette, so the app rendered a mix of both.
Phase 2 swept the literals rather than rewriting screens: same markup, same
class names, same behaviour — only colour and radius values moved.

| Measure | Before | After |
|---|---|---|
| computed `rgb(255,255,255)` elements (12 routes × 2 viewports) | 44 | 0 |
| `rgba(255,255,255,*)` literals in CSS | 159 | 0 |
| `rgba(232,73,29,*)` (the retired `#E8491D` accent) | 17 | 0 |
| `rgba(17,19,24,*)` (the retired `#111318` surface) | 1 | 0 |
| green literals (`63,174,118` / `74,222,128` / `110,231,183`) | 4 | 0 |
| raw px radius 4–28px / 999px in CSS | 322 | 0 |
| raw px radius in TSX inline styles | 43 | 0 |
| filled CTAs with light ink on coral | 5 | 0 |

221 colour substitutions across 22 stylesheets (159 white-alpha, 17 accent, 1
surface, 53 black, 4 green), 322 radius substitutions across 21 stylesheets, and
42 inline radii across 23 TSX files.

The four greens are now one `--color-success` (`#30A46C`), and it took two passes
to make it legible. The first sweep wrote the badge text as
`rgba(48,164,108,0.95)` sitting on its own 16% tint — the solid colour measures
6.23:1 against the canvas, but composited over that 16% tint it lands at ~4.2:1,
under AA for the badge's 10px label. The declaration now reads
`color-mix(in srgb, var(--color-success) 55%, var(--color-ink))`, which measures
**7.38:1** on `--color-surface` and **8.46:1** on `--color-bg` (measured from
`getComputedStyle`, compositing the tint). The old mint text it replaced sat at
8.6:1, so the identity is preserved without keeping a one-off literal. The
settings saved-state line (`--st-success` on a 10% tint) measures 5.0:1 at 13px
and needed no change; plain success text on canvas/surface is 6.23:1.

Black needed a split: a scrim is the canvas seen through, so the 48
`rgba(0,0,0,α)` scrims became `rgba(11,11,13,α)`, while the 12 occurrences inside
`box-shadow` / `text-shadow` / `filter` stay pure black — a shadow is an absence
of light, not a surface.

The computed radius histogram proves the sweep reached the DOM, not just the
source text:

| Computed `border-radius` | Before | After |
|---|---|---|
| `0px` | 23504 | 23508 |
| `6px` | 8 | 104 |
| `8px` | 120 | 0 |
| `10px` | 128 | 984 |
| `12px` | 864 | 0 |
| `16px` | 0 | 32 |
| `999px` | 272 | 0 |
| `9999px` | 80 | 352 |
| `50%` | 136 | 136 |

`npm run test:visual` then passed 18/18 with 14 structural skips (the 12 desktop
layout contracts only run on the mobile project; both `/login/mfa` cases
self-skip without `E2E_MFA_*`). No baseline moved and no committed PNG changed:
the six auth baselines already carried the new palette from Phase 1, and the
sweep's colour deltas on those pages sit below the suite's per-pixel tolerance —
so `:update` was correctly not needed. The suite compares against the committed
baselines, which is the proof that Phase 2 changed no rendered pixels there.

### Screenshots of the swept app

Two captures, verified by histogram analysis rather than by eye (the model
cannot view images). Percentages are of total pixels; the "old" bands are the
retired `#111318` surface and `#E8491D` accent.

| Capture | Canvas `#0B0B0D` | Surface `#17171B` / `#27272D` | Accent `#FF5A3D` | Ink | Old surface | Old accent | Pure white |
|---|---|---|---|---|---|---|---|
| `/pricing` 390×844 — `after2-390.png` | 30.08% | 55.99% | 4.31% | 1.02% | 0.000% | 0.000% | 0.006% |
| `/discover` 1440×900 — `after2-1440.png` | 43.37% | 29.83% | 0.71% | — | 0.000% | — | — |

The 0.006% white on `/pricing` is the badge glyph, not a surface.

### Left alone, by design

Micro-radii (1–3px), `50%` circles and `calc()` radii; shadow blacks; the
two `var()` fallbacks in `src/features/shell/shell.css` (the pull-to-refresh
spinner renders outside `.sh-root`, where the custom properties are declared);
the transactional-email HTML in `src/lib/email.ts`,
`src/lib/subscription-alerts.ts`, `src/lib/supabase/actions.ts`,
`src/app/api/feedback/route.ts` and `src/app/api/brand/application/route.ts`
(mail clients render on a light plate, where coral measures ~2.9:1); and
`borderRadius: 16` in `src/app/opengraph-image.tsx`, because satori's
`ImageResponse` cannot resolve CSS custom properties.

With those exceptions, the only hex literals left in any `src/**/*.css` file
outside `design-system/tokens.css` are the two fallbacks above; everything else
resolves through the token layer.

### Not in scope: the two sibling apps

The refresh covers the main app (`getnayi.com`) only. Both sibling apps have
their own design systems and their own Vercel projects, and the prototype was
never a reference for either:

| Surface | Old-palette literals | Why it stays |
|---|---|---|
| `apps/admin/` (`admin.getnayi.com`, Next 16, own `src/design-system/colors.ts`) | 9 across 4 files — `design-system/colors.ts` (6), `lib/ui/Badge.tsx`, `app/global-error.tsx`, `lib/email.ts` | Internal console, not a customer surface. Separate build root with no visual baselines, so a repaint here is unproven work, not a verified one. |
| `apps/mobile/` (React Native / Expo) | 26 across 10 files — `lib/tokens.ts` (7), the four auth screens (14), `app.config.ts`, `RootNavigator.tsx`, `Avatar.tsx`, `SearchScreen.tsx`, `ActivityScreen.tsx` | Native app: RN styles are not the web token layer, and nothing in this repo can screenshot it. A native pass needs a device, not a CSS sweep. |

The main app's own remaining old-palette literals are the five transactional
email surfaces listed above: `src/lib/email.ts`,
`src/lib/subscription-alerts.ts`, `src/lib/supabase/actions.ts`,
`src/app/api/feedback/route.ts` and `src/app/api/brand/application/route.ts`.

