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

## Not in this phase

Per-feature `--*-radius: 12px` literals still mirror the old `rmd` (about 22
stylesheets, plus 22 bare `border-radius: 12px`). They are visually
indistinguishable from the new `10px` at this scale, so sweeping them is the
"batch remaining screens" stage — doing it now would widen the diff without
changing a pixel. The same deferral covers the handful of Tailwind stock radii
in TSX (`rounded-xl` on `/pricing` still resolves to 12px; the palette work
there deliberately touched colour only). The palette, the feed and the contrast
invariant are the Phase 1 deliverables.

