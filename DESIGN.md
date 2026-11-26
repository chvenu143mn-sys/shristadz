# Getnayi — Design System

> Locked direction. Treat as source of truth for all UI.

**Dial: ENERGY 1 / RHYTHM 2 / MOTION 1**

## Principles

1. **Real shipped product, not concept art.** No decorative typography, no gimmick accents, no uppercase labels. If a top-100 consumer app wouldn't ship it, we don't ship it.
2. **Pure black canvas.** Video feeds live on `#000000`. Surfaces overlay the video, not sit beside it.
3. **Geist Sans primary.** `next/font/google` Geist via `var(--font-geist-sans)`; system stack is fallback only. (Supersedes the old "system fonts only" rule — see Typography invariant.)
4. **One vermillion accent, spent once per surface.** Locked ramp (DESIGN_SYSTEM.md §2.3): accent `#E8491D` (icons/selected/large text, 3.89:1), **filled CTA background `#C93E17` (5.02:1 AA)**, press `#B23511` (6.16:1). The single primary action on a surface (Upload, Sign in, Post, Buy) carries it. Legacy orange `#FF6A00` (2.87:1, AA fail) is banned.
5. **Frosted glass for overlays on video only.** Product tags and any element sitting *on top of* video use `rgba(255,255,255,0.12)` + `backdrop-filter: blur(20px)`. Never use glassmorphism on solid backgrounds.
6. **Conventional color signals.** Like = `#FE2C55` (TikTok red). Verified = neutral grey `#D7D9DE` (no blue anywhere). Don't invent new conventions.

## Tokens

### Color

| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#000000` | App background, video feed canvas |
| `--text` | `#FFFFFF` | Primary text |
| `--text-2` | `rgba(255,255,255,0.70)` | Secondary text (captions sub, creator sub) |
| `--text-3` | `rgba(255,255,255,0.45)` | Tertiary text (inactive nav) |
| `--line` | `rgba(255,255,255,0.10)` | Hairline borders, nav top border |
| `--brand` | `#E8491D` | Icons/selected/large text; filled CTA bg is `#C93E17` |
| `--color-accent-on-dark` | `#FF7A52` | AA-safe accent FOREGROUND for small text/icons on dark (8.16:1 on black). Fills stay on the locked ramp. |
| `--like` | `#FE2C55` | Like heart (filled state) |
| `--verified` | `#D7D9DE` | Verified badge (neutral grey) |

### Overlay (on-video)

| Token | Value |
|-------|-------|
| glass-fill | `rgba(255,255,255,0.12)` |
| glass-border | `rgba(255,255,255,0.15)` |
| glass-blur | `blur(20px)` |
| scrim-top | `linear-gradient(180deg, rgba(0,0,0,0.35) 0%, transparent 18%)` |
| scrim-bottom | `linear-gradient(180deg, transparent 52%, rgba(0,0,0,0.55) 75%, rgba(0,0,0,0.92) 100%)` |

### Typography

- **Family:** Geist Sans primary (`next/font/google`), system stack as fallback only
- **Weights:** 500 (body), 600 (emphasis), 700 (names, prices, active tabs)
- **Sizes:**
  - Caption: 14px / 1.45 line-height
  - Creator name: 15px / 700
  - Creator sub: 12.5px / 500
  - Action count: 12px / 600
  - Tab active: 17px / 700
  - Tab inactive: 16px / 600
  - Chip: 13px / 600
  - Nav label: 10px / 600
  - Product name: 13px / 600
  - Product price: 12.5px / 700

### Spacing & Radius

- Card radius: 12px (product tag), 10px (product image), 8px (small)
- Pill radius: 999px (chips, follow button)
- Nav height: 78px (incl. safe area)
- Touch target min: 44x44px (action rail icons)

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
│  ○ Maya Chen ✓  [Follow]│  ← creator row, z25
│  ANC this good at ₹18k..│  ← caption
│  ┌──────────────────┐   │
│  │[img] Pixel Buds  ›│  │  ← product tag, frosted glass
│  │      ₹18,990     │   │
│  └──────────────────┘   │
│                         │
│  🏠  🔍  🏷  🔔  👤      │  ← navbar, z40, brand deals btn
└─────────────────────────┘
```

### Product Tag (the discovery surface)

- Frosted glass card, 8px padding, 12px radius
- 40x40px product image (8px radius)
- Name (13px/600, ellipsis) + Price (12.5px/700)
- Subtle chevron `›` at right, 0.7 opacity — no colored CTA, no "View" button, no "PRODUCT" label
- Tap opens external store link (Amazon, Flipkart, brand site)
- `:active` → scale 0.98, background bumps to 0.18

## What We Don't Do

- ❌ Web fonts beyond Geist (Sora, Plus Jakarta, Inter, Manrope) — Geist Sans is the only webfont, per principle 3
- ❌ Brand color in feed UI — vermillion is Deals-button-exclusive
- ❌ Uppercase labels with letter-spacing
- ❌ Colored CTA buttons on product cards
- ❌ Glassmorphism on solid backgrounds
- ❌ Emerald, gold, magenta, or any "designer" accent
- ❌ Drop shadows on cards (only text shadows for legibility on video)
- ❌ Serif typography anywhere
- ❌ Spinner/disc/gimmick animations

## PWA vs browser presentation

Same routes, same data, same features in both modes — presentation only differs:

- **Installed PWA (`display-mode: standalone`)** → native-app presentation: full-bleed immersive surfaces, no install CTAs, no site-like header/nav scaffolds that feel like a website, no breadcrumbs, app-styled sheets, haptics, standalone-aware splash/launch.
- **Browser mode** → web presentation: normal nav/header as appropriate, install CTAs where earned, browser back and URL context assumed.
- Detect with `@media (display-mode: standalone)` and/or `matchMedia("(display-mode: standalone)")`. Never build two separate apps or gate data/features on launch mode.

## Other Screens

All non-feed screens (profile, search, upload, auth, onboarding) inherit the same tokens:
- Pure black background
- White text with opacity hierarchy
- Geist Sans, per principle 3
- Vermillion accent only for the single primary action per surface
- `#FE2C55` for likes. Verified is neutral grey `#D7D9DE` — no blue anywhere.
- No glassmorphism (these screens have solid backgrounds)
