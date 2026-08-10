# Getnayi — Design System ("Signal")

> Complete replacement direction. Treat as source of truth for all UI.
> If a rule is missing here, extend the closest existing rule — never invent a new token, size, or radius ad hoc.

## Direction contract

- **THESIS:** A video shop window the whole market already knows how to read. Zero learning chrome; the content is the interface; color appears only when something is worth an action.
- **OWN-WORLD:** OLED-black canvas, monochrome white-on-black hierarchy, one signal red `#FE2C55` that exists only for Like / Live / primary action. One verified blue `#1DA1F2` because the world already knows it. System typeface. Hairline surfaces. Spring sheets. Nothing decorated, nothing invented.
- **STORY:** Open → video fills the screen → creator, product, price are findable in one glance without reading → one thumb action buys trust (like, save, follow, tap-to-shop) → leave knowing what the product costs and where it goes.
- **FIRST VIEWPORT:** Full-bleed 100dvh video. Top: segmented Following/For You + search affordance, white text on scrim. Right edge: action rail (24px icons, counts below). Bottom-left: creator row, caption (2 lines), product tag on glass. Bottom: 5-slot nav, 49px bar + safe area.
- **FORM:** Mobile-app grammar (this is a PWA that must feel native), category conventions played at full craft — the craft level is the differentiator, not novelty.

## Principles

1. **Shipped-product realism.** No decorative typography, no gimmicks, no uppercase tracked labels. If a top-10 consumer app wouldn't ship it, we don't.
2. **Pure black canvas** `#000000`. Surfaces sit *on* content, never beside it.
3. **System fonts only.** `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`. No web fonts — speed and native feel.
4. **One accent. Total scarcity.** Signal red `#FE2C55` appears only on: filled Like heart, Live/recording indicator, and the single primary CTA of a surface (Sign in / Post / Save changes). Nothing else, ever. Secondary actions are white or `ink-2`, never red.
5. **Frosted glass on video only.** Elements floating over video use `rgba(255,255,255,0.12)` + `blur(20px)`. Never on solid backgrounds — solid screens use flat surfaces.
6. **Conventional signals.** Like = red heart, Verified = blue `#1DA1F2` check. Don't reinvent world-known conventions; the discipline is everything else staying monochrome.
7. **Mobile-first, literally.** Design and build at phone width with safe-area insets; `md:`/`lg:` may *add* desktop polish but never change the phone anatomy.

## Tokens

### Color

| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#000000` | App canvas |
| `--surface` | `rgba(255,255,255,0.06)` | Cards, rows, chips (hairline surface) |
| `--surface-2` | `rgba(255,255,255,0.10)` | Raised: sheets, inputs, pressed cards |
| `--ink` | `#FFFFFF` | Primary text/icons |
| `--ink-2` | `rgba(255,255,255,0.70)` | Secondary text, inactive icons |
| `--ink-3` | `rgba(255,255,255,0.45)` | Placeholders, meta, inactive nav |
| `--line` | `rgba(255,255,255,0.10)` | Hairline borders, dividers |
| `--line-strong` | `rgba(255,255,255,0.18)` | Focused input border, hovering chip border |
| `--accent` | `#FE2C55` | Signal: filled like, live, primary CTA |
| `--accent-ink` | `#FFFFFF` | Text on accent |
| `--accent-soft` | `rgba(254,44,85,0.14)` | Live chip, error tint (sparingly) |
| `--verified` | `#1DA1F2` | Verified badge only |

No other hex values appear in components. Semantics only.

### Overlay (on video only)

| Token | Value |
|-------|-------|
| glass-fill | `rgba(255,255,255,0.12)` |
| glass-border | `rgba(255,255,255,0.15)` |
| glass-blur | `blur(20px)` |
| scrim-top | `linear-gradient(180deg, rgba(0,0,0,0.35) 0%, transparent 18%)` |
| scrim-bottom | `linear-gradient(180deg, transparent 52%, rgba(0,0,0,0.55) 75%, rgba(0,0,0,0.92) 100%)` |

### Typography — 6 sizes, 3 weights. Nothing else.

| Token | Size / Weight | Usage |
|-------|---------------|-------|
| `display` | 24px / 700 | Page titles (empty states, onboarding) |
| `title` | 17px / 700 | Section headers, screen titles |
| `headline` | 15px / 700 | Creator name, list primary text, button labels at lg |
| `body` | 14px / 500 | Body, captions, input text |
| `label` | 13px / 600 | Chips, product name, compact buttons, meta rows |
| `micro` | 12px / 600 | Counts under icons, nav labels, timestamps |

Line-height: 1.2 for display/title, 1.35 headline, 1.45 body/label/micro. Prices always `tabular-nums`. No other sizes exist; if text isn't one of these, it's wrong.

### Icons — one family, 4 sizes, one stroke rule

- Lucide only. Sizes: **16** (inline with label), **20** (rows/settings), **24** (headers, nav), **28** (feed action rail only).
- Stroke: 1.75 passive / 2.0 active. Filled fill="currentColor" only for selected states (liked heart, saved bookmark, active nav).
- Every icon-only control is ≥44×44px (expand hit area, don't enlarge the glyph).

**Semantic registry** (icon choice is design, not developer default — don't substitute):

| Action / meaning | Icon | Notes |
|---|---|---|
| Like | `Heart` | accent `#FE2C55` fill only when active |
| Save / saved tab | `Bookmark` | filled when active |
| Comment | `MessageCircle` | also = "Messages" share target |
| Share | `Share2` | the share glyph; ShareSheet "More" row uses it too |
| External link / open-out | `ArrowUpRight` | product CTA, creator link chips — sharper than box-arrow at 16 |
| Edit profile | `SquarePen` | pen-on-card; never `Wand2` (reads as AI) |
| Mention (activity) | `MessageSquareQuote` | "quoted you"; `AtSign` reserved for the X/Twitter share row |
| Post to X (share row) | `AtSign` | Lucide dropped the brand bird glyph — monochrome-safe substitute |
| Sort order (comments) | `ArrowDownWideNarrow` / `ArrowUpNarrowWide` | wide→narrow depicts ordering; never `ArrowUpDown` (reads as drag) |
| Add image / evidence | `ImagePlus` | upload cover, report dropzone; never `CloudUpload` (reads as sync) |
| Error / failure state | `TriangleAlert` | ink-3, 28px; never `AlertCircle` (reads as info) |
| No internet | `WifiOff` | |
| No results (empty) | `SearchX` | ink-3, quiet narrative at 28 |
| Overflow menu (… ) | `MoreHorizontal` | VideoCard, FeedTabs headers — NOT the share verb |
| LIVE chip | `Radio` | 12px, inside glass chip |
| Back | `ChevronLeft` 24 | ONE back glyph everywhere — never mix in `ArrowLeft` |
| Field icons (mail/lock/user/eye) | `Mail` `Lock` `User` `Eye`/`EyeOff` | 20px, ink-3, inside input |
| Success check | `Check` 16 | ink (white check), never accent |

### Spacing, Radius, Elevation

- Spacing scale: **4, 8, 12, 16, 20, 24, 32** — sections at 24/32, rows at 12/16, inline at 4/8. Nothing else.
- Radius: **8** (small media, image thumbs), **12** (cards, product tag, inputs), **16** (sheets, previews), **pill 999** (buttons, chips, toggles).
- Elevation: one scale — sheets/menus `0 8px 24px rgba(0,0,0,0.45)`. No shadows on cards or lists.
- Screen gutters: 16px phone; content pages pad-bottom `nav height + safe-area`.

### Motion

- Sheets/menus: spring slide, `cubic-bezier(0.32,0.72,0,1)`, 300ms in / 200ms out.
- State changes (like, save, toggle, tab): 150ms `ease-calm`; press feedback `scale(0.98)`.
- Everything interruptible; `prefers-reduced-motion` disables springs.

## Feed anatomy (locked layout)

```
┌─────────────────────────┐
│ Following  For You    🔎│ z30, scrim-top, white text, active = 17/700 + 2px white underline
│                         │
│         (video)         │ full-bleed
│                    ♥ 2.1K│ action rail, z30, 24px icons, counts 12/600 below
│                    💬 148│  like fill = accent only when liked
│                    🔖 96 │
│                    ↗ 18  │
│  ● Maya ✓  [ Follow ]   │ creator row: 38px avatar, 15/700 name, 12.5→micro sub
│  This ₹18k mic test…    │ caption: body, 2 lines max, tap expands
│  ┌─────────────────┐    │ product tag: glass, r12, 40px img r8, name label, ₹ label/700
│  │[img] Pixel Buds ›│   │ no colored CTA
│  └─────────────────┘    │
│ 🏠   🔍   ➕   🔔   👤   │ nav z40: 49px bar, active icon filled + accent dot under
└─────────────────────────┘
```

- Tap targets everywhere ≥44×44. Follow button = white pill (passive) / `ink-2` outline (following) — never accent.
- Product tag is the discovery surface: glass only because it sits on video.

## Pattern rules (apply to every screen)

1. **One primary CTA per screen.** Red. Secondary actions white-outline or ghost. If two things feel equal, demote one.
2. **Headers:** 52px row, back chevron 24px, title `title`, actions 24px icons. Solid `bg`, hairline divider only if scrolled content touches.
3. **Lists/rows:** 64–72px row height, avatar 44px, primary text `headline`, sub `micro ink-2`, trailing affordance 16px chevron.
4. **Cards:** `surface` fill + `line` border, r12, no shadow. Press: scale 0.98 + `surface-2`.
5. **Chips/tabs:** pill, `surface` passive, active = white chip with black text (segmented) or white underline (feed tabs). Never accent chips.
6. **Inputs:** 48px tall, `surface-2` fill, r12, `line` border → focused `line-strong`. Visible label above, error below in `ink-2` + icon, never accent-colored error text (red = reserved signal; use icon + words).
7. **Sheets:** bottom-anchored, r16 top, `surface-2`, grabber 36×4 `ink-3`, spring motion, ≤85dvh, scrim `black/60` (flat, no blur).
8. **Toggles:** track 44×24 pill — off `ink/12`, on white; knob 20px — off `ink-2`, on black. Never accent.
9. **Empty states:** 24px icon in 64px `surface` circle, `title` + `body ink-2`, one clear action.
10. **Toasts:** top-center, pill, `surface-2` + `line`, icon + `label`, 3.5s, no accent checkmarks (white check).

## What we don't do

- ❌ Any accent beside signal red and verified blue — no lime, indigo, emerald, gold, magenta
- ❌ Accent on links, toggles, checkmarks, focus rings, unread dots, badges, secondary buttons
- ❌ Glassmorphism or backdrop-blur on solid backgrounds
- ❌ Drop shadows on cards/lists; gradients except the two scrim tokens
- ❌ Uppercase labels with tracking
- ❌ Icon sizes/strokes outside the 4-size rule; emoji as icons; swapping a registered icon for a generic one (e.g. `AlertCircle` for error, `Wand2` for edit, `CloudUpload` for image-add) — see registry
- ❌ Raw Tailwind colors (`bg-white/12`, `text-sm`, `rounded-xl`) in components — tokens only
- ❌ Serif typography, web fonts, spinners/gimmick loaders
- ❌ Desktop-first containers; `md:` changes that alter phone anatomy

## Non-feed surfaces

Auth, onboarding, profile, settings, upload, discover, search: same tokens, same rules. Primary CTA is the screen's headline action (Sign in, Post video, Save). Everything else is monochrome hierarchy — whiteness steps down (ink → ink-2 → ink-3), surfaces step up (bg → surface → surface-2). That is the whole language.
