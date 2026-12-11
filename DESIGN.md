# Getnayi — Design System

> Locked direction. Treat as source of truth for all UI.
>
> **2026-12-11 — palette revision.** The prototype (`getnayi-ui`) is the design of
> record for colour and radius. The vermillion-on-pure-black direction is retired.
> Every value below is generated into `src/design-system/tokens.css` from
> `colors.ts` / `spacing.ts`; change those files, never the generated CSS.
>
> **2026-12-11 — Phase 2 sweep complete.** Every stylesheet and every TSX inline
> style now resolves colour to the tokens below and radii to
> `--radius-rsm/rmd/rlg/full`: no `rgba(255,255,255,*)` literal, no retired
> `#E8491D`/`#111318`/`#FF6A00`, and no raw px radius above 3px survives outside
> the documented exceptions. The token scale is the only source.

**Dial: ENERGY 1 / RHYTHM 2 / MOTION 1**

## Principles

1. **Real shipped product, not concept art.** No decorative typography, no gimmick accents, no uppercase labels. If a top-100 consumer app wouldn't ship it, we don't ship it.
2. **Warm obsidian canvas.** Video feeds live on `#0B0B0D`, not pure black. Light surfaces (`#17171B` → `#3A3A44`) step up from it; surfaces overlay the video, they do not sit beside it.
3. **Bricolage Grotesque for display, Instrument Sans for text.** Both load through `next/font/google` as `var(--font-display)` and `var(--font-body)`; the system stack is fallback only. (Supersedes the old "system fonts only" and "Geist Sans primary" rules - see Typography invariant.)
4. **One coral accent, spent once per surface.** Accent `#FF5A3D` (6.35:1 on the canvas), filled CTA background the same `#FF5A3D`, press `#E2482C` (4.87:1 against dark ink). The single primary action on a surface (Upload, Sign in, Post, Shop) carries it. Legacy vermillion `#E8491D` / `#C93E17` and orange `#FF6A00` are retired — see **Accent ink**.
5. **Frosted glass for overlays on video only.** Elements sitting *on top of* video use `rgba(245,243,239,0.12)` + `backdrop-filter: blur(20px)` — warm white, never neutral white. Never use glassmorphism on solid backgrounds.
6. **Conventional color signals.** Like = `#FF3D6B`. Verified = warm neutral `#CBC9C3` (no blue anywhere). Don't invent new conventions.
7. **Light rules, not boxes.** Hairlines are drawn in light at low alpha, never in black on black. Elevation comes from the surface ramp, not from stacked borders.

## Tokens

### Color

| Token | Value | Usage |
|-------|-------|-------|
| `--color-bg` | `#0B0B0D` | App background, video feed canvas |
| `--color-surface` | `#17171B` | Charcoal surface (cards, sheets closed state) |
| `--color-surface2` | `#27272D` | Elevated surface (sheets, menus) |
| `--color-surface3` | `#31313A` | Third plane (nested controls) |
| `--color-surface-elevated` | `#3A3A44` | Highest plane |
| `--color-ink` | `#F5F3EF` | Primary text (17.7:1) |
| `--color-ink2` | `#CBC9C3` | Secondary text (11.9:1) |
| `--color-ink3` | `#A3A19C` | Tertiary text, inactive nav (7.6:1) |
| `--color-ink4` | `#94928D` | Lowest readable text (6.3:1 — body-safe, not decorative-only) |
| `--color-line` | `#272728` | Hairline borders |
| `--color-line-soft` | `#19191B` | Faintest rule |
| `--color-line-strong` | `#515151` | Emphasis rule |
| `--color-accent` | `#FF5A3D` | Icons, selected states, small text, filled CTA bg |
| `--color-accent-on-dark` | `#FF7A52` | Accent foreground with headroom (7.6:1) |
| `--color-accent-cta` | `#FF5A3D` | Filled primary CTA background |
| `--color-accent-press` | `#E2482C` | Pressed CTA |
| `--color-accent-ink` | `#0B0B0D` | **Ink on a filled CTA. Never white.** |
| `--color-accent-soft` | `#3B1912` | Tinted accent plate |
| `--color-like` | `#FF3D6B` | Like heart (filled state) |
| `--color-verified` | `#CBC9C3` | Verified badge (warm neutral) |
| `--color-save` | `#F5C518` | Bookmark/save |
| `--color-error` | `#E5484D` | Destructive |
| `--color-success` | `#30A46C` | Success |
| `--color-scrim` | `rgba(11,11,13,0.55)` | Sheet/overlay blocker |

### Overlay (on-video)

| Token | Value |
|-------|-------|
| glass-fill | `rgba(245,243,239,0.12)` |
| glass-border | `rgba(245,243,239,0.15)` |
| glass-blur | `blur(20px)` |
| scrim-top | `linear-gradient(180deg, rgba(11,11,13,0.55) 0%, transparent 100%)` over the 80px header band |
| scrim-bottom | `linear-gradient(0deg, rgba(11,11,13,0.76) 0%, rgba(11,11,13,0.30) 42%, transparent 100%)` over the bottom 36% |

Scrim geometry (the 80px top band, the 36% bottom band, stop positions) is part of
the feed composition and is unchanged by the palette revision — only the colour
stops became warm obsidian.

### Typography

- **Family:** Bricolage Grotesque (`--font-display`) for headlines, Instrument Sans (`--font-body`) for all running text. Both via `next/font/google`, system stack as fallback only
- **Display axes:** Bricolage ships with `opsz` + `wdth`; headings set `font-variation-settings: "wdth" 92, "opsz" 32` and the wordmark `"wdth" 88, "opsz" 24`
- **Weights:** 500 (body), 600 (emphasis), 650 (pills, counts), 700 (names, prices, active tabs)
- **Sizes:**
  - Description: 13px / 1.42 line-height (13.5px for the title)
  - Creator name: 14px / 700
  - Creator sub: 12.5px / 500
  - Action count: 11px / 650
  - Tab active: 17px / 700
  - Tab inactive: 16px / 600
  - Chip: 11.5px / 600
  - Nav label: 10px / 600
  - Product name: 12.5px / 700
  - Product price: 12px / 650
- **On-video text:** every text run over a video carries `text-shadow: 0 1px 10px rgba(0,0,0,0.6)` so it survives a bright frame.

### Spacing & Radius

- Card radius: 10px (`--radius-rmd` — product ticket, buttons, inputs)
- Small radius: 6px (`--radius-rsm` — product image, chips inside cards)
- Large radius: 16px (`--radius-rlg`)
- Pill radius: 9999px (`--radius-full` — chips, follow button, Shop pill)
- Radii come only from these four tokens: a raw px `border-radius` above 3px is a defect. The documented exceptions are micro-radii 1-3px, `50%` circles and `calc()` offsets.
- Nav height: 78px (incl. safe area)
- Touch target min: 44x44px (action rail icons)
- Product dock height: 88px — mirrored in `src/features/feednext/geometry.ts`
  (`FEED_CONSTANTS.dockHeight`). Change both together or the content block drifts.

## Accent ink

Filled primary CTAs are `#0B0B0D` ink on `#FF5A3D` (6.35:1), pressed `#E2482C`
(4.87:1). White on coral is 3.1:1 and fails AA; the white-on-vermillion pairing is
retired with the vermillion palette. Icon and large-text use of the accent is
unrestricted at 6.35:1 on the canvas.

The corollary binds every surface: a filled accent button always carries dark ink,
and the accent never appears as *text* on top of an accent fill (no same-colour
low-contrast labels).

## Product ticket

A product card may carry one accent-filled affordance (the Shop pill). It may not
carry a second accent element, and no accent fill appears anywhere else on a slide.
The ticket is a **light plate** (`--color-ink` ground, `--color-bg` ink) that floats
over the video — it is the one inverted surface in the feed, which is what makes it
read as a product rather than as chrome. It is also the only card allowed an
elevation shadow; nothing else in the feed carries a drop shadow.

## Feed Anatomy

Vertical full-bleed video, snap-scroll. Per card:

```
┌─────────────────────────┐
│ [statusbar]             │  ← system, z30
│                         │
│  Following  For You  🔍 │  ← toptabs, z25, white underline on active
│ [All][Tech][Home]...    │  ← chips, z24, horizontal scroll
│                         │
│                         │
│         (video)         │
│                         │
│                  ♥ 18.4K│  ← action rail, right side, z25
│                  💬 312 │
│                  🔖 2.9K│
│                  ↗ 1.2K │
│                  ♪ audio│  ← music line, z24
│                         │
│  ┌──────────────────┐   │
│  │[img] Pixel Buds  ›│  │  ← product ticket, light plate, ABOVE the creator
│  │      ₹18,990     │   │
│  └──────────────────┘   │
│  ○ Maya Chen ✓  [Follow]│  ← creator row, z25
│  ANC this good at ₹18k..│  ← caption
│                         │
│  🏠  🔍  🏷  🔔  👤      │  ← navbar, z40, brand deals btn
└─────────────────────────┘
```

The ticket sits above the creator block in production because `geometry.ts`
reserves its space there (`contentBlockMaxBottom = dockTop - contentGapToDock`).
The prototype stacks it below; that difference is deliberate and stays.

### Product Ticket (the discovery surface)

- Light plate: `--color-ink` ground, `--color-bg` ink, 10px radius, elevation shadow
- 40x40px product image (6px radius)
- Name (12.5px/700, ellipsis) + store · price (12px/650)
- Discount reads in `--color-accent-press`; MRP and click count at 0.62-0.66 opacity
- One accent-filled **Shop** pill at the right (12px/650); its `::after` stretches
  over the whole card, so the pill is the tap target for the entire ticket
- Tap opens the external store link (Amazon, Flipkart, brand site)
- `:active` → `translate(2px, 2px)`; the card is the only element that moves on press

## What We Don't Do

- ❌ Web fonts beyond Geist (Sora, Plus Jakarta, Inter, Manrope) — Geist Sans is the only webfont, per principle 3
- ❌ Pure black canvas (`#000000`) — the canvas is warm obsidian `#0B0B0D`
- ❌ White ink on an accent fill — use `--color-accent-ink` (dark)
- ❌ Uppercase labels with letter-spacing
- ❌ A second accent element on a product card — the Shop pill is the only one
- ❌ Accent fills anywhere else on a slide
- ❌ Glassmorphism on solid backgrounds
- ❌ Neutral-white glass — the glass fill is warm (`rgba(245,243,239,…)`)
- ❌ Emerald, gold, magenta, or any "designer" accent
- ❌ Drop shadows on cards — the floating product ticket is the single exception
- ❌ Serif typography anywhere
- ❌ Spinner/disc/gimmick animations

## PWA vs browser presentation

Same routes, same data, same features in both modes — presentation only differs:

- **Installed PWA (`display-mode: standalone`)** → native-app presentation: full-bleed immersive surfaces, no install CTAs, no site-like header/nav scaffolds that feel like a website, no breadcrumbs, app-styled sheets, haptics, standalone-aware splash/launch.
- **Browser mode** → web presentation: normal nav/header as appropriate, install CTAs where earned, browser back and URL context assumed.
- Detect with `@media (display-mode: standalone)` and/or `matchMedia("(display-mode: standalone)")`. Never build two separate apps or gate data/features on launch mode.

## Other Screens

All non-feed screens (profile, search, upload, auth, onboarding) inherit the same tokens:
- Warm obsidian background `#0B0B0D`
- Warm-white text with the `ink` → `ink4` hierarchy
- Geist Sans, per principle 3
- Coral accent only for the single primary action per surface, with dark accent ink
- `#FF3D6B` for likes. Verified is warm neutral `#CBC9C3` — no blue anywhere.
- No glassmorphism (these screens have solid backgrounds)
