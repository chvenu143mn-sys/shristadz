# Getnayi — Design System ("Signal") — S1 Premium (orange direction, 2026-08)

> Complete replacement direction. Treat as source of truth for all UI.
> Tokens are CODE: `src/design-system/{colors,spacing,typography,z}.ts` + `tailwind.config.ts` mappings. Never invent a token, size, or radius ad hoc — extend the closest existing rule.

## Process (MANDATORY — before any UI work)

- Load the `design-taste-frontend` skill and follow it. State the one-line Design Read first: **"Reading this as: \<page kind> for \<audience>, with a \<vibe> language, leaning toward \<design system or aesthetic family>."**
- Dials baseline: DESIGN_VARIANCE 8 / MOTION_INTENSITY 6 / VISUAL_DENSITY 4.
- **Precedence:** this document, `src/design-system/` tokens, and AGENTS.md design rules WIN over the skill's generic rules. The project deliberately locks pure `#000000` canvas, **Geist Sans premium** (`next/font/google` `var(--font-geist-sans)` `display:swap` via `src/app/layout.tsx` + `src/design-system/typography.ts`), and one orange accent — the skill's generic AI-tells (e.g. "no pure black", "no custom font") do not override brand.
- Redesigns are audit-first: run the current surface through the taste skill's brief inference before touching code.

## Direction contract

- **THESIS:** A video shop window the whole market already knows how to read. Zero learning chrome; the content is the interface; color appears only when something is worth an action.
- **OWN-WORLD:** OLED-black canvas, charcoal solid surfaces, monochrome white-on-black hierarchy, one orange accent `#FF6A00` that exists only for primary action. One like pink `#FE2C55` because the world already knows it. One neutral verified `#D7D9DE` check — the modern gray check, not blue. **Geist Sans premium** (`next/font/google` `var(--font-geist-sans)`). Hairline surfaces. Spring sheets. Custom-drawn state illustrations. Nothing decorated, nothing invented.
- **STORY:** Open → video fills the screen → creator, product, price are findable in one glance without reading → one thumb action buys trust (like, save, follow, tap-to-shop) → leave knowing what the product costs and where it goes.
- **FIRST VIEWPORT:** Full-bleed 100dvh video. Top: segmented Following/For You + search affordance, white text on scrim. Right edge: action rail (24px icons, counts below). Bottom-left: creator row, caption (2 lines), product tag on glass. Bottom: 5-slot nav, 49px bar + safe area.
- **FORM:** Mobile-app grammar (this is a PWA that must feel native), category conventions played at full craft — the craft level is the differentiator, not novelty.

## Principles

1. **Shipped-product realism.** No decorative typography, no gimmicks, no uppercase tracked labels. If a top-10 consumer app wouldn't ship it, we don't.
2. **Pure black canvas** `#000000`. Surfaces are SOLID charcoal, sitting *on* content, never beside it.
3. **Geist Sans premium.** `next/font/google` `Geist` `variable: --font-geist-sans` `display:swap` via `src/app/layout.tsx` (`geistSans.variable` on `<html>`) + `src/design-system/typography.ts` `sans[0]=="var(--font-geist-sans)"` + `src/app/globals.css` + `src/features/feednext/feednext.css` `--fn-font`. Fallback stack `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto` — never primary. Self-hosted, no external request. **FONT INVARIANT:** break any of `next/font/google` import / `html className` / `typography.sans[0]` / `globals.css` → fix or update guards + this doc.
4. **One accent. Total scarcity.** Orange `#FF6A00` appears only on the single primary CTA of a surface (Sign in / Upload / Post / Save changes). Nothing else, ever. Secondary actions are white or `ink-2`, never orange.
5. **Frosted glass on video only.** Elements floating over video use `rgba(255,255,255,0.12)` + `blur(20px)`. Never on solid backgrounds — solid screens use flat charcoal surfaces.
6. **Conventional signals.** Like = pink `#FE2C55` heart, Verified = neutral `#D7D9DE` check. Don't reinvent world-known conventions; the discipline is everything else staying monochrome.
7. **Mobile-first, literally.** Design and build at phone width with safe-area insets; `md:`/`lg:` may *add* desktop polish but never change the phone anatomy.

## Tokens

### Color (src/design-system/colors.ts)

| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#000000` | App canvas |
| `--surface` | `#111318` | Cards, rows, chips (premium charcoal) |
| `--surface-2` | `#18191F` | Raised: sheets, inputs, pressed cards |
| `--surface-3` | `#1E1F26` | Even lighter: hover/pressed steps |
| `--ink` | `#FFFFFF` | Primary text/icons |
| `--ink-2` | `rgba(255,255,255,0.70)` | Secondary text, inactive icons |
| `--ink-3` | `rgba(255,255,255,0.48)` | Placeholders, meta, inactive nav |
| `--line` | `rgba(255,255,255,0.10)` | Hairline borders, dividers |
| `--line-strong` | `rgba(255,255,255,0.18)` | Focused input border, hovering chip border |
| `--accent` | `#FF6A00` | Primary CTA only |
| `--accent-ink` | `#FFFFFF` | Text on accent |
| `--accent-soft` | `rgba(255,106,0,0.14)` | Live chip, accent tint (sparingly) |
| `--error` | `#E5484D` | Destructive actions |
| `--success` | `#30A46C` | Success feedback |
| `--like` | `#FE2C55` | Like heart fill only |
| `--verified` | `#D7D9DE` | Verified badge only |
| `--glass-fill` / `--glass-border` | `rgba(255,255,255,0.12)` / `rgba(255,255,255,0.15)` | On video only |

No other hex values appear in components. Semantics only.

### Radius (src/design-system/spacing.ts)

- `rsm` **8px** — small media, image thumbs
- `rmd` **12px** — BUTTONS, cards, product tag, inputs, follow button
- `rlg` **16px** — sheets, previews
- `full` **9999px** — chips, toggles, avatars ONLY. Buttons are rmd, never pill.

### Spacing & elevation

- Scale: **4, 8, 12, 16, 20, 24, 32, 40, 48, 64** — sections at 24/32/40, rows at 12/16, inline at 4/8, hero/empty-state breathing at 64.
- Elevation: one shadow — sheets/menus `0 8px 24px rgba(0,0,0,0.45)`. No shadows on cards or lists.
- Screen gutters: 16px phone; content pages pad-bottom `nav height + safe-area`.

### Z-index ladder (src/design-system/z.ts) — use tokens, never raw values

| Token | Value | Usage |
|-------|-------|-------|
| `z-base` | 0 | Page content |
| `z-overlay` | 10 | In-content overlays |
| `z-chrome` | 20 | Sticky chrome, skeletons |
| `z-header` | 30 | Feed header/tabs, action rail, scrims |
| `z-nav` | 40 | Bottom nav |
| `z-sheet` | 50 | Sheets, menus |
| `z-toast` | 60 | Toasts |
| `z-critical` | 100 | Offline veil, topmost states |

### Typography — Geist Sans + 8 sizes, 3 weights. Nothing else. (src/design-system/typography.ts)

**Family:** `Geist Sans` via `next/font/google` `variable: --font-geist-sans` `display:swap` — `src/app/layout.tsx` `Geist({ variable: "--font-geist-sans" })` → `<html className={geistSans.variable}>` → `src/design-system/typography.ts` `sans[0]=="var(--font-geist-sans)"` → `tailwind.config.ts` `fontFamily` → `src/app/globals.css` `font-family: var(--font-geist-sans), ui-sans-serif, system-ui, ...` → `src/features/feednext/feednext.css` `--fn-font`. System stack is fallback only. Do NOT revert to system-primary without updating this doc + guards.

| Token | Size / Weight / Line-height | Usage |
|-------|---------------|-------|
| `displayLg` | 28px / 700 / 1.15 | Large hero headlines (max 2 lines) |
| `display` | 24px / 700 / 1.2 | Page titles (empty states, onboarding) |
| `title` | 18px / 700 / 1.25 | Section headers, screen titles |
| `headline` | 16px / 700 / 1.35 | Creator name, list primary text |
| `body` | 15px / 400 / 1.5 | Body, captions, input text |
| `caption` | 14px / 400 / 1.4 | Meta info |
| `label` | 13px / 600 / 1.5 | Chips, product name, button text |
| `micro` | 12px / 600 / 1.5 | Counts under icons, nav labels, timestamps |

Prices always `tabular-nums`. If text isn't one of these, it's wrong.

**Invariant & guards (regression-locked):**
- `src/design-system/typography.ts` `// FONT INVARIANT: Geist Sans premium` — grep-checked.
- `src/design-system/typography.scale.test.ts` — asserts `sans[0]==var(--font-geist-sans)`, `sans` includes fallback, no `Inter` default, `globals.css` contains `var(--font-geist-sans)`.
- `src/app/layout.tsx` — `next/font/google` `Geist` import + `variable: --font-geist-sans` + `html className geistSans.variable`.

### Motion (src/design-system/spacing.ts → animations block)

| Token | Value |
|-------|-------|
| duration-micro | 90ms (pressed states) |
| duration-state | 150ms `ease-calm` (like, save, toggle, tab) |
| duration-sheet | 300ms in / 200ms out, `cubic-bezier(0.32,0.72,0,1)` (spring slide) |
| fade-in | 200ms `ease-calm` |
| slide-up / slide-down | 300ms / 200ms spring (sheets) |
| shimmer | 1.8s linear infinite (skeletons) |

Rules: animate **transform + opacity only** (hardware accelerated); everything interruptible; `prefers-reduced-motion: reduce` kill-switch in `globals.css` (0.01ms). Illustration travel dots ship a static variant (`animate={false}`).

## Illustration system (custom, this family only)

- **Motif family:** hand-drawn SVG motifs in `src/components/illustrations/` — currently `DiscoveryPath` (120 viewBox, cubic path, quiet ink-3 under-stroke at 25% opacity, accent travel-stroke + accent start dot, animated white dot riding the path via SMIL at 2.4s; scales via `size`, `aria-label`, `animate` flag).
- **Wiring:** `LoadingState` defaults to an animated DiscoveryPath (120); `EmptyState` / `ErrorState` / `SuccessState` accept an `illustration` prop and fall back to monochrome icons (`TriangleAlert` 28 ink-3, etc.).
- **Rules:** state/empty/loading surfaces use THIS custom family — never stock illustration libraries, emoji, or div-based fake art. Monochrome plus accent sparingly (the accent stroke/dot is the only color). One motif family per app; a new motif must follow the same anatomy (quiet under-path + colored stroke + moving dot) unless the redesign explicitly extends the family.

## Icons — one family, 4 sizes, one stroke rule

- Lucide only (imported directly from `lucide-react`; the legacy custom icons module was deleted in S1). Sizes: **16** (inline with label), **20** (rows/settings), **24** (headers, nav), **28** (feed action rail only).
- Stroke: 1.75 passive / 2.0 active. Filled `fill="currentColor"` only for selected states (liked heart, saved bookmark, active nav).
- Every icon-only control is ≥44×44px (expand hit area, don't enlarge the glyph).

**Semantic registry** (icon choice is design, not developer default — don't substitute):

| Action / meaning | Icon | Notes |
|---|---|---|
| Like | `Heart` | `like` pink fill only when active |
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
| Overflow menu (…) | `MoreHorizontal` | VideoCard, feed headers — NOT the share verb |
| LIVE chip | `Radio` | 12px, inside glass chip |
| Back | `ChevronLeft` 24 | ONE back glyph everywhere — never mix in `ArrowLeft` |
| Field icons (mail/lock/user/eye) | `Mail` `Lock` `User` `Eye`/`EyeOff` | 20px, ink-3, inside input |
| Success check | `Check` 16 | ink (white check), never accent |

## Feed anatomy (locked layout)

```
┌─────────────────────────┐
│ Following  For You    🔎│ z-header, scrim-top, white text, active = 17/700 + 2px white underline
│                         │
│         (video)         │ full-bleed
│                    ♥ 2.1K│ action rail, z-header, 24px icons, counts micro below
│                    💬 148│  like fill = --like pink only when liked
│                    🔖 96 │
│                    ↗ 18  │
│  ● Maya ✓  [ Follow ]   │ creator row: 38px avatar, headline name, neutral ✓, follow = rmd
│  This ₹18k mic test…    │ caption: body, 2 lines max, tap expands
│  ┌─────────────────┐    │ product tag: glass, rmd, 40px img rsm, name label, ₹ label/700
│  │[img] Pixel Buds ›│   │ no colored CTA
│  └─────────────────┘    │
│ 🏠   🔍   ➕   🔔   👤   │ nav z-nav: 49px bar, active icon filled + accent dot under
└─────────────────────────┘
```

- Tap targets everywhere ≥44×44. Follow button = white rmd (passive) / `ink-2` outline rmd (following) — never accent.
- Product tag is the discovery surface: glass only because it sits on video.

## Pattern rules (apply to every screen)

1. **One primary CTA per screen.** Accent orange. Secondary actions white-outline or ghost. If two things feel equal, demote one.
2. **Headers:** 52px row, back chevron 24px, title `title`, actions 24px icons. Solid `bg`, hairline divider only if scrolled content touches.
3. **Lists/rows:** 64–72px row height, avatar 44px, primary text `headline`, sub `micro ink-2`, trailing affordance 16px chevron.
4. **Cards:** `surface` fill + `line` border, rmd, no shadow. Press: scale 0.98 + `surface-2`.
5. **Chips/tabs:** pill, `surface` passive, active = white chip with black text (segmented) or white underline (feed tabs). Never accent chips.
6. **Inputs:** 48px tall, `surface-2` fill, rmd, `line` border → focused `line-strong`. Visible label above, error below in `ink-2` + icon, never accent-colored error text (orange = reserved signal; use icon + words).
7. **Sheets:** bottom-anchored, rlg top, `surface-2`, grabber 36×4 `ink-3`, spring motion, ≤85dvh, scrim `black/60` (flat, no blur).
8. **Toggles:** track 44×24 pill — off `ink/12`, on white; knob 20px — off `ink-2`, on black. Never accent.
9. **Empty/loading/error states:** custom illustration from the family (DiscoveryPath for loading/empty discovery, `SearchX` for no results, `TriangleAlert` for failures), then `title` + `body ink-2`, one clear action.
10. **Toasts:** top-center, pill, `surface-2` + `line`, icon + `label`, 3.5s, no accent checkmarks (white check).

## What we don't do

- ❌ Any accent beside orange `#FF6A00` and like pink `#FE2C55` — no indigo, blue, emerald, gold, magenta. Verified is neutral gray, never blue.
- ❌ Pill buttons — buttons are rmd (12px); pill is for chips/toggles/avatars
- ❌ Accent on links, toggles, checkmarks, focus rings, unread dots, badges, secondary buttons
- ❌ Glassmorphism or backdrop-blur on solid backgrounds
- ❌ Drop shadows on cards/lists; gradients except the two scrim tokens
- ❌ Uppercase labels with tracking
- ❌ Icon sizes/strokes outside the 4-size rule; emoji as icons; swapping a registered icon for a generic one (e.g. `AlertCircle` for error, `Wand2` for edit, `CloudUpload` for image-add) — see registry
- ❌ Raw hex values or ad hoc Tailwind utilities (`bg-white/12`, `text-sm`, `rounded-xl`) in components — tokens only
- ❌ Stock illustration libraries, emoji art, or div-based fake illustrations — custom family only
- ❌ Serif typography, spinners/gimmick loaders (Geist Sans via `next/font/google` is the ONLY web font — do not add a second family without updating Typography invariant + guards)
- ❌ Desktop-first containers; `md:` changes that alter phone anatomy

## Non-feed surfaces

Auth, onboarding, profile, settings, upload, discover, search: same tokens, same rules. Primary CTA is the screen's headline action (Sign in, Post video, Save) in accent orange. Everything else is monochrome hierarchy — whiteness steps down (ink → ink-2 → ink-3), surfaces step up (bg → surface → surface-2). That is the whole language.

### Discover anatomy (redesigned 2026-08 v2 — chart discovery)

`src/app/(main)/discover/DiscoverClient.tsx` is the Discover contract. Goal: "One screen, one decision" — a curated chart, calm chrome, energetic content. Reads like a live top-chart, not a catalogue. Four locked pillars hold: pure black canvas, solid charcoal surfaces, monochrome whitespace hierarchy, ONE orange accent. No new colors, no new radius values, no new type sizes.

**Singular pillars that must not drift:**

1. Pure `#000000` canvas; all surfaces are solid charcoal (`surface`/`surface-2`); glass appears ONLY over imagery.
2. Monochrome hierarchy: ink → ink-2 → ink-3 tiers; the only color is like-pink `#FE2C55` on like hearts and orange `#FF6A00` in EXACTLY two places: the empty-state Upload CTA and the `#1` live rank dot (the single pulsing element on the page).
3. Rank numerals are the chart's energy — bold monochrome `tabular-nums`, `drop-shadow` over imagery. No colored rank chips, no gradient borders.
4. Comfort rules: real hot-zone (`Flame` icon is `text-ink`, never accent), image cards always `aspect-ratio: 3/4` (uniform), section spacing `pt-7` (28px), titles `text-title`/`ink`, metadata `ink-2`/`ink-3`. Engagement comes from real data (likes heat, New badges, rank ladder), never fake deltas or invented counters.

**Layout order (top → bottom), four sections:**

1. Category chips — compact h-8 pills, capped at 8 visible; overflow rail.
2. Sticky section nav (`Top 10 / Shop the look / Creators / Fresh drop`) — h-8 pills, active = `bg-ink text-bg`; anchors with `scroll-mt-28` + URL sync (`?s=<key>` via `history.replaceState`, IntersectionObserver active tracking; `?s=` deep-link scrolls on load). Rendered only when ≥2 sections exist.
3. **Top 10 this week** — hero ladder: `#1` at 2/3 width + `#2`/`#3` stacked in the 1/3 column (grid `2fr 1fr`, all 3:4) + graded horizontal rail `#2`–`#10` (`#2–#4` wide 42vw/168px, `#5–#10` narrow 30vw/124px, 3:4). Hero carries the `#1` pill with the orange pulse dot, a 24px creator row, like-heat, disclosure chip (if any), and a glass product tag.
4. **Shop the look** — 2-col product cards (square image, "Worn by <creator>" scrim label = commerce tied to content, `ArrowUpRight` affordance) followed by a compact brand strip (40px logos + follower counts). Brands travel with products, never alone.
5. **Editorial rest strip + Creators to follow** — text-only break: `text-display` bold line ("Creators setting this week's look.") + one ink-3 support line, zero imagery — the eye-relief beat. Then compact 150px creator cards (48px avatar, follow via real `useFollow` hook → `/api/users/:id/follow`, 401 → `/login`).
6. **Fresh drop** — 2-col 3:4 grid deduped vs Top 10; `New` glass badge only when `createdAt` < 3 days old (real signal).

**Motion contract (the diet):**

- Entry reveals: `opacity 0 + y8 → 1/0`, 200ms `cubic-bezier(0.2,0.8,0.2,1)`, `once: true`; stagger ≤40ms and only inside the Shop-the-look grid.
- Hover is desktop finish ONLY (`md:`): imagery `scale-[1.02..1.04]`; never mutates mobile anatomy.
- EXACTLY ONE pulsing element on the page: the `#1` live dot (`motion-safe:animate-ping` + accent).
- `prefers-reduced-motion` collapses everything: reveals static, ping off, smooth-scroll → auto. Only `transform`/`opacity` animate.

**Engagement mechanics (what keeps scrolling):**

- Chart psychology: rank numerals + graded card scale make the "who's #1" story legible in one glance; "See all" → `/trending` for the full chart.
- Real data only: like-counts (`formatCount`), `New` on <3-day drops. No fabricated "▲ from #3" deltas — never ship fake metrics.
- Anchor nav = browsable chart app; each section is deep-linkable/shareable.
- "Shop the look" pairing is the product thesis: items surfaced with the creator who made them trend.
- Randomization/ordering: Top 10 = `get_trending_data` rank order (server-side freshness); "For you" reordering is a future personalization hook, NOT a client reshuffle.

**States:**

- Empty: `EmptyState` + `DiscoveryPath` illustration + title "Nothing to explore yet" + body + single "Upload a video" accent CTA (`/upload`).
- Loading: `DiscoverSkeleton` in `src/components/ui/Skeleton.tsx` (chips → section nav → hero 2fr/1fr ladder + 3 rail cards → shop 2×2 → creator cards → fresh 2-col grid), wired in `src/app/(main)/discover/loading.tsx`.

Do NOT reintroduce: an ungraded 4:5 hero, equal-height rails, separate "Trending products" / "Shop by brand" sections, ad hoc hex colors, miniature `aspect-ratio` values, or mock follow state on this page — the contract above is regression-locked.

### AuthShell invariant (regression-locked)

`src/components/auth/AuthShell.tsx` is the single source of truth for `/login`, `/signup`, `/forgot-password`, `/reset-password`. Past regression: title/subhead drifted left (`text-left` / missing `text-center`) while logo + form stayed centered → broken flow.

**Contract — do not break without updating guards:**
- Outer: `flex flex-1 flex-col items-center px-6` centers the stack.
- Inner: `mx-auto flex w-full max-w-md flex-col` groups logo (240px centered) + header + form in the SAME `max-w-md` wrapper. No separate containers.
- Header: `mb-8 text-center`; `h1` and `subhead` both `text-center`; eyebrow `text-center`; subhead `mt-2`. Never `text-left`.
- Spacing: logo → 32px (`mb-8`) → form → 32px (`pt-8` footer). Tokens only.
- TestIDs `auth-shell`, `auth-shell-outer`, `auth-shell-inner`, `auth-header`, `auth-title`, `auth-subhead` exist for guards.

**Guards (must stay green):**
- `src/components/auth/AuthShell.test.tsx` (vitest) — class + containment checks, runs on `npm test`.
- `tests/e2e/auth.spec.ts` (playwright) — class + geometric centering on real `/login`, runs on `npm run test:e2e`.
- Source comment `LAYOUT INVARIANT` in `AuthShell.tsx` — grep-checked by the unit test.
