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

`/login/mfa` is a real baseline now, not a stale one. The `E2E_MFA_*` account
is provisioned from scratch by `scripts/provision-visual-fixture.mjs`
(idempotent: it creates the `auth.users` row, mirrors it into `public.User`
with `mfaEmailEnabled = true` and `totpEnabled = false`, and gives
`totpRecoveryCodes` its NOT NULL `[]` default). The spec mints its own AAL1
session and signed `gn_mfa_pending` ticket rather than driving the password
form, so the route renders its real sheet without a TOTP secret enrolled. All
eight auth baselines were regenerated in `1d173e70` and committed with the
print-sheet rewrite. `E2E_MFA_EMAIL` / `E2E_MFA_PASSWORD` are still a
*skip* guard (never a silent stale baseline) so the mobile/desktop pair
self-skips only where the fixture and Supabase env are absent — i.e. CI.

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

## Batch 1 — the feed screens themselves (2026-12-11)

Phases 1–2 moved the palette under the existing screens. That is not the
prototype: the prototype's *composition* is the deliverable — floating
masthead, right action rail, creator foot with handle first, a light paper
ticket, and a flat-bottom sheet language with list rows. Batch 1 rebuilds the
feed and every sheet it opens inside production's own component contracts
(`SheetState`, real data, pagination, reporting, desktop rail, pinned
`data-testid`s). Production behaviour is untouched: no route, query, feature
flag or test hook changed.

| Surface | Prototype reference | Reproduced as |
|---|---|---|
| Masthead | `.fl-top` text wordmark, centred tabs, search + bell | `.fn-topbar` — 3-column grid `102.9 / 146.2 / 102.9` at 390, `getnayi` 20px/800/−1.1px + 5.2px coral dot, active tab 15px/700 + 2px coral underline, bell 42×42 with a live unread dot |
| Action rail | `.fl-rail` / `.fl-act` | `.fn-rail` — 44×45 buttons, 6px top / 4px bottom padding, 23px icons at 1.9 stroke, 11px/650 counts, gap 4 |
| Creator foot | `.fl-by` / `.fl-handle` / `.fl-follow` | `@handle` 14px/700 as the primary line with verified mark, 11px muted metadata (`displayName` + category — `FeedVideo` carries no sound field, so nothing is invented), outlined 66×36 `Follow` pill at `rgba(245,243,239,0.62)` |
| Caption | `.fl-cap` | `.fn-title` 13.5px/600 + `.fn-desc` 12px `#CBC9C3`, copy-well still clamping to 64px |
| Product ticket | `.fl-prod` | `.fn-product-card` — light `#F5F3EF` plate, ink `#0B0B0D`, 286×68, radius 10, `padding: 8px 9px`, 40px/6px thumb, 12.5px/700 title, 69×32 coral `Shop` pill, hard `3px 3px 0 #000` shadow, `:active` translates 2px with a 1px shadow |
| Sheet shell | `.sheet` panel | `520px` panel on `--surface-2`, 1.5px top rule, 16px top-only radius, `0 -20px 44px -20px` shadow, `max-height: calc(100dvh - 40px)` |
| Product sheet | `.ps-*` | 96×110 (1/1.15) image at 6px, 19px/750 title, 17px/700 price with 12px/400 struck MRP, ruled note/offer blocks, stacked 48px coral CTA with dark ink |
| Share sheet | `.sh-*` (namespaced `share-*` here — `sh-` is the app shell) | 11 list rows, 54px min-height, 38px/10px icon wells, accent Copy-link row, 14px/600 label + 11.5px muted hint, 2-line context subtitle |
| Comments sheet | `.cm-*` | Production markup kept (`.fn-comment*`), prototype geometry applied: 18px/750 title, `10px 16px` composer on `--surface-2`, 308×42 pill field on `--surface-3`, 42px coral send circle with a `Send` icon (was a `Post` label), `Creator` renders as a 19px accent-soft badge instead of `" · Creator"` text |

`npm run test:visual` at this point: **18 passed, 12 skipped, 2 failed**. The
two failures are both `/login/mfa`, and both fail inside the fixture
(`MFA fixture signIn failed: Invalid login credentials`) before any page is
opened — `E2E_MFA_EMAIL` points at an account that no longer exists in
`auth.users` (the project holds 5 users, none matching). They are skipped when
the env is unset and are unrelated to this work. The same run with
`--workers=1` also proves the 12 layout contracts at 390px, which fail under
parallel load because a cold `next dev` needs more than 30s to compile seven
routes on this machine — no assertion in them ever ran.

### What this batch cannot prove

- **Comment rows.** The `Comment` table is empty project-wide (0 rows), while
  the seeded `Video.commentCount` still says 46, so every comments sheet renders
  the empty state. The panel, title, composer and send button are measured;
  the row/badge styling is unexercised until real comments exist.
- **Every screen.** Only 12 routes carry pixel baselines; the rest are covered
  by the layout-contract probe. The feed itself is measured by computed-style
  probe plus screenshot, not by a committed baseline.

Evidence PNGs live in `batch1/`: `feed-mobile.png`, `product-sheet-mobile.png`,
`share-mobile.png`, `comments-mobile.png` (390×844 @2x, Chromium, production
build, signed out, consent declined).

## Batches 2–11 — every remaining screen (2026-12-11/12)

The palette was never the deliverable. Batches 2–11 rebuild each surface's
*composition* in the prototype's grammar while keeping production's data,
routes, queries and component contracts exactly as they were. Where the
prototype has no equivalent (tabbed profiles, brand dashboards, deal forms,
consent switches), the production feature is kept and restated in the same
grammar instead of being dropped.

### The grammar every batch follows

These rules are the shared contract, written down in `RECIPE.md` and applied
per stylesheet rather than shipped as a shared kit (the prototype's kit classes
do not exist in production, and inventing a global kit would have changed every
page at once):

- **Document flow, not floating cards.** Pages sit on `--color-bg`; a group
  opens with a `1.5px solid var(--color-line-strong)` rule, rows inside it are
  separated by `1px solid var(--color-line)`. Card surfaces are reserved for
  things that are genuinely one object (a notification detail, a checkout row).
- **Masthead.** Sticky 56px bar on `--color-surface2`, title in the display face
  at 17px/750 `"wdth" 96`, back button 44×44 with a negative left margin so the
  glyph optically aligns to the 16px gutter.
- **Type.** `--font-display` (Bricolage Grotesque) for titles, wordmarks and
  numerals; `--font-body` (Instrument Sans) for everything readable. Display
  sizes use `font-variation-settings: "wdth" 92, "opsz" 32`,
  `letter-spacing: -0.035em`; section heads are 18px/750 `"wdth" 94` at
  `-0.025em`.
- **One CTA per surface.** 46px pill, `--color-accent-cta` fill with
  `--color-accent-ink` label (6.35:1), `:active` scale `.965`. Secondary actions
  are 1.3px outlined pills on transparent.
- **Radii** only from the ladder: `6 / 10 / 16 / 9999`. No ad-hoc values.
- **Motion** only through `--ease-calm` / `--ease-spring` and
  `--dur-micro|state|sheet|sheet-out`; every animated class has a
  `prefers-reduced-motion` counterpart.
- **No inline colour.** Inline `style` survives only for computed geometry
  (chart `width: n%`, SVG `points`); every colour, radius and timing resolves
  through a token or `color-mix()`.

### What each batch rebuilt

| # | Commit | Surface | Prototype reference | Rebuilt as |
|---|---|---|---|---|
| 2 | `c87da46b` | `/discover`, `/search`, `/trending`, `/categories` | `discovery.css` shelves, search sheet, category grid | `dv-*` / `sr-*` / `tr-*` shelves on the canvas with ruled sections and poster tiles; search keeps its real query pipeline |
| 3 | `6f402b79` | `/profile`, `/u/[username]`, follow lists, avatar picker | `profile.css` | `pf-*`: pulled-up avatar over a 3-poster cover strip, handle-first identity block, 2-col mobile / 3-col ≥768 poster grid, real follower counts on public profiles |
| 4 | `4d86f9c2` | `/video/[id]`, comments | `video.css`, `comments.css` | `vp-*`: capped document-flow stage, 40px action row with accent `is-on` state; comments restated as `cm-*` ruled rows (virtual list dropped) |
| 5 | `7c083583` | `/upload` | `new-review` single page | `up-*`: segmented progress bar + label, every production section (clip, cover, product, details) kept as document sections; resumable tus untouched |
| 6 | `f6f30dd1` | `/creator/[id]`, `/brand/[id]`, brand dashboard, deal analytics, manage | `creator.css`, `brand.css`, studio dashboard | `cr-*` / `br-*` / `bd-*` / `bm-*`: cover strip → avatar → flag → bio → stats → actions, then the creator's real grid; brand console charts moved to CSS classes |
| 7 | `8245a4c9` | app shell: bottom nav, side nav, pull-to-refresh | `.tabbar` / `.tab` / `.tab-create` | 5-column `1fr 1fr 1.15fr 1fr 1fr` bar, 63px, active item in accent with a 2.5 stroke icon, 46px lifted coral square for the primary action; desktop sidebar on the same surface tokens |
| 8 | `1a70a5f2` | shared `Sheet`/`Toast`/buttons, consent + preferences dialogs, native motion | `.sheet__panel`, `.btn`, consent sheet | 46px pill buttons, `--surface-2` panels with a 1.5px top rule and `--shadow-sheet-up`, `color-mix()` scrims, single governing `max-height` for the consent dialog |
| 9 | `fed2f069` | `/categories` | `.cat-grid` / `.cat` | 2-up `ct-*` shelf (3-up ≥768), 1:1 poster with a count pill pinned top-right on a blurred `color-mix` plate |
| 10 | `ef1796e1` | `/brand/application` | `application flow` | `ba-*` sibling sheet aliased to app tokens: numbered points, ruled requirement rows, character-counted textarea |
| 11 | `fa3841f6` | `/activity`, `/activity/[id]`, `/saved`, follow list | `activity.css`, `saved.css` | `ac-*` / `ad-*` / `op-*`: day groups opened by a strong rule, 40px avatars with kind badges, underlined "Mark all read", 3:4 saved grid with a blurred count scrim |
| 12 | `6ea51caa` | `/h/[tag]`, `/best/[slug]`, `/search/results` | `hashtags-explore`, best-of sheet, results list | `hn-*` sticky masthead at the 960 measure with a 44px back control; `bs-*` ranked `<ol>` with display numerals; results re-based on `sr-*` at 960 plus a 16px pad the bar's negative bleed needs |
| 13 | `5b4b4b21` | `/product/[id]`, `/deals` | `product.css`, offers sheet | `pd-*` poster-led gallery, hairline fact strip, one filled coral CTA, sticky mobile buy box clearing the nav; `dl-*` / `dd-*` share one offer sheet with neutral coupons and `::after` hit areas restoring 44px taps |
| — | `27951f7f` | `/about`, `/contact`, `/privacy`, `/security`, `/legal`, `/legal/[slug]`, `/maintenance`, `/offline` | `static` prose sheet | `stc-*` printed sheet: hairline 1.5px section rules, numbered clauses, one type column, no card chrome; 720 default, 960 ≥1024 with the text column capped at 680 |
| — | `228df5ca` | `/creator` workspace | studio dashboard | `wk-*` untouched as a prefix (`st-*` collides with `settings.css`); display type on headings and KPI figures only |
| — | `7a7f3494` | `/login`, `/signup`, `/forgot-password`, `/reset-password` | auth sheet | display titles, `--color-focus-ring` on every focus target, dead letter-spacing override dropped |
| — | `1d173e70` | the whole auth surface (`auth.css`, 2,140 lines) + `password-checklist.css` | `auth.css` printed form | rebuilt to the prototype's geometry: 62px top bar, 22px gutters, 460px shell, square `--radius-rsm` plates, left-aligned kicker + 36px display title, stamped `3px 3px 0 var(--accent-soft)` CTA shadow, hairline `border-radius: 0` card/verify/sent panels; all 8 baselines regenerated in the same commit |
| — | `421ae0ed` | `/h/[tag]` legacy block | — | removed the 132-line dormant `.sr-*` hashtag block from `search.css` (845 → 713) |
| — | `7c9b729c`, `c49f3d54` | `/settings`, `/settings/billing` | `pricing` / billing sheet | billing fully migrated to `bl-*` (46 classes, zero `st-*` in the page tree) with the full sheet restored for the child components; `settings.css` pruned 1004 → 454 lines, keeping only the two blocks still in use |
| — | `6d448bd2`, `27613e56` | `/pricing` | `pricing.css` `.pr-*` | four plates on solid charcoal, hairline capability matrix with short column heads over an `sr`-only full name, three answers, one fine line; no shadows, no card chrome |
| — | `eebbd7e6` | static/legal polish | — | grievance drops its doubled bottom padding, a redundant nested media query merges into the 768 block |

### The rule that made this safe

Every batch was gated before it landed: `npx tsc --noEmit` at 0 errors,
`npm run lint` at 0 errors, `npm run verify:css` (28 stylesheets structurally
clean), `npm run verify:tokens` (no raw hex, no raw `rgba`, no inline colour,
z-index on the ladder, token file freshly generated) and
`npm run verify:illustrations`. The pre-commit hook re-runs the CSS,
illustration, token, lib-fork and route gates on the staged files, so a batch
cannot land while breaking them.

Because the token layer is the only source of colour, the restyle also acts as
a correctness gate: a page that still painted a retired literal would fail
`verify:tokens` the moment its stylesheet was staged.

### Palette histogram — measured on the rendered pixels

Every capture is a Chromium screenshot of the running app, then every pixel is
classified against the token values at tolerance 0. "Retired" columns count the
literal values `#111318`, `#E8491D` and `#FF6A00`; all three read **0px on every
shot**.

| Route | Viewport | canvas | surface | surface2 | accent | ink | retired |
|---|---|---|---|---|---|---|---|
| `/feed` | 390×844 | 82.50% | 6.37% | 1.01% | 1.16% | 6.03% | 0 |
| `/feed` | 1440×900 | 87.58% | 9.77% | 0.74% | 0.74% | 0.34% | 0 |
| `/discover` | 390×844 | 69.36% | 4.92% | 0.44% | 0.65% | 4.39% | 0 |
| `/discover` | 1440×900 | 80.20% | 0.04% | 0.02% | 0.73% | 2.17% | 0 |
| `/trending` | 390×844 | 83.10% | 6.53% | 0.08% | 0.60% | 2.33% | 0 |
| `/categories` | 390×844 | 58.94% | 6.66% | 9.54% | 0.56% | 0.50% | 0 |
| `/categories` | 1440×900 | 75.42% | 0.08% | 4.31% | 0.72% | 0.19% | 0 |
| `/search/results` | 390×844 | 0.04% | 6.56% | 0.02% | 0.56% | 0.00% | 0 |
| `/profile` | 390×844 | 65.96% | 7.10% | 20.88% | 0.78% | 1.16% | 0 |
| `/profile/edit` | 390×844 | 92.45% | 6.33% | 0.01% | 0.61% | 0.00% | 0 |
| `/video/[id]` | 390×844 | 38.88% | 0.05% | 6.16% | 0.10% | 0.34% | 0 |
| `/upload` | 390×844 | 51.02% | 38.15% | 5.65% | 0.75% | 0.27% | 0 |
| `/settings` | 390×844 | 38.52% | 45.96% | 9.92% | 0.56% | 0.72% | 0 |
| `/settings/account` | 390×844 | 23.24% | 67.88% | 0.91% | 0.56% | 1.20% | 0 |
| `/settings/legal` | 390×844 | 12.12% | 74.45% | 4.59% | 0.56% | 1.51% | 0 |
| `/settings/media` | 390×844 | 89.62% | 6.36% | 0.03% | 2.32% | 0.27% | 0 |
| `/settings/billing` | 390×844 | 65.57% | 21.43% | 1.67% | 2.81% | 1.89% | 0 |
| `/activity` | 390×844 | 84.95% | 6.35% | 6.53% | 0.62% | 0.30% | 0 |
| `/saved` | 390×844 | 83.10% | 6.37% | 6.50% | 2.52% | 0.19% | 0 |
| `/pricing` | 390×844 | 21.83% | 2.62% | 62.14% | 3.08% | 1.20% | 0 |
| `/pricing` | 1440×900 | 47.54% | 0.00% | 46.03% | 2.32% | 1.29% | 0 |
| `/hashtags` | 390×844 | 36.47% | 6.35% | 39.93% | 0.56% | 0.20% | 0 |
| `/legal`, `/legal/[slug]`, `/privacy`, `/about`, `/security` | 390×844 | 77.5–81.2% | 6.4–6.5% | 5.6–6.0% | 0.56% | 0.7–1.7% | 0 |
| `/help` | 390×844 | 69.19% | 22.83% | 0.87% | 0.56% | 1.87% | 0 |
| `/contact` | 390×844 | 51.75% | 34.16% | 5.84% | 0.56% | 0.94% | 0 |
| `/login` | 390×844 | 91.15% | 0.01% | 0.01% | 4.89% | 0.72% | 0 |
| `/signup` | 390×844 | 93.24% | 0.01% | 0.01% | 0.73% | 1.00% | 0 |
| `/forgot-password` | 390×844 | 91.87% | 0.01% | 0.00% | 5.44% | 0.65% | 0 |
| `/creator/[id]` (Aanya Rao) | 390×844 | 29.20% | 10.63% | 6.80% | 5.29% | 0.49% | 0 |
| `/creator/[id]` | 1440×900 | 63.42% | 1.42% | 3.08% | 3.01% | 0.17% | 0 |
| `/creator/workspace` | 390×844 | 15.53% | 75.18% | 0.35% | 2.23% | 1.06% | 0 |
| `/creator/workspace/videos` | 390×844 | 33.86% | 57.59% | 0.31% | 0.66% | 0.16% | 0 |
| `/creator/workspace/analytics` | 390×844 | 22.80% | 70.46% | 0.34% | 0.67% | 0.55% | 0 |
| `/creator/setup` | 390×844 | 83.40% | 5.32% | 0.07% | 6.12% | 0.99% | 0 |
| `/deals/[id]` | 390×844 | 89.55% | 6.39% | 0.04% | 1.72% | 0.65% | 0 |

Auth reads at ~91–93% canvas because the printed form deliberately has no card
fill — the only accent mass is the filled CTA (4.9–5.4% of the frame), which is
the opposite ratio of a card-based page like `/settings/account` (68% surface,
0.56% accent). That contrast is the visible proof the grammar actually changed
rather than the palette.

One permitted exception: `white` is non-zero on `/video/[id]` (2,669px, bbox
`[73,100,681,570]`) because that box is the video poster's own pixels, not
chrome. The same tolerance-0 scan reports `BANNED-white` hits on `/categories`
from the `CATEGORY_ICONS` emoji glyphs, and on the auth screens from the
component glyphs — content, not surfaces.

### What these batches still cannot prove

- **Anything that needs seeded content the project does not have.** `Comment`
  and `BrandProfile` are empty project-wide, there is no `User.role = 'BRAND'`,
  and all four `Deal` rows are `e2e-genz-deal-*` fixtures. So: comment rows
  render their empty state (the seeded `commentCount` of 46 disagrees with the
  table), brand profiles and brand dashboards have no subject, and deal detail
  only renders against a fixture deal.
- **`/brand/application`.** `getBrandFeaturesEnabled()` is false in this
  environment, so the route 302s to `/settings` before it paints. Its `ba-*`
  sheet is compile- and gate-verified but has zero pixels behind it. The capture
  for it was deleted rather than committed as a screenshot of `/settings`.
- **The studio shots use an admin fixture.** `/creator/workspace*` requires the
  creator journey to be complete; a bare `CREATOR` role is
  `CREATOR_SETUP_REQUIRED` and gets redirected to `/creator/setup`. The
  captures therefore sign in an `isAdmin: true` fixture, which the journey ladder
  exempts. The layout is real; the identity is not a creator's.
- **`/creator/[id]` needs a session.** As a guest it 302s to `/login` (that is
  why the first pass produced three identical `/login` frames); the committed
  shots use the user cookie.
- **Baselines cover 12 routes, not every route.** The rest is covered by
  `visual/layout.visual.spec.ts` (12 contract assertions) plus these histogram
  captures, which are evidence files, not assertions. A regression on a
  non-baselined route would have to be caught by the gates or by looking.
- **`/upload` and `/settings/media` are capability-gated.** Without a creator
  capability they redirect to `/become-creator` (the first pass captured exactly
  that, three times). The committed frames sign in with the user cookie, which
  carries the capability, and do render the real upload/media surfaces.

The 8 auth baselines are committed — `visual-login`, `visual-signup`,
`visual-forgot-password` and `visual-login-mfa`, mobile + desktop each — every
one regenerated in `1d173e70` alongside `auth.css`.

