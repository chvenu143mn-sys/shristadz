# Getnayi — Design System

> Locked direction. Treat as source of truth for all UI.

## Principles

1. **Real shipped product, not concept art.** No decorative typography, no gimmick accents, no uppercase labels. If a top-100 consumer app wouldn't ship it, we don't ship it.
2. **Pure black canvas.** Video feeds live on `#000000`. Surfaces overlay the video, not sit beside it.
3. **System fonts only.** `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`. No web fonts. Faster load, native feel, zero "AI design" tells.
4. **Brand color is scarce.** Indigo (`#6366F1`) appears on exactly one element: the Upload button. Everything else is white-on-black with opacity. Scarcity = intentionality.
5. **Frosted glass for overlays on video only.** Product tags and any element sitting *on top of* video use `rgba(255,255,255,0.12)` + `backdrop-filter: blur(20px)`. Never use glassmorphism on solid backgrounds.
6. **Conventional color signals.** Like = `#FE2C55` (TikTok red). Verified = `#1DA1F2` (Twitter blue). Don't invent new conventions.

## Tokens

### Color

| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#000000` | App background, video feed canvas |
| `--text` | `#FFFFFF` | Primary text |
| `--text-2` | `rgba(255,255,255,0.70)` | Secondary text (captions sub, creator sub) |
| `--text-3` | `rgba(255,255,255,0.45)` | Tertiary text (inactive nav) |
| `--line` | `rgba(255,255,255,0.10)` | Hairline borders, nav top border |
| `--brand` | `#6366F1` | Upload button ONLY |
| `--like` | `#FE2C55` | Like heart (filled state) |
| `--verified` | `#1DA1F2` | Verified badge background |

### Overlay (on-video)

| Token | Value |
|-------|-------|
| glass-fill | `rgba(255,255,255,0.12)` |
| glass-border | `rgba(255,255,255,0.15)` |
| glass-blur | `blur(20px)` |
| scrim-top | `linear-gradient(180deg, rgba(0,0,0,0.35) 0%, transparent 18%)` |
| scrim-bottom | `linear-gradient(180deg, transparent 52%, rgba(0,0,0,0.55) 75%, rgba(0,0,0,0.92) 100%)` |

### Typography

- **Family:** system stack (see principle 3)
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
│  🏠  🔍  ➕  🔔  👤      │  ← navbar, z40, brand upload btn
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

- ❌ Web fonts (Sora, Plus Jakarta, Inter, Manrope) — system stack only
- ❌ Brand color in feed UI — indigo is Upload-button-exclusive
- ❌ Uppercase labels with letter-spacing
- ❌ Colored CTA buttons on product cards
- ❌ Glassmorphism on solid backgrounds
- ❌ Emerald, gold, magenta, or any "designer" accent
- ❌ Drop shadows on cards (only text shadows for legibility on video)
- ❌ Serif typography anywhere
- ❌ Spinner/disc/gimmick animations

## Other Screens

All non-feed screens (profile, search, upload, auth, onboarding) inherit the same tokens:
- Pure black background
- White text with opacity hierarchy
- System fonts
- Brand indigo only for primary actions (submit, upload-confirm)
- `#FE2C55` for destructive/like, `#1DA1F2` for verified/links where applicable
- No glassmorphism (these screens have solid backgrounds)
