# Getnayi — Design-Token & Visual-Language Spec (01)

> **Build-ready spec extracted from the shipped codebase** (repo `SHRISTY`, extracted 2026-10-20, re-verified 2026-11-14).
> Sources of truth, in order: `src/design-system/{colors,spacing,z,typography}.ts` → generated `src/design-system/tokens.css` → `src/app/globals.css` → feature stylesheets (`src/features/**/*.css`) → `DESIGN.md` / `DESIGN_SYSTEM.md` (historical rationale; where they disagree with code, **code wins** — see Doc drift notes at the end).

> **Reconciliation (2026-11-14, EGM consolidated review):** the code is the
> source of truth; the following documented values were stale and are corrected
> here (code verified in `src/design-system/colors.ts` / `z.ts` /
> `tokens.css`):
> - **Legacy alpha → solid composites (B1):** the shipped tokens are solid
>   hex, not rgba: `--color-ink2` = `#B8B8B8` (was `rgba(255,255,255,.70)`),
>   ink3 = `#A0A0A0` (was .60), ink4 = `#5D5D5D` (was .32),
>   line = `#292929` (was .10), line-soft = `#1F1F1F` (was .06),
>   line-strong = `#3C3C3C` (was .18),
>   accent-soft = `#331A13` (was `rgba(232,73,29,.16)`).
> - **z-index (B2):** `--z-critical` = **9999** (not 100); `fn-flash` uses
>   `--z-overlay` (10), not 15; feed topbar uses `--z-header` (30).
> - **Enforcement scope (M8):** `verify-tokens.mjs` scans **feature
>   stylesheet custom properties** for new raw literals and checks
>   `tokens.css` staleness. It does NOT scan inline styles/JS/`<svg>`
>   attributes — the "never write raw hex/rgba" rule is enforced at the
>   stylesheet-custom-property level, not everywhere.
> - **Recipe values are conceptual (M3/M4):** `rgba(…)` literals in recipes
>   are legacy descriptions; emit tokens/Tailwind classes. The line family
>   maps to the solid tokens above.
> - **Known deviations (M9/N8):** `--shadow-card` 0.40 vs on-video `.32`;
>   `--dur-sheet` 300ms vs animation table 260ms; JS `pop .15` vs CSS
>   `fn-pop` 280ms; ink3 contrast ~7:1 vs ≈7.5:1 — where code differs, code
>   wins.
> - **`/product` width (M10):** master guide groups product under 960px
>   browse; this Part §9 cites `product.css:30` as 720px narrow. AGENTS.md
>   agrees with the master guide → **960px** is correct; §9's 720px citation
>   is stale.

---

## How to use this file

1. **Never write raw hex/rgba in components.** Every color goes through a `--color-*` token (Section 1) or a Tailwind class derived from it (e.g. `bg-surface-2`, `text-ink-3`). This is machine-enforced: `scripts/verify-tokens.mjs` fails CI if a feature stylesheet declares a *new* raw color literal in a custom property, or if `tokens.css` is stale vs `src/design-system/*.ts`. Change tokens by editing `src/design-system/colors.ts` / `spacing.ts` / `z.ts`, then regenerating (`npm run design:tokens → scripts/gen-tokens.mjs`) — never hand-edit `tokens.css`.
2. Feature stylesheets are all built the same way: a feature root scopes aliases of the global tokens (e.g. `.fn-root { --fn-surface: var(--color-surface); }`, `feednext.css:3`), and every rule inside consumes only those aliases. When you build a new surface, follow this pattern: declare your `--<prefix>-*` aliases as `var(--color-*)`, then use only the aliases (verified pattern in `feednext.css`, `shell.css`, `ui.css`, `video.css`, `product.css`, `auth.css`, `discover.css`, `deals.css`). `--<prefix>-radius` values (the few `12px/16px` re-declarations inside aliases) are the historical exception; tokens.css `--radius-*` remain the global scale.
3. All surfaces are **dark-only** (`color-scheme: dark`, `globals.css:6`); there is no light theme.
4. Tailwind v4 (`@import "tailwindcss"` + legacy `@config "../../tailwind.config.ts"`, `globals.css:1-3`) exposes the tokens as utilities: colors `bg-bg`, `bg-surface-2`, `text-ink-3`, `text-accent`, `bg-accent-cta`, `border-line-strong`, `bg-glass-fill`, `text-like`, `text-verified`, `text-error`, `text-success`, `text-save`, `bg-scrim`, `text-focus`…; radius `rounded-full rounded-rlg rounded-rmd` + key `rounded-rsm`; shadows `shadow-sheet shadow-sheet-up shadow-card shadow-toast`; easing `ease-calm ease-spring`; durations `duration-micro/state/sheet/sheetOut`; type `text-micro text-label text-caption text-body text-headline text-title text-display text-displayLg`; `z-base…z-critical` (config `tailwind.config.ts:8-39`).
5. Accessibility contract baked into tokens (do not violate): body text ≥ 4.5:1, large text/UI components ≥ 3:1, minimum hit target 44×44px, `font-variant-numeric: tabular-nums` on all numbers (prices, counts, stats).

---

## 1. Color system

Every token below is emitted to `:root` in `src/design-system/tokens.css` (generated from `src/design-system/colors.ts`). Named "do-not" column is the actual enforced/commented rule.

### 1.1 Canvas & solid elevation ramp (all solids, dark-only)

| Token | Value | Usage | Do-not |
|---|---|---|---|
| `--color-bg` | `#000000` | App background, video canvas. `html,body` bg (`globals.css:37`), `viewport.themeColor` (`layout.tsx:92`) | Never a white/near-white fill; canvas is locked pure black |
| `--color-surface` | `#111318` | Base surface: cards, sheets, inputs, list rows, bottom sheet body | No translucency on sheets/cards at rest |
| `--color-surface2` | `#18191F` | Raised surface: hover fills, secondary buttons, chips, knobs, product image well, composer field | — |
| `--color-surface3` | `#1E1F26` | Highest "raised": icon bubbles (`.ui-listrow-icon`, `.ui-settingsrow-icon`), skeleton highlight stop, sheet handles | — |
| `--color-surface-elevated` | `#1F2128` | Floating menus/context menus above everything (`.ntv-menu`, `native.css:95`) | Never below surface3 visually |

Rule: surfaces are **solid charcoal**, layered by ramp — you "elevate" by moving up the ramp, not by shadows or translucency (`colors.ts:3-6`; `DESIGN_SYSTEM.md` §2.2).

### 1.2 Text hierarchy

| Token | Value | Contrast | Usage |
|---|---|---|---|
| `--color-ink` | `#FFFFFF` | 21:1 | Primary text, active nav/tab/tab-fill, switch knob, badge bg, on-accent label via `--color-accent-ink` |
| `--color-ink2` | `#B8B8B8` | ~10:1 | Secondary text: captions, creator sub, inactive nav labels, ghost button text |
| `--color-ink3` | `#A0A0A0` | ~7:1 | Tertiary/disabled text: comments meta, store lines, empty-state copy, inactive nav icons |
| `--color-ink4` | `#5D5D5D` | ~2.7:1 on black / 2.92:1 on surface2 | **DECORATIVE-ONLY** (pending-state icons, chevrons, off-state marks). NEVER body copy — use ink3 (`colors.ts:10`, `native.css:468`) |

### 1.3 Lines (hairlines & fills)

| Token | Value | Usage |
|---|---|---|
| `--color-line` | `#292929` | Standard 1px hairline: nav top borders, sidebar border-right, card borders on text surfaces, menu borders |
| `--color-line-soft` | `#1F1F1F` | Fainter borders: feed internal field borders, composer input border, stage side borders |
| `--color-line-strong` | `#3C3C3C` | Emphasized border: skip-link, coupon/dashed borders, retry button borders |

In components, border-color is usually expressed as literal alpha utility `border: 1px solid rgba(255,255,255,.08)` inside token-scoped feature CSS (mirrors `--color-line`; pre-dates the alias gate — treat `.08/.12/.14` layering as the *soft/line/strong* family).

### 1.4 Accent — vermillion (the ONE accent; locked ramp, `colors.ts:18-23`)

| Token | Value | Contrast vs white label | Usage |
|---|---|---|---|
| `--color-accent` | `#E8491D` | 3.89:1 | Icons, selected states, **large text only** (≥17px/700): discount %, active page dots, fresh-content dot, badge-check when tints |
| `--color-accent-cta` | `#C93E17` | 5.02:1 (AA) | **Every filled primary CTA background**: Upload, Sign in, Post, Follow, sheet CTA, nav Deals CTA, send button |
| `--color-accent-press` | `#B23511` | 6.16:1 | `:active` on filled CTAs; hover on nav CTAs |
| `--color-accent-hover` | `#E8491D` | — | Hover on filled CTA buttons (`ui.css:41`) |
| `--color-accent-ink` | `#FFFFFF` | — | Text/icon color ON accent backgrounds |
| `--color-accent-soft` | `rgba(232,73,29,0.16)` | — | Tinted accent surfaces: discount pill bg (`product.css:96` uses .12 variant), "soon" badges (`deals.css:87`), on-card deal badges |

**One-accent-per-surface rule:** the single primary action of a surface carries the filled vermillion. Everything else is monochrome.

### 1.5 Conventional & semantic colors

| Token | Value | Usage | Do-not |
|---|---|---|---|
| `--color-like` | `#FE2C55` | Like heart filled (`video.css:181`, `fn-rail-icon.liked`, comment like) | No other use than "like" |
| `--color-save` | `#F5C518` | Bookmark/save filled (`fn-rail-icon.saved`) — amber, deliberately distinct from like pink | — |
| `--color-verified` | `#D7D9DE` | Verified badge (BadgeCheck icon) — neutral grey-blue (`CreatorBlock.tsx:71`) | It is NOT blue; no blue anywhere (was `#1DA1F2`, `colors.ts:28`) |
| `--color-error` | `#E5484D` | Destructive buttons, error text (`ui-input--error`, `.ui-error`), delete affordances, toast error icon | — |
| `--color-success` | `#30A46C` | Success feedback, toast success icon (always with an icon — state is never color-only) | — |

### 1.6 Overlays on video (glass family)

| Token | Value | Usage |
|---|---|---|
| `--color-glass-fill` | `rgba(255,255,255,0.12)` | Frosted control fill (CC toggle, mute, retry pill, on-video product CTA `fn-product-cta:893`; provably only on elements floating over video) |
| `--color-glass-border` | `rgba(255,255,255,0.15)` | Border of frosted controls; `--au-line-strong` (`auth.css:15`) alias |
| `--color-scrim` | `rgba(0,0,0,0.55)` | Sheet/overlay scrims (`fn-sheet-scrim` uses it) |
| `.glass` utility | fill + `backdrop-filter: blur(20px)` + `border glass-border` (`globals.css:109-114`) | Prebuilt class for on-video frosted elements |
| Dark blur bars | `rgba(17,19,24,.96-.97)` or `rgba(0,0,0,.88-.92)` + `backdrop-filter: blur(12px)` | Bottom nav (`fn-nav:947`), sticky topbars (`profile.css:7`, `operate.css:248`, `video.css:236`), fresh pill `rgba(0,0,0,.72) blur16` (`feednext.css:566`), on-video product card `rgba(17,19,24,.96) blur16` (`feednext.css:759`), consent banner `rgba(17,19,24,.97) blur12` (`native.css:288`) |

### 1.7 Focus & selection

| Context | Recipe |
|---|---|
| `--color-focus-ring` | `rgba(255,255,255,0.9)` — 16.75:1 on `#000000` and `#111318` (`colors.ts:31-34`) |
| Global `:focus-visible` | `outline: 2px solid var(--color-focus-ring); outline-offset: 2px` (`globals.css:59-62`); restated identically in every feature root (`feednext.css:56-59`, `video.css:47`, `product.css:28`, `shell.css:85,163`, `native.css:353-356`) |
| Inputs gaining focus | `border-color rgba(255,255,255,.28)` + `box-shadow: 0 0 0 2px rgba(255,255,255,.14)` ring, then outline on keyboard focus (`ui.css:60-61`) |
| Elements calling `outline:none` | MUST restate the ring as `var(--color-focus-ring)` — a border bump is not an indicator (`colors.ts:33`) |
| `::selection` | `background: rgba(255,255,255,0.20); color: var(--color-ink)` (`globals.css:54-57`) |
| Native `accent-color` | `var(--color-accent-cta)` (checkbox/radio/progress), `globals.css:7` |

---

## 2. Typography

### 2.1 Invariants (machine-checked "FONT INVARIANT", `typography.ts:1`)

1. **Family:** Geist Sans premium via `next/font/google` (`src/app/layout.tsx:85-89`: `Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" })`), mounted once on `<html className="dark geistSans.variable">` (`layout.tsx:169`).
2. `typography.fontFamily.sans[0]` **must equal** `var(--font-geist-sans)` (enforced by AGENTS.md guard); fallback stack: `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans"(+"Noto Sans Devanagari" in some features), "Helvetica Neue", Arial, sans-serif` — **fallback only, never primary** (`globals.css:39`, `shell.css:12`, `typography.ts:6-17`).
3. Geist is the ONLY webfont. Sora, Plus Jakarta, Inter, Manrope, serif = banned (`DESIGN.md:104,111`).
4. `html, body { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }` (`globals.css:40-42`).
5. **No uppercase labels** — e.g. the desktop panel title explicitly `text-transform: none` (`feednext.css:1764-1770`).
6. Numbers (prices/counts/stats) always `font-variant-numeric: tabular-nums` (`feednext.css:374,843,…`).
7. Text on video gets a legibility text-shadow: `0 1px 3px rgba(0,0,0,0.6)` (title/creator name) or `0 1px 2px rgba(0,0,0,.5-.55)` (meta, counts) — the only permitted text shadows.
8. Tracking: slight negative for type ≥14px used as a "name"-class (`-0.01em` to `-0.03em`); small labels/counts `0` to `+0.04em` (coupon codes).

### 2.2 The token scale (`src/design-system/typography.ts`, consumed by Tailwind via `tailwind.config.ts:33`)

| Token (class) | Size | Line-height | Weight | Use |
|---|---|---|---|---|
| `micro` (`text-micro`) | 12px | 1.5 | 600 | Tags, small labels |
| `label` (`text-label`) | 13px | 1.5 | 600 | Button text |
| `caption` (`text-caption`) | 14px | 1.4 | 400 | Meta info |
| `body` (`text-body`) | 15px | 1.5 | 400 | Body copy |
| `headline` (`text-headline`) | 16px | 1.35 | 700 | Section headers, state titles |
| `title` (`text-title`) | 18px | 1.25 | 700 | Card titles, page titles (e.g. `.pd-title 18/1.35/700`, `product.css:49`) |
| `display` (`text-display`) | 24px | 1.2 | 700 | Hero headlines — **max 2 lines** |
| `displayLg` (`text-displayLg`) | 28px | 1.15 | 700 | Large hero |

### 2.3 Real render sizes measured in feature CSS (recipes for the next agent)

| Context | Recipe | Source |
|---|---|---|
| Feed tab active / inactive | 17px/700 vs 16px/600, tracking −0.02em, white underline 20×2px radius 2 on active | `feednext.css:262-298` |
| Creator name (on video) | 15px / 700 / 1.2 / −0.015em + text-shadow | `feednext.css:459-470` |
| Video caption | 14px / 600 / 1.45 (2-line clamp), desc 12px/1.5 ink2 | `feednext.css:586-611` |
| Action-rail count | 11-12px / 600 / 1, `tabular-nums`, +shadow 0 1px 3px rgba(0,0,0,.7) | `feednext.css:367-376`, `video.css:179` |
| Nav label (bottom rail) | 10px / 600 / 1 / +0.01em | `feednext.css:970-975`, `shell.css:86` |
| Sidebar link | 14.5px / 600 / −0.01em (+700 when active) | `shell.css:148-153` |
| Sidebar brand text | 19px / 700 / −0.03em / 1 | `shell.css:136-138` |
| Chip | 13px/600 (ui-chip), 11px/600 (feed tag chip), 12px/700-800 (deals badges) | `ui.css:108`, `feednext.css:663-676`, `deals.css:81` |
| Product title (card/panel) | 13px / 600 / 1.3 / −0.01em, 2-line clamp; desktop variant 13.5px | `feednext.css:785-794,1842-1853` |
| Product price (rail) | 12.5px / 700 / −0.01em `tabular-nums`; panel/page price 17px / 700 `tabular-nums`; MRP 11-13px ink3; discount 11-12px / 700 accent | `feednext.css:837-858,1277-1301` |
| Sheet title | 15px / 700; body rows 13-14px/1.45 | `feednext.css:1124-1127,1397-1419` |
| Coupon chip | 10-12px / 700, dashed 1px `rgba(255,255,255,.24-.28)`, radius pill, `tabular-nums` | `feednext.css:860-871,1303-1318`, `product.css:99-106` |
| Skeleton fill none — all placeholders are non-text | — | §4 |

---

## 3. Spacing & radius

### 3.1 Spacing scale — 4px grid (`spacing.ts:1`, `tokens.css:34-45`)

`--space-0: 0 · --space-4: 4 · --space-8: 8 · --space-12: 12 · --space-16: 16 · --space-20: 20 · --space-24: 24 · --space-32: 32 · --space-40: 40 · --space-48: 48 · --space-64: 64` (px). Nothing outside this ramp; feature CSS may use in-between values only inside a fixed-size substructure already accounted for by geometry (e.g. the 5/6/10px gaps of the dock — keep them consistent with `geometry.ts`).

Safe areas are always honored with env insets, never hardcoded: `padding-bottom: calc(... + env(safe-area-inset-bottom))`, `env(safe-area-inset-top)`; keyboard lift var `--kb-h` (px set by JS, default 0px) is added to scroll-padding/bottom sheets (`globals.css:8,47`, `native.css:2-15,177-183`). Floating chrome reads the *measured* nav height via `data-chrome-bottom` / `--chrome-h` published by `PersistentChrome.tsx:38-48`.

### 3.2 Radius scale (`spacing.ts:3-8`, `tokens.css:46-50`)

| Token | Value | Use |
|---|---|---|
| `--radius-rsm` | 8px | Small elements: dots-in-a-row containers, badges (`.ui-badge`), search wrap, small thumbs (10px used historically on tiny product thumbs) |
| `--radius-rmd` | 12px | **Default**: buttons, inputs, cards, product cards, nav CTA blocks, list rows, coupon blocks,Communications |
| `--radius-rlg` | 16px | Sheets (top corners), larger cards (`.ui-card`), context menus, install card, consent banner, desktop video frame |
| `--radius-full` | 9999px | Pills ONLY: chips, toggles, avatars (50% via `50%`/radius full), toasts, rail icons, dock dots |

_avatars use `border-radius: 50%` / `999px` interchangeably._

### 3.3 Shadows — reserved for floating elements (`spacing.ts:10-15`, `tokens.css:51-55`)

| Token | Value | Use |
|---|---|---|
| `--shadow-sheet` | `0 8px 24px rgba(0,0,0,0.45)` | Context menus (`.ntv-menu`) |
| `--shadow-sheet-up` | `0 -12px 40px rgba(0,0,0,0.45)` | Bottom sheets rising (`fn-sheet-panel` uses `0 -12px 40px rgba(0,0,0,.5)`) |
| `--shadow-card` | `0 4px 20px rgba(0,0,0,0.40)` | On-video product card overlay (`0 4px 20px rgba(0,0,0,.32)`), on-card media overlays |
| `--shadow-toast` | `0 12px 24px rgba(0,0,0,0.40)` | Toasts |
| Others seen | `0 20px 40px rgba(0,0,0,.4)` install card (`ui.css:150`), `0 12px 32px rgba(0,0,0,.45)` consent banner (`native.css:291`), `0 2px 10px rgba(0,0,0,.35)` feed create button (`feednext.css:995`), `0 4px 16px rgba(0,0,0,.5)` PTR spinner (`shell.css:238`) | All floating chrome |
| Card rows on solid bg | **NO box-shadow** — 1px border + surface ramp only (`ui-card`, `dc-shop-card`, `dl-card`) | `DESIGN.md:110` |

Blur (`filter`/`backdrop-filter`) levels used: `backdrop-filter: blur(20px)` = locked frosted on-video control; `blur(16px)` = pill menus/dock cards; `blur(12px)` = dark chrome bars & consent banner; `blur(8px)` = small pills/badges on media; `filter: blur(12px) brightness(0.72) saturate(1.15)` = blurred video poster backdrop (`feednext.css:123-133`). Backdrop-filter must never animate.

---

## 4. Elevation model (summary)

1. Ramp: `bg → surface → surface2 → surface3 → surface-elevated`.
2. Scrim: `--color-scrim` under sheets — `fn-sheet-scrim` and `dialog.ui-sheet-panel::backdrop` (`rgba(0,0,0,.6)`; `.ui-sheet-overlay` is a legacy class no component renders any more) — plus decorative gradient scrims over media (values in §1.6 & Component recipes).
3. Shadows: only for sheets/toasts/menus/floating banner (§3.3).
4. Glass: only over video (§1.6).

---

## 5. Z-index scale (`src/design-system/z.ts`, `tokens.css:64-73`)

| Token | Value | What sits there |
|---|---|---|
| `--z-base` | 0 | Page/`fn-root` content |
| `--z-overlay` | 10 | Sub-overlays: sticky chip rails, video retry overlay, group headers, sort panels |
| `--z-chrome` | 20 | Sticky topbars (browse), feed topbar/rail/content/dock/CC, upload, product QA |
| `--z-header` | 30 | Consent banner (`native.css:281`), deals topbar, upload dropdown; `RouteTransition` bar (35, shell.css:201) |
| `--z-nav` | 40 | Bottom nav, SideNav, feed `fn-nav`, sticky in-page topbars (.ui-topbar), PTR spinner (45) |
| `--z-sheet` | 50 | Sheet scrims + panels (`ui-sheet`, `fn-sheet-scrim`), billing sheet |
| `--z-toast` | 60 | Toasts, `fn-sheet` content wrapper, PWA update toast, menu backdrop |
| `--z-critical` | 100 | Skip-to-content link, fullscreen uploader gates |

Notes: consent banner *yields* to any open sheet via `body:has(.fn-sheet, .ui-sheet-panel) .lg-consent { display:none }` (`native.css:296-304`). Feed `fn-flash` badge sits at plain `z-index:15` (above scrim, below chrome). Carousel/keyboard: keep sheet scrim ≤ sheet *content* (scrim 50 / wrapper 60) so gestures hit the panel.

---

## 6. Icon system (lucide-react)

- **Library:** `lucide-react` only (single icon system; no brand-illustrated icons). Every icon is `aria-hidden="true"` unless it IS the label; interactive icon buttons always carry `aria-label` (`Button.tsx`, `BottomNav.tsx`).
- **Sizes** (px, the recurring set):
  - 10-12px: micro badges, checkmarks inside toggles (`strokeWidth 3`, `CookiesClient.tsx:66`).
  - 13-14px: verified badge (`BadgeCheck size 13` `CreatorBlock.tsx:71`), dense list meta icons.
  - 15-17px: sidebar/CTA inline icons, Deals CTA tag (`Tag 17/2.4` `BottomNav.tsx:81`).
  - 18-22px: toolbar/topbar icons, bottom-nav icons (20 inactive / 24 active), settings rows.
  - 24px: empty-state default icon (`EmptyState.tsx:31`).
  - 30-40px: full-scene state icons (40 with `strokeWidth 1.5` for page-level empty/error: `not-found.tsx:13`, `error.tsx:16`).
- **Stroke widths:** 1.75 = idle/decorative; 2 = active/emphasized; 1.5 = large empty-state art; 2.4-3 = strong micro-checks. Never embed custom paths.
- **Colors:** via token classes/styles — `text-ink-2`, `text-ink-3`, `text-accent`, `var(--color-like)`, `var(--color-save)`, `var(--color-error)` for hover-delete, `#D7D9DE` inline in AppBoot decorative icons. Filled/selected states swap color (and fill for bookmark).
- **Press feedback:** icon buttons `active:scale(0.92-0.95)` or `ntv-pressable` default `scale(0.96)`; rail icons bump `scale(0.86)` on touch (`feednext.css:338-340`).
- **Verified badge:** lucide `BadgeCheck` in `--color-verified`, not a colored brand icon.

---

## 7. Component visual recipes (actual code values)

### 7.1 Button (`src/lib/ui/Button.tsx` + `ui.css:28-48`, `Button.tsx:13-82` IconButton)

Base `.ui-btn`: `inline-flex; align-items:center; justify-content:center; gap 8px; border-radius 12px; border 1px solid transparent; font-weight 600; transition opacity/background/color/border-color 150ms ease + transform 120ms ease`; NTV pressable adds `:active scale(0.98)` (`ntv-pressable-sm`) / default `.96`.

| Variant | Rest | Hover | Active | Disabled |
|---|---|---|---|---|
| primary | `bg var(--color-accent-cta); color ink; border same` | `bg var(--color-accent)` | `bg var(--color-accent-press)` + scale .98 | `opacity .4; pointer-events none` |
| secondary | `bg var(--color-surface); color ink; border rgba(255,255,255,.08)` | `bg var(--color-surface2)` | scale .98 | same |
| ghost | transparent; `color rgba(255,255,255,.72)` | `bg surface2; color ink` | scale .98 | same |
| destructive | `bg var(--color-error); color ink` | — | scale .98 (+warning haptic) | same |
| full (`--full`) | `width: 100%` | — | — | — |
| loading | `Loader2` 16px `strokeWidth 2` spins; content crossfades (`ntv-crossfade`) | — | — | — |

Sizes: `sm` h36 pad 0/16 font 13 · `md` h44 pad 0/20 font 13 · `lg` h48 pad 0/24 font 15.

IconButton: rounded-full, `text-ink-2`, hover `bg-surface-2 + text-ink`, `active:scale-95`, `disabled:opacity-40`, default 48px (48–52px squares with 44px min hit).

Widget CTAs: `.ui-follow` h44 radius12 (follow = accent-cta filled; following = surface + border .08 + ink2) · `.ui-product-cta`/`.fn-sheet-cta`/`.fn-composer-send`/`.ui-install-cta--accent` all accent-cta fill with the same hover/press ramp.

Pill CTA variant (auth/legal `.lg-btn`): h44 radius **999**, font 14/700, primary bg accent-cta (hover accent-press), secondary surface + border line (hover surface2), disabled opacity .4.

### 7.2 Inputs (`ui.css:49-94`, `feednext.css:1436-1455`, `video.css:285-299`)

| Element | Value at rest | Focus | Do-not |
|---|---|---|---|
| label | 13px / 500 / rgba(255,255,255,.72) above, 6px gap | — | never placeholder-as-label (DR-03) |
| `.ui-input` | h44, pad 0 16, radius 12, `border 1px rgba(255,255,255,.08)`, `bg var(--color-surface)`, font 16px (prevents iOS zoom), placeholder rgba(255,255,255,.48) | border .28 + ring shadow `0 0 0 2px rgba(255,255,255,.14)`; keyboard: focus-ring outline | don't change bg on focus |
| error state | border `var(--color-error)` + ring rgba(229,72,77,.2); `.ui-error` 11px error text below | outline-color error | — |
| textarea | min-h 96, pad 16, 16px/1.5, same border/focus | — | — |
| searchbar | h44, radius 12, pad `0 40px 0 44px` (icon left, clear right, 18-20px icons ink .48) | same ring | — |
| composer input (feed sheet) | h44 radius 999 bg surface2 border line-soft, 14px, focus border .24 | — | — |
| autofill | dark fix: `box-shadow 0 0 0 1000px var(--color-surface) inset; -webkit-text-fill-color ink` | `globals.css:12-26` | — |

Inline pills: `.vp-cm-sortbtn--active`, `.fn-dock-dot--active` etc. = ink bg + bg-color text.

### 7.3 Chips & badges (`ui.css:108-116`, `feednext.css:663-715`, `discover.css:88-118`, `deals.css:52-90`)

- `.ui-chip` h44 min, pad 0/16, radius 999, 13px; **on** `bg ink; color bg` (inverted); **off** `bg surface; color .72; border .08`; hover (off) surface2+ink.
- Feed tag chips `.fn-chip` h20 pad 0/8 11px/600 bg `rgba(0,0,0,.36)` border .08 blur 12 (on-video).
- Filter chips (browse) `.dc-chip/.dl-chip` h36-44, active = ink bg/inverted text.
- Tab pills `.ui-tab--pill*` h44 radius 999: on `bg surface2 + 600 weight`; underline tabs `.ui-tab--line*` active 2px white underline bottom, full width, `bottom:0`.
- Badges: `.ui-badge` radius 8 (rsm) pad 2/8 11px/1.4 bg surface2 border .08; muted = transparent + .72 text. Nav count badges: white pill, bg-color text, `min-width 16-18, h 16-18, font 10/700`, absolute top-right; cap label "99+".
- Discount/deal badges: accent-icta fill (`.dl-badge` accent-cta, 12/800) or accent-soft (`.dl-soon`, 11/700); on-media rank chips `bg rgba(0,0,0,.55) blur8 12/800`.

### 7.4 Toggle (switch) & checkbox (`ui.css:128-133,168-170`, `native.css:211-238`, `lib/ui/Switch.tsx`)

- `.ui-switch` 48×28 radius 999: **on** knob 20px `bg var(--color-bg)` translateX(24), track `bg var(--color-ink)`; **off** track `bg var(--color-surface2)`, knob 20px `bg rgba(255,255,255,.48)` at x4. transition 150ms ease (transform/background only). Component = `<button role="switch" aria-checked>`.
- `.lg-toggle` 44×28 (large hit, native.css): on `--lg-accent` track (accent), off `rgba(255,255,255,0.15)`; knob 22 ink; disabled opacity .5; knob carries a check glyph when on.
- `.ui-checkbox` 20×20 radius 8: on = ink bg + check glyph in bg color; off = surface bg + border rgba(255,255,255,.12).

### 7.5 Sheets / bottom sheets (`ui.css:141-163,197-204`, `feednext.css:1010-1184`, `native.css:58-107`)

Two parallel systems (same anatomy):

- `.ui-sheet-panel`: fixed bottom, `max-height 85dvh` (mobile), radius `16 16 0 0`, `bg var(--color-surface)`, `border-top 1px rgba(255,255,255,.08)`, `shadow 0 -20px 40px rgba(0,0,0,.4)`, `padding-bottom env(safe-area-inset-bottom)`, `z --z-sheet`; drag handle 40×4 radius 999 `bg surface3`, `cursor: grab; touch-action: none`; enter = `ui-sheet-slide-up 260ms var(--ease-spring)` from `translateY(calc(100dvh - var(--kb-h)))` + `@starting-style` fallback; exit 200ms. **≥768px:** left 232px, right 16px, max-width 480px, bottom 24px, `radius 16` + full border, small margin auto.
- `.fn-sheet-panel` (feed): width min(440px,100%), `height min(72dvh,640px)` (max 82dvh/720px), radius 16/16/0/0, bg surface, shadow `0 -12px 40px rgba(0,0,0,.5)`, 260ms spring `fn-sheet-up` + `@starting-style{translateY(100%);opacity:0}`; scrim `var(--color-scrim)` 200ms fade at `--z-sheet`; desktop: panel 440px left-anchored after 232px nav.
- Sheet header: pad `14 16 10`, title 15/700, close 44×44 circle `bg surface2` ink2. Share/option lists: icon 56×56 (surface2 → hover glass .12) or word rows h56 radius 12 hover `rgba(255,255,255,.05)`; `ntv` menus: radius 16, `--color-surface-elevated`, border line, `--shadow-sheet`, items press .98, origin top center, 200ms scale-in.

### 7.6 Toasts (`ui.css:177-195`, `lib/ui/Toast.tsx`)

- Pill: pad 10/16, radius 999, `bg var(--color-surface)`, `border 1px rgba(255,255,255,.08)`, `shadow var(--shadow-toast)`, gap 8, `max-width calc(100vw - 32px)`, `overflow-wrap anywhere`.
- Icon per variant: success `Check` in `--color-success`, error `AlertCircle` in `--color-error`, info `Info` in `--color-verified` (ink on ink surface in practice — rendered inline; keep icon color from `VARIANT_COLOR`).
- Wrap: fixed bottom, `z --z-toast`, centered, `gap 8`, `padding 0 16px calc(88px + env(safe-area-inset-bottom))` — i.e. it clears the bottom nav; **≥768px** left 232px, pad-bottom 24px.
- Motion: `ui-toast-enter` 200ms spring from `translateY(12px) opacity 0`; exit forward 200ms; swipe-out dismissible (`ntv-toast-swipe` 200ms transform/opacity).
- Timing: 2200ms (success/info) / 3500ms (error). Haptic on emit: success → success pattern, error → error pattern.

### 7.7 Navigation bars (`shell.css:27-101,104-197`, `feednext.css:939-1008`, `lib/ui/TopBar.tsx`)

- **Bottom nav** (mobile <768): fixed, `z --z-nav`, `bg var(--color-bg)`, `border-top 1px var(--color-line)`, `padding-bottom env(safe-area-inset-bottom)`; list max-width 480 centered, 6 items flex, icon 20-24px (2 stroke active) + label 10/600; active = `--color-ink`, inactive ink2/ink3. Deals = accent-cta block CTA 46×46 radius 12 (scale .95 press, press bg accent-press). Publishes measured height (`--chrome-h`).
- **SideNav** (≥768): fixed left, `width var(--sh-navcol, 232px)`, `z --z-nav`, bg `--color-bg`, `border-right 1px var(--color-line)`, padding `20 12 20 16`; brand row (mark 26×26 + "Getnayi" 19/700 −0.03em); links 44px h, radius 12, `gap 12`, 14.5/600 ink2, icons 20px stroke 1.75 (2.0 active); hover `bg var(--color-surface) + ink`; active `fg ink + 700 + left rail 2.5px×(top12–bottom12)`; badge pill top-right; CTA block "Deals" h46 radius 12 accent-cta (hover/active accent-press); footer links 13.5/600 ink3 h40; `overflow-y auto` none needed (fixed).
- **Feed `fn-nav`** (feed only, <1024): absolute bottom, `bg rgba(17,19,24,.96) blur 12`, `border-top 1px var(--color-line-soft)`, items min-h 44; center create = 44×44 circle `bg surface2 border .12 shadow 0 2px 10px rgba(0,0,0,.35)` translateY(-1px) (scale .92 press).
- **Sticky page topbar** (`ui-topbar`, `pf-topbar`, `ac-topbar`, `vp-cm-topbar`): h56, sticky top 0, `bg rgba(0,0,0,.88-.92) or var(--color-bg)`, `blur 12`, `border-bottom 1px var(--color-line-or-.08)`, back button 44px circle, title 16/700, `z --z-chrome` (ui-topbar = `--z-nav`); `padding-top env(safe-area-inset-top)`. Search-page variant: embedded 36px search field (radius 8, bg surface2, icon 18px).
- Fixed sheets/overlays/toasts all use `left: 232px` at ≥768 to clear the SideNav (`ui.css:157`, `native.css:27`, `feednext.css:1019-1038`, `video.css:270`, `ui.css:179`).

### 7.8 Cards & product tiles

- Generic `.ui-card`: radius 16, `border 1px rgba(255,255,255,.08)`, `bg var(--color-surface)`, hover border .12. No shadow.
- Feed on-video product card `.fn-product-card`: flex row, pad `8 10`, radius 12, `bg rgba(17,19,24,.96)` blur 16, border .08, shadow `0 4px 20px rgba(0,0,0,.32)`; thumb 48×48 radius 8; title 13/600 clamp1; price 12.5/700 ink; MRP 11 ink3; discount 11 accent/700; coupon dashed pill 10/700; CTA `fn-product-cta` h32 glass `.fill + blur20 + border .14` white 12/700 (this is glass-on-video, allowed). Dock is a **fixed 88px box** (`fn-dock`, `geometry.ts:10`) with dots row (5px dots, active 16×5 white pill) + horizontal snap track (1 card per page).
- Desktop side product panel `.fn-dt-product`: col, pad 14, radius 12, bg surface, border line-soft, gap 12; img `aspect 1` radius 12; title 13.5/600 clamp2; price 17/700; discount 12/700 accent; CTA h40 radius 12 surface2 border line-soft (hover elevated) `:active scale(.98)`; "More" pill h36 ghost border .16. Rail hidden <1024; dock hidden ≥1024.
- Browse product grid tiles `.dc-shop-card/.sr-…/.dl-card`: radius 12, bg surface, border line, `:active scale(.98)`, media aspect 1, meta pad 10, title 13/600 clamp2, price 13-14/700 `tabular-nums`; **no colored CTA on the tile itself** (only on the Deals surface deal-card: `.dl-cta` h36 accent-cta, plus `.dl-badge` accent-cta). MRP strikethrough (`.dl-mrp`, 12px ink3 line-through).
- Video page tag `.vp-product-tag` (DESIGN.md spec): white-glass `--color-glass-fill` + blur 20 + border `--color-glass-border`, 40×40 thumb radius 8, title 12px/.92, price 11px/.70 `tabular-nums`, chevron `opacity 0.7`.

### 7.9 Avatars (`feednext.css:423-443`, `video.css:144,302-303`, `lib/ui/Avatar.tsx`)

- Circle; sizes: 26 brand / 32 comment / 36 feed rail / 40 component default / 44 video creator.
- Feed avatar: `border 1.5px rgba(255,255,255,.14)` + `shadow 0 1px 4px rgba(0,0,0,.35)`; fallback = surface2 bg + initial letter 13/700 ink2 (component: `font-size max(12, size*0.4)`, 600 weight).
- Ring option: `ring-2 ring-white/30 ring-offset-2 ring-offset-bg`.
- Skeletons: `bg-surface2` + shimmer/pulse.

### 7.10 Dividers & separators

- 1px hairlines only, `--color-line` (10%) standard, `--color-line-soft` (6%) inside dense feed/composer, `--color-line-strong`(.18) for coupon dashes and emphasized boxes; section rules inside sheets `border-top: 1px solid var(--fn-line-soft)`.
- Empty-space dividers (sizes) live in spacing scale; no decorative gradient dividers.
- Radiused sandboxes: `.fn-disclosure`, `.up-*`, `.st-*` panels: radius 10-12, bg surface2, 12-13px/1.4-1.5 ink2 text blocks.

### 7.11 Empty / loading / error state pattern (the ONE pattern; `EmptyState.tsx`, `SuccessState.tsx`, `ErrorState.tsx`, `LoadingState.tsx`, `feednext.css:1541-1617`)

1. Column, centered, `min-height 60dvh` (page-level) or padded block, `gap 12` (page uses 8px in-feed `gap:8`).
2. Monochrome lucide icon: default 24 stroke 1.75 `text-ink-3` (large scene 40/1.5) `aria-hidden`.
3. Title `text-headline` (16/700) in `--color-ink`; on-feed variant 17/700.
4. Description `text-body text-ink-3` `max-w 280px` centered (sub 14/1.5 ink2 in feed).
5. Optional action = single `Button variant="primary" size="md"` (or feed ghost pill `fn-state-btn` h44 pill surface2 border line; primary variant accent-cta).
6. Loading = skeleton matching final layout (`ui-skeleton` pulse 1.4s; `.skeleton` shimmer 1.5s; feed spinner 22-32px ring: `border 2px rgba(255,255,255,.2); border-top-color var(--color-ink); radius 50%; animation fn-spin/vp-spin 800ms linear`) — skeletons reuse tokens only.
7. Error text `.ui-error` 11px error color; destructive icon affordances `var(--color-error)` on hover.

### 7.12 Feed anatomy quick constants (`geometry.ts:3-25`, `feednext.css`)

Topbar zone 56px content (`FN topBarHeight 44` + gaps), rail 44px wide right-inset w/ 36px icons gap 14, dock fixed 88px (dots 12 + gap 6 + card 70), content inset 12-16, hit target 44 anywhere (`hitMin: 44`); extended hit areas via `::after` `inset -8/-10px` on small text buttons. Fresh content pill: h44 pill `bg rgba(0,0,0,.72) blur16 border .14` 13/700 + 8px accent dot. Flash badge (like/save pop): 64px circle rgba(0,0,0,.4) blur8, 620ms flash anim.

---

## 8. Motion

### 8.1 Tokens (`spacing.ts:17-34`, `tokens.css:56-63`, `native.css`)

| Token / curve | Value |
|---|---|
| `--ease-calm` | `cubic-bezier(0.2, 0.8, 0.2, 1)` — state/opacity changes, reveals |
| `--ease-spring` | `cubic-bezier(0.32, 0.72, 0, 1)` — sheets, slides, presses, pops ("iOS-like; match the token, never linear") |
| `--dur-micro` | 90ms (press transforms) |
| `--dur-state` | 150ms (color/background/opacity blends) |
| `--dur-sheet` | 300ms enter (CSS anim implementations 260ms) |
| `--dur-sheet-out` | 200ms (exit) |
| `--press-scale` | 0.96 (global press; small e.sh�let items .98; rail icons .86-.92; nav cta .95) |

### 8.2 Canonical animations (durations in code)

| Effect | Recipe | Source |
|---|---|---|
| Sheet up | `translateY(100%)+opacity .4 → 1` 260ms spring | `feednext.css:1084-1093`, `ui.css:202`, `native.css:58-65` |
| Sheet exit | reverse 200ms spring | `ui-sheet-slide-out`, `ntv-sheet-out` |
| Scrim fade | opacity 0→1 200ms calm | `fn-fade`, `ntv-fade-in` |
| Press | `transform: scale(0.96-0.98)` 90-120ms spring on `:active` | `ntv-pressable` |
| Menu/context | `scale(0.95) translateY(-4) → 1` 200ms spring, origin top | `ntv-menu-in` |
| Page enter | `translateY(8)+opacity 0 → 0/1` 250ms spring | `ntv-page-in` |
| Reveal on scroll | `opacity 0→1; translateY(12→0)` 300ms calm (IntersectionObserver adds `.is-visible`) | `ntv-reveal` |
| Scroll-linked zoom | `animation-timeline: view()` scale .96→1, opacity .6→1 (progressive enhancement) | `ntv-scroll-zoom` |
| View transitions | root 250ms spring | `native.css:165-169` |
| Like/save pop | icon scale 1→1.08→1 `fn-pop` 280ms spring | `feednext.css:350-365` |
| Flash badge | opacity 0→1@22%→0, scale .8→1→1.06, 620ms ease | `fn-flash` |
| Toast | translateY 12px in/out 200ms spring | `ui.css:188-195` |
| Route transition | top bar 2.5px accent sweep `rt-slide` 700ms infinite; reduced-motion → blink | `shell.css:204-218` |
| Skeletons | shimmer 1.5s linear 400px sweep / pulse 1.4s ease-in-out | `globals.css:116-125`, `ui.css:95-96` |
| Progress fill | `transform: scaleX` 100ms linear origin left | `video.css:129` |
| Keyboard rise | translateY(`--kb-h`) 250ms spring | `ntv-kb-rise` |
| Consent banner in | translateY 8px 200ms ease (only when motion allowed) | `native.css:358-363` |

### 8.3 Rules (`animations.ts:1-4`, DESIGN_SYSTEM §6)

- Animate **transform + opacity only** (GPU); never animate shadow/blur/backdrop-filter/layout.
- No `window.addEventListener('scroll')` for animation (scroll-linked = View Timeline API or IO).
- All JS variants in `src/design-system/animations.ts` (`motionVariants`: fadeIn .18, slideUp .3, scaleIn .18, sheetIn .3, pop .15 — all ease `[0.32,0.72,0,1]`) must respect `useReducedMotion()`.
- `prefers-reduced-motion: reduce` → global `animation-duration/transition-duration: 0.01ms !important` (`globals.css:134-141`), feature roots repeat (`feednext.css:1947-1958`, `video.css:324-326`, `shell.css:102,197`, `native.css:186-209`); snap changes to `y proximity`; spinner blink fallbacks.
- Haptics pair with press states (`lib/haptics.ts`): tap 8ms, select 5ms, toggle 15ms, success `[10,40,10]`, warning, error patterns.

---

## 9. Breakpoints & layout dimensions

**Breakpoints: exactly two — 768 (mobile→tablet) and 1024 (tablet→desktop). No other page-composition breakpoints** (AGENTS.md). Device-class flags also come from geometry (`isDesktop ≥1024`, `isTablet 768-1023`).

| Layout token | Value | Where used |
|---|---|---|
| `.sh-main` (mobile main col) | max-width **520px**, margin auto, `padding-bottom calc(63px + env(safe-area-inset-bottom) + 12px)` | `shell.css:51` |
| `.sh-root` desktop padding-left | **232px** (`--sh-navcol`) at ≥768; page gutter `0 clamp(20px,3vw,56px)` | `shell.css:52-55` |
| SideNav width | **232px** fixed ≥768 | `shell.css:122-129` |
| Feed stage | `width min(440px, calc(100dvh * 9 / 16)); max-width 440px` at ≥768, borders line-soft; centered at ≥1024 next to product panel | `feednext.css:1690-1736` |
| Feed product panel (desktop) | `flex: 0 1 340px; min-width 280px; padding 24px clamp(16px,2.5vw,32px) 24px 32px` | `feednext.css:1737-1744` |
| Video detail stage (≥1024) | `max-width calc((100dvh - 48px) * 9/16 + 2px); height calc(100dvh - 48px); margin 24 auto; radius 16; border 1px` | `video.css:57-68` |
| Wide browse (discover/search/hashtags/category/upload-desktop) | shell max-width **960px** pad 0/16; grids ≥1024: 4 cols (shop), hero `1.6fr 1fr` | `discover.css:30,163-173`, `search.css:30`, `hashtags-explore.css:22`, `category.css:75,103`, `upload.css:437` |
| Narrow browse (profile/settings/activity/alerts/saved/brand/creator/workspace/operate/product/legal/billing) | shell max-width **720px** | `profile.css:6`, `settings.css:60-62`, `operate.css:64`, `brand.css:73`, `creator.css:47`, `upload.css:54`, `workspace.css:2`, `product.css:30` |
| Bottom nav list | max-width **480px** | `shell.css:70-75` |
| Sheets | fn 440px; ui ≤480px (desktop 16px-right-anchored, bottom 24px) | §7.5 |
| Free-mode grid cap | **max 4 columns** anywhere (4-col shop at ≥1024) | AGENTS + code |
| Charts/misc | tabular-nums everywhere | §2 |
| Desktop product capture of fixed chrome | overlays `left: 232px` at ≥768 (sheets, toasts, menus, comment composer) | `ui.css:156-161`, `native.css:26-28`, `video.css:269-271` |
| PTR (pull-to-refresh) | mobile/tablet only, hidden ≥1024 | `shell.css:244` |

---

## 10. Brand assets (`public/brand/`)

ONE master mark — pure SVG geometry, **no text/font conversions** (`scripts/render-brand.mjs` RETIRED, guarded; these files are shipped assets — do not regenerate).

| File | Role |
|---|---|
| `getnayi-mark.svg` | Core glyph-only mark (primary identity); variants `-on-light`, `-on-dark`, `-mono` (monochrome glyph), `-micro` (tiny sizes), `-dark` |
| `getnayi-logo.svg`, `getnayi-logo-horizontal(.on-light)`, `getnayi-logo-stacked(.on-light)` | Wordmark "Getnayi" lockups |
| `getnayi-wordmark.svg`, `getnayi-wordmark-on-light.svg` | Pure wordmark |
| `notification-icon.svg` (+ `notification-icon-master.svg`) | Push-notif badge source; shipped monochrome raster = `/icons/notification-monochrome.png` (Android tints) |
| `splash-logo.svg` (+ `splash-master.svg`) | PWA splash composition source → `/splash/*.png` per device (10 sizes wired in `layout.tsx:100-111`) |
| `icon-transparent-master.svg`, `icon-maskable-master.svg`, `favicon-master.svg`, `apple-touch-icon-master.svg` | Masters for rasters below |
| `/icons/*` rasters | PWA icons 72/96/128/144/152/192(/maskable)/384/512(/maskable), `icon-transparent.svg`, `icon-512-maskable.svg` |
| `/favicon-16/32/48.png`, `/favicon.svg`, `/apple-touch-icon.png` | Browser/tab icons (`layout.tsx:68-79`) |
| `/social/og-image.png` (1200×630) | Open Graph/Twitter card (`layout.tsx:51`) |
| In-app inline mark | `.sh-sidenav-brand` SVG 26×26: rounded rect (radius 12) `fill #E8491D` + white "S" glyph path — `BottomNav.tsx:35-45` (brand marks are the only sanctioned inline hex) |

Use rules: logo on dark = `getnayi-mark.svg`/`-on-dark`; on light surfaces = `-on-light`; never tint outside the vermillion ramp; monochrome badge only for push.

---

## 11. Banned / never (verbatim lock)

1. ❌ Legacy orange `#FF6A00` — AA-fail (2.87:1); vermillion ramp only. Also `#7A4B2A` banned in brand SVGs (`verify-tokens.mjs:111-114`).
2. ❌ Raw hex/rgba in components or feature-CSS custom properties — everything aliases `var(--color-*)` (`verify-tokens.mjs` CI gate).
3. ❌ Custom illustrations anywhere (empty/loading/error = monochrome Lucide icon + title + body) — `npm run verify:illustrations` gates file naming, raster art under `src/`, non-metadata SVG under `src/`, Lottie/undraw deps, and CSS `background-image` pointing at local art (`AGENTS.md`).
4. ❌ White frosted glass on **solid** backgrounds — `rgba(255,255,255,0.12)+blur(20px)` only on elements floating over video; dark blur bars (nav/topbars) are the sanctioned chrome exception.
5. ❌ Uppercase labels / uppercase-with-tracking.
6. ❌ Colored CTA buttons on product tiles (browse product cards, on-video tag: chevron at 0.7 opacity only). The Deals surface is the exception where the card's single accent CTA (`dl-cta`) IS the surface's primary action.
7. ❌ Blue anywhere; no purple/blue neon glows; verified badge is neutral `#D7D9DE`.
8. ❌ Pure-white surfaces; canvas locked `#000000`; surfaces solid charcoal (`#111318/#18191F/#1E1F26/#1F2128`) — no translucent white fills on solid bg.
9. ❌ More than ONE vermillion accent use per surface (one primary CTA; feed's Deals button is the nav-level accent).
10. ❌ Web fonts beyond Geist (Sora, Plus Jakarta, Inter, Manrope); ❌ serif typography.
11. ❌ Drop shadows on surface cards (borders + ramp only); text shadows on video for legibility only; shadow tokens reserved for sheets/toasts/menus/floating chrome.
12. ❌ Emerald/gold/magenta "designer" accents (save-amber `#F5C518` and semantic green/red are conventional signals, not accents).
13. ❌ Spinner/disc gimmick animations (spinners only for real loading), infinite micro-animations on informational content, scroll-listener jank.
14. ❌ `scheduledAt` pickers & other removed features; ❌ fake data/counts/fake-precise numbers; badge counts cap at "99+".
15. ❌ 5-column grids / 1120px wide browse (banned widths); ❌ breakpoints other than 768/1024 for composition.
16. ❌ Colored buttons next to follow chips in feed (`.fn-follow-btn.neutral` etc. all resolve to accent CTA or neutral ghost — no second warm hue).

---

## 12. File map (what defines what)

| Source file | Defines |
|---|---|
| `src/design-system/colors.ts` | All color tokens + contrast rationale comments (single source) |
| `src/design-system/spacing.ts` | Spacing array, radius, shadows, global CSS animation tokens/keyframes |
| `src/design-system/typography.ts` | Font family stack + 8-step type scale (FONT INVARIANT comment) |
| `src/design-system/z.ts` | Z-index ladder |
| `src/design-system/animations.ts` | Framer Motion `motionVariants` (JS-driven motion) |
| `src/design-system/theme.ts`, `index.ts` | Aggregated `theme` / re-exports |
| `src/design-system/tokens.css` | **Generated** `:root` CSS custom properties (do-not-edit; gen via `scripts/gen-tokens.mjs`, guarded by `scripts/verify-tokens.mjs`) |
| `src/app/globals.css` | Tailwind import + token import, dark scheme, body font/selection/focus/scrollbars, `.glass`, `.scrim/.scrim-top`, `.skeleton`, autofill fix, skip-link, reduced-motion global clamp |
| `tailwind.config.ts` | Token→utility mapping for Tailwind |
| `src/app/layout.tsx` | Geist font load (`--font-geist-sans`, swap), viewport/themeColor, splash/icon/OG wiring, skip link, PersistentChrome/RouteTransition mount |
| `src/features/ui/ui.css` | Button/IconButton primitives, inputs/textarea/searchbar, chips, badges, tabs (pill+line), switch, checkbox, list rows/settings rows, topbar, share icons, install card, toast, `.ui-sheet*` bottom sheet system, coupons, disclosure pills |
| `src/features/shell/shell.css` | App shell: `.sh-root`, `.sh-main` 520px, bottom nav (`.chrome-bottom`, `.sh-nav*`), SideNav 232px `.sh-sidenav*`, route transition bar, PTR |
| `src/features/native/native.css` | NTV press/haptics/crossfade/sheet/menu/reveal/scroll-zoom/keyb utilities, `.lg-*` consent/preferences/toggle/btn stack, consent banner + preferences dialog |
| `src/features/feednext/feednext.css` | Feed (`fn-*`): stage/snap/scrims/tabs/rail/follow button/fresh pill/chips/dock/product cards/CC toggle/nav/sheet/comments/composer/state screens/cards, tablet+desktop composition blocks |
| `src/features/feednext/geometry.ts` | `FEED_CONSTANTS` + device spacing tables (overlay geometry, dock 88, 44px hit min) |
| `src/features/video/video.css` | `/video/[id]` page (`vp-*`): stage caps, scrims, icon buttons, product tag (white-glass spec), action rail, comments page |
| `src/features/product/product.css` | Product PDP (`.pd-*`): shell 720, hero, price rows, coupon, QA etc. |
| `src/features/discover|search|category|hashtags-explore|trending|deals/*.css` | Browse shells (960 wide), tab/chip rails, product grids, deal cards/badges |
| `src/features/profile|settings|operate|brand|creator|upload|auth|static|legal/*.css` | Narrow 720 surfaces, settings widgets, billing, auth invariant tokens (`--au-*`) |
| `src/lib/ui/*.tsx` | Component primitives (Button, Input, Select, Tabs, Toast, Sheet, Chip, Switch, Checkbox, Card, ProductCard, Avatar, Badge, FollowButton, TopBar, Skeleton, Carousel…) implementing the CSS above |
| `src/components/navigation/BottomNav.tsx`, `PersistentChrome.tsx`, `RouteTransition.tsx` | Nav bars + measured chrome height publishing + transition bar |
| `src/components/states/{Empty,Error,Success,Loading}State.tsx` | The state pattern |
| `src/app/(main)/creator/workspace/workspace.css` | Creator studio (720 shell, calm task surface) |
| `DESIGN.md` | Locked design directiondoc (historical; superseded parts flagged in drift notes) |
| `DESIGN_SYSTEM.md` | Skeleton spec with DR-01…DR-14 acceptance budgets — rationale, exact numbers live in code |
| `AGENTS.md` | Responsive-composition law + gates (`verify:css/illustrations/tokens`, `test:visual`) |

---

## Doc drift notes (code vs older docs — code is truth)

1. **DESIGN.md "Typography: family = system stack"** — superseded by Geist Sans primary (DESIGN.md principle 3 revision + typography.ts). Sizes in DESIGN.md (caption 14/1.45, creator sub 12.5, tab 17/16, nav label 10…) are *descriptive of the feed*, all still true in feednext.css; the canonical scale is typography.ts.
2. **DESIGN_SYSTEM.md type scale** (display 26 / headline 20 / title 17) disagrees with `typography.ts` (24 / 16 / 18). Code mark: use typography.ts values.
3. **DESIGN.md "Brand color in feed UI — vermillion is Deals-button-exclusive"** is stale: the feed legitimately uses accent for follow button, sheet CTA, fresh dot, discount text (per DESIGN.md's own one-accent-per-surface rule elsewhere). Current rule: vermillion's single "primary action" per surface.
4. **DESIGN.md "no drop shadows on cards"** vs token `--shadow-card` & on-video product card shadow — shadows remain reserved for on-video overlays/floating chrome; solid-surface cards are border-only. Both can be true; read as "no card shadows on solid surfaces".
5. **DESIGN.md nav height "78px (incl safe area)"** — actual implementation: content ~63-76px depending on safe area + **measured** height published as `data-chrome-bottom`/`--chrome-h` (PersistentChrome). Never hardcode 78.
6. **Product tag surface**: DESIGN.md describes the *white-glass* product tags (`vp-product-tag`) — still shipped on `/video/[id]`; the feed's overlay dock card (`fn-product-card`) evolved into dark charcoal-glass (rgba(17,19,24,.96)+blur16). Both valid; the white-glass recipe is reserved for elements directly on video, dark-glass for chrome-like dock cards.
7. **`ui-product-cta` "Shop"** (colored) exists on `src/lib/ui/ProductCard.tsx` but that component is only referenced in tests, not shipped surfaces — do not revive it on product tiles (banned #6).
8. **DESIGN_SYSTEM.md is marked SKELETON** and claims to supersede `src/design-system/*` — untrue in practice: code tokens are live, `DESIGN_SYSTEM.md` is rationale/TODO only.
9. Contrast figures (3.89:1 / 5.02:1 / 6.16:1 / 2.87:1 / ~2.7:1 / 16.75:1) are as recorded in `colors.ts` comments; ink3 alpha .60 measures ≈7.5:1 on black (safely ≥4.5) and ink4 is decorative-only.
10. Cookie/consent banner: `native.css` sizes 400px max (tablet 340, desktop 380) — AGENTS.md "380px bottom-right card" describes the desktop only.

---

## Token-name index (name → value → primary usage)

| CSS var | Value | Used for |
|---|---|---|
| `--color-bg` | `#000000` | body, navs, canvas |
| `--color-surface` | `#111318` | cards/sheets/inputs/list rows |
| `--color-surface2` | `#18191F` | hover fills, secondary buttons, chips off, fields |
| `--color-surface3` | `#1E1F26` | icon bubbles, handles, skeleton stop |
| `--color-surface-elevated` | `#1F2128` | context menus |
| `--color-ink` | `#FFFFFF` | primary text, active chrome, switch, badges |
| `--color-ink2` | `#B8B8B8` | secondary text |
| `--color-ink3` | `#A0A0A0` | tertiary text, disabled |
| `--color-ink4` | `#5D5D5D` | decorative marks only |
| `--color-line` | `#292929` | hairlines |
| `--color-line-soft` | `#1F1F1F` | soft internal hairlines |
| `--color-line-strong` | `#3C3C3C` | emphasized borders/coupon dashes |
| `--color-accent` | `#E8491D` | icons/selected/large-text accent |
| `--color-accent-cta` | `#C93E17` | filled primary CTA bg |
| `--color-accent-press` | `#B23511` | pressed CTA |
| `--color-accent-hover` | `#E8491D` | hover mirror |
| `--color-accent-ink` | `#FFFFFF` | label on accent |
| `--color-accent-soft` | `rgba(232,73,29,0.16)` | accent-tinted surfaces |
| `--color-error` | `#E5484D` | destructive/error |
| `--color-success` | `#30A46C` | success |
| `--color-save` | `#F5C518` | bookmark filled |
| `--color-like` | `#FE2C55` | like filled |
| `--color-verified` | `#D7D9DE` | verified badge |
| `--color-glass-fill` | `rgba(255,255,255,0.12)` | frosted fill (video only) |
| `--color-glass-border` | `rgba(255,255,255,0.15)` | frosted border |
| `--color-focus-ring` | `rgba(255,255,255,0.9)` | focus outline |
| `--color-scrim` | `rgba(0,0,0,0.55)` | sheet scrim |
| `--space-0…64` | 0/4/8/12/16/20/24/32/40/48/64 px | spacing ramp |
| `--radius-rsm` | 8px | badges/small |
| `--radius-rmd` | 12px | buttons/cards/inputs default |
| `--radius-rlg` | 16px | sheets/large cards |
| `--radius-full` | 9999px | pills/toggles/avatars |
| `--shadow-sheet` | `0 8px 24px rgba(0,0,0,0.45)` | menus |
| `--shadow-sheet-up` | `0 -12px 40px rgba(0,0,0,0.45)` | bottom sheets |
| `--shadow-card` | `0 4px 20px rgba(0,0,0,0.40)` | on-video card overlay |
| `--shadow-toast` | `0 12px 24px rgba(0,0,0,0.40)` | toasts |
| `--ease-calm` | `cubic-bezier(0.2,0.8,0.2,1)` | state blends |
| `--ease-spring` | `cubic-bezier(0.32,0.72,0,1)` | sheets/presses |
| `--dur-micro` | 90ms | press transform |
| `--dur-state` | 150ms | color blend |
| `--dur-sheet` | 300ms | enter |
| `--dur-sheet-out` | 200ms | exit |
| `--press-scale` | 0.96 | global press |
| `--z-base/overlay/chrome/header/nav/sheet/toast/critical` | 0/10/20/30/40/50/60/100 | stacking ladder |
| `--kb-h` (JS-set) | px | keyboard inset |
| `--chrome-h` (JS-set) | px | measured bottom-nav height |
| `--sh-navcol` (alias) | 232px | SideNav width |
| `--font-geist-sans` | Geist variable | html font |

**End of spec.** (Route-level composition and per-screen recipes live in the feature CSS files listed in §12; this file is self-contained for the token + component-visual system.)
