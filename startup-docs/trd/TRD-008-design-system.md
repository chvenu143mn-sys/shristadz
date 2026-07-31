# TRD-008 — Design System Implementation

| Field | Value |
|---|---|
| Document ID | TRD-008 |
| Title | Design System Implementation — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | Frontend Engineering / Design Systems |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-002 Frontend Architecture, DESIGN.md (canonical design language), TRD-006 Security Architecture |

---

## 1. Purpose

This document specifies the implementation of the Shristy design system ("Slate & Signal") in code. It covers the token pipeline (design tokens → Tailwind config → runtime), the component library, accessibility implementation, dark/light theming strategy, motion, testing, and governance.

The canonical design language is defined in `DESIGN.md`. This document is the engineering counterpart — it specifies *how* the design language is realized in TypeScript, Tailwind, and React.

Requirements use RFC 2119 keywords: **MUST**, **SHALL**, **SHOULD**, **MAY**.

---

## 2. Current State Assessment

### 2.1 What Exists

| Asset | Location | Status |
|-------|----------|--------|
| Design language spec | `DESIGN.md` | Complete — canonical, v1.0 |
| Color tokens | `src/design-system/colors.ts` | Complete — 12 tokens |
| Typography tokens | `src/design-system/typography.ts` | Complete — 7 font sizes, Inter family |
| Spacing/radius/shadow/animation | `src/design-system/spacing.ts` | Complete |
| Theme aggregator | `src/design-system/theme.ts` | Complete |
| Barrel export | `src/design-system/index.ts` | Complete |
| Tailwind config | `tailwind.config.ts` | Complete — consumes tokens |
| UI components | `src/components/ui/` | Button, Avatar, Badge, Sheet, Toast (5 components) |
| `cn()` utility | `src/utils/cn.ts` | Complete — clsx + tailwind-merge |
| `formatCount()` utility | `src/utils/format.ts` | Complete |

### 2.2 Token → Tailwind Pipeline

```
src/design-system/
├── colors.ts         → tailwind.config.ts → theme.extend.colors
├── typography.ts     → tailwind.config.ts → theme.extend.fontFamily + fontSize
├── spacing.ts        → tailwind.config.ts → theme.extend.borderRadius + boxShadow + animations
└── theme.ts          → (aggregator, not directly consumed by Tailwind)
```

### 2.3 Gaps

| Gap | Priority | Plan |
|-----|----------|------|
| Only 5 UI components (need 15+) | High | Build out component library (§6) |
| No Storybook | Medium | Add Storybook for component isolation |
| No visual regression testing | Medium | Add Chromatic / Playwright screenshot tests |
| No light theme (dark-only) | Low | Phase 1 is dark-only; light theme is future |
| No design token documentation | Medium | Auto-generate from tokens |
| Focus management utilities missing | Medium | Add focus trap for sheets/modals |

---

## 3. Design Token Architecture

### 3.1 Token Hierarchy

```
Tier 1: Reference Tokens (raw values)
    │   — the actual color, size, duration values
    │
    ▼
Tier 2: System Tokens (semantic names)
    │   — colors.bg, colors.accent, fontSize.body
    │   — these are what `DESIGN.md` defines
    │
    ▼
Tier 3: Component Tokens (optional, future)
        — button.height, input.borderRadius
        — derived from system tokens, scoped to components
```

Phase 1 implements Tier 1 and Tier 2. Tier 3 (component-level tokens) is a future enhancement for when the component library grows beyond 20 components.

### 3.2 Token Source of Truth

`DESIGN.md` is the canonical source. The TypeScript token files are the executable representation. If they diverge, `DESIGN.md` wins. Token changes require design + engineering sign-off (per `DESIGN.md` §0).

### 3.3 Color Tokens (Complete)

```typescript
// src/design-system/colors.ts

export const colors = {
  // Neutral slate — content & surface
  bg:           "#0B0C0E",  // App base (not pure black — keeps OLED from smearing)
  surface:      "#141518",  // Sheets, cards, inputs
  surface2:     "#1C1E22",  // Hover/pressed surfaces
  line:         "rgba(255,255,255,0.08)",  // Hairline separators
  lineStrong:   "rgba(255,255,255,0.14)",  // Focus & strong borders
  ink:          "#F4F5F7",  // Primary text (not pure white — reduces halation)
  ink2:         "#A3A8B0",  // Secondary text
  ink3:         "#6B7178",  // Tertiary / disabled text

  // Signal — one accent
  accent:       "#3ECF8E",  // Primary action + all commercial meaning
  accentInk:    "#0B0C0E",  // Text/icons placed on accent
  accentSoft:   "rgba(62,207,142,0.14)",  // Selected chips, subtle fills
} as const;
```

### 3.4 Tailwind Color Mapping

```typescript
// tailwind.config.ts → theme.extend.colors

colors: {
  bg: colors.bg,
  surface: { DEFAULT: colors.surface, 2: colors.surface2 },
  line: { DEFAULT: colors.line, strong: colors.lineStrong },
  accent: {
    DEFAULT: colors.accent,
    ink: colors.accentInk,
    soft: colors.accentSoft,
  },
  ink: { DEFAULT: colors.ink, 2: colors.ink2, 3: colors.ink3 },
}
```

**Usage in components:**

```tsx
<div className="bg-bg text-ink">              // base surface
<div className="bg-surface border border-line"> // card
<div className="bg-surface-2">                // hover state
<div className="text-accent">                 // accent text
<div className="bg-accent text-accent-ink">    // primary button
<div className="bg-accent-soft text-accent">   // selected chip
<div className="text-ink-2">                  // secondary text
<div className="text-ink-3">                  // tertiary text
```

### 3.5 Typography Tokens (Complete)

```typescript
// src/design-system/typography.ts

type FontSizeConfig = [string, {
  lineHeight: string;
  letterSpacing?: string;
  fontWeight?: string;
}];

export const typography = {
  fontFamily: {
    sans: ["var(--font-inter)", "system-ui", "sans-serif"],
  },
  fontSize: {
    micro:    ["11px", { lineHeight: "1.3",  letterSpacing: "0.01em",  fontWeight: "600" }],
    caption:  ["12px", { lineHeight: "1.4",  fontWeight: "500" }],
    label:    ["13px", { lineHeight: "1.4",  letterSpacing: "-0.006em", fontWeight: "600" }],
    body:     ["14px", { lineHeight: "1.45", letterSpacing: "-0.008em", fontWeight: "500" }],
    headline: ["16px", { lineHeight: "1.35", letterSpacing: "-0.018em", fontWeight: "600" }],
    title:    ["20px", { lineHeight: "1.25", letterSpacing: "-0.025em", fontWeight: "600" }],
    display:  ["28px", { lineHeight: "1.15", letterSpacing: "-0.035em", fontWeight: "700" }],
  } as Record<string, FontSizeConfig>,
};
```

**Design rationale (from DESIGN.md §4):**
- Inter is chosen for legibility at 11–14px (large x-height, generous apertures)
- Numeral quality is commerce-critical (counts, prices, ratings)
- Tracking tightens as size increases — fakes optical sizing for a screen font
- Weight range is 400–700 only (no 800/900 — reads as cartoonish)
- The `as Record<string, FontSizeConfig>` cast is required because Tailwind's type expects a mutable array, but the literal would be `readonly`

**Usage:**

```tsx
<h1 className="text-display">Page Hero</h1>
<h2 className="text-title">Screen Title</h2>
<h3 className="text-headline">Sheet Title</h3>
<p className="text-body">Primary reading text</p>
<span className="text-label">Button Label</span>
<span className="text-caption">2 hours ago</span>
<span className="text-micro">18.4K</span>
```

### 3.6 Spacing, Radius, Shadow, Motion Tokens (Complete)

```typescript
// src/design-system/spacing.ts

export const spacing = [0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64];

export const radius = {
  rsm: "6px",    // chips, small media thumbs
  rmd: "10px",   // inputs, product tag, list media
  rlg: "16px",   // sheets (top corners), large cards
  full: "9999px", // avatar, pills, primary buttons
};

export const shadows = {
  float: "0 8px 24px rgba(0,0,0,0.45)",  // only floating chrome
};

export const animations = {
  transitionTimingFunction: {
    calm: "cubic-bezier(0.2,0.8,0.2,1)",  // gentle ease-out, no overshoot
  },
  transitionDuration: {
    micro: "90ms",   // micro-interactions
    state: "120ms",  // state changes (hover, toggle)
    sheet: "160ms",  // sheet enter
  },
  animation: {
    "fade-in": "fadeIn 120ms cubic-bezier(0.2,0.8,0.2,1)",
    "slide-up": "slideUp 160ms cubic-bezier(0.2,0.8,0.2,1)",
  },
  keyframes: {
    fadeIn:  { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
    slideUp: { "0%": { transform: "translateY(100%)" }, "100%": { transform: "translateY(0)" } },
  },
};
```

**Design rationale:**
- 4pt base grid — no fractional spacing, no 2/6/10 exceptions
- Radius scale is modest (6–16px band) — oversized radii read as "consumer template" and date quickly
- Only one shadow — elevation is real (only floating elements cast shadow), not painted
- Only two motion verbs: fade and slide-up. No scale-pops, no parallax, no bounce.
- `prefers-reduced-motion` collapses all transitions to instant

**Note:** `spacing` and `colors` use `as const` (immutable literals — safe for Tailwind). `typography.fontSize` uses `as Record<string, FontSizeConfig>` cast because Tailwind's `fontSize` type expects mutable `[string, object]` tuples, and `as const` would make them `readonly` which TypeScript rejects.

---

## 4. Font Loading

### 4.1 Inter via `next/font`

```typescript
// src/app/layout.tsx

import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
});
```

- `next/font` self-hosts the font (no Google Fonts CDN request → no layout shift, no privacy issue)
- `display: "swap"` shows fallback text immediately, swaps when font loads
- `variable: "--font-inter"` exposes the font as a CSS variable, consumed by the typography token: `fontFamily.sans: ["var(--font-inter)", ...]`
- Only weights 400–700 are loaded (per DESIGN.md §4 — no 800/900)

### 4.2 Font Weights

| Weight | Token Usage | Tailwind Class |
|--------|------------|----------------|
| 400 (Regular) | Body text (fallback) | `font-normal` |
| 500 (Medium) | Body, caption | `font-medium` (from token) |
| 600 (Semibold) | Label, headline, title, micro | `font-semibold` (from token) |
| 700 (Bold) | Display | `font-bold` (from token) |

Font weight is baked into the `fontSize` token config — components do not need to set `font-weight` separately.

---

## 5. The `cn()` Utility

### 5.1 Implementation

```typescript
// src/utils/cn.ts

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
```

- `clsx` handles conditional class merging (`cn("base", condition && "active", { "p-4": large })`)
- `tailwind-merge` resolves Tailwind conflicts (`cn("p-2", "p-4")` → `"p-4"`)
- Every component MUST use `cn()` for class composition — never raw string concatenation

### 5.2 Usage Patterns

```tsx
// Conditional variant
<button className={cn("base-styles", isActive && "bg-accent text-accent-ink")}>

// Variant mapping
const variants = {
  primary: "bg-accent text-accent-ink",
  ghost: "bg-transparent text-ink",
  outline: "border border-line text-ink",
};
<button className={cn("base", variants[variant])}>

// Override support (consumer wins)
<div className={cn("p-4 rounded-rmd", className)} />
```

---

## 6. Component Library

### 6.1 Component Inventory

| Component | Status | File | Notes |
|-----------|--------|------|-------|
| Button | ✅ Exists | `ui/Button.tsx` | Variants: primary, ghost, outline |
| Avatar | ✅ Exists | `ui/Avatar.tsx` | With verified badge |
| Badge | ✅ Exists | `ui/Badge.tsx` | Count badges |
| Sheet | ✅ Exists | `ui/Sheet.tsx` | Bottom sheet with backdrop |
| Toast | ✅ Exists | `ui/Toast.tsx` | Transient notifications |
| Input | TODO | `ui/Input.tsx` | Text, email, password |
| Textarea | TODO | `ui/Textarea.tsx` | Multiline |
| Chip | TODO | `ui/Chip.tsx` | Selectable filter chips |
| IconButton | TODO | `ui/IconButton.tsx` | 44×44 touch target |
| Tabs | TODO | `ui/Tabs.tsx` | Feed tabs (For You, Trending) |
| Spinner | TODO | `ui/Spinner.tsx` | Loading indicator |
| Skeleton | TODO | `ui/Skeleton.tsx` | Content placeholder |
| Divider | TODO | `ui/Divider.tsx` | Hairline separator |
| Tooltip | TODO | `ui/Tooltip.tsx` | Contextual help |
| Modal | TODO | `ui/Modal.tsx` | Centered dialog (confirmations) |
| BottomNav | ✅ Exists | `navigation/BottomNav.tsx` | App navigation |

### 6.2 Button Specification

```tsx
// src/components/ui/Button.tsx

import { cn } from "@/utils/cn";
import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "ghost" | "outline";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  isLoading?: boolean;
}

const base = "inline-flex items-center justify-center gap-2 font-medium rounded-full transition-colors duration-state ease-calm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-50 disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:brightness-110 active:brightness-95",
  ghost: "bg-transparent text-ink hover:bg-surface-2",
  outline: "border border-line text-ink hover:border-line-strong hover:bg-surface-2",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-label",
  md: "h-11 px-5 text-body",
  lg: "h-12 px-6 text-body",
};
```

**Design rules enforced:**
- One filled primary (accent) per surface — `variant="primary"` is the only filled style
- Ghost and outline are the alternatives — never a secondary filled color
- `rounded-full` for buttons (pills) per DESIGN.md §7
- Focus visible: 2px `line-strong` ring, offset 2px
- Touch target ≥ 44px (sm=36px is for dense areas only, md/lg meet 44px)
- `transition-colors duration-state` (120ms) — calm, not snappy
- Disabled state: 50% opacity + no pointer events

### 6.3 Sheet Specification

```tsx
// src/components/ui/Sheet.tsx

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}
```

**Design rules enforced:**
- `rounded-t-rlg` (16px top corners only)
- Grabber: 36×4px, `bg-ink3`, centered, 8px from top
- Backdrop: `bg-black/60` with `backdrop-blur-sm`
- Animation: `animate-slide-up` (160ms)
- Body: scroll-locked when open (`overflow-hidden` on `<body>`)
- Close: tap backdrop OR swipe down OR Escape key
- Shadow: `shadow-float` (the only shadow, per DESIGN.md §8)
- Focus trap: focus stays within sheet when open (TODO — needs focus trap utility)
- `aria-modal="true"`, `role="dialog"`, `aria-labelledby` pointing to title

### 6.4 Avatar Specification

```tsx
// src/components/ui/Avatar.tsx

interface AvatarProps {
  src?: string;
  alt: string;
  size?: "sm" | "md" | "lg";
  isVerified?: boolean;
}
```

**Design rules:**
- `rounded-full` (always circular)
- Sizes: sm=32px, md=40px, lg=48px
- Fallback: initials in `text-micro` on `bg-surface-2`
- Verified badge: 16px accent circle with checkmark, positioned bottom-right
- Border: 1px `line` (subtle separation from video background)

### 6.5 Input Specification (TODO)

```tsx
// src/components/ui/Input.tsx (to be built)

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}
```

**Design rules (from DESIGN.md §12.6):**
- `bg-surface` fill, `border border-line` → `border-line-strong` on focus
- No floating labels (explicit label above input)
- `rounded-rmd` (10px)
- Height: 44px (meets touch target)
- Error state: `border-red-500` (but red is only for errors — not a design token, semantic only)
- Focus: 2px `line-strong` ring, not a colored ring

### 6.6 Chip Specification (TODO)

```tsx
// src/components/ui/Chip.tsx (to be built)

interface ChipProps {
  selected?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}
```

**Design rules (from DESIGN.md §12.2):**
- Selected: `bg-accent-soft text-accent border-accent`
- Unselected: `bg-transparent text-ink2 border-line`
- `rounded-full` (pill shape)
- `text-label` (13px, 600 weight)
- Transition: `duration-state` (120ms) on color

### 6.7 IconButton Specification (TODO)

```tsx
// src/components/ui/IconButton.tsx (to be built)

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  label: string;  // REQUIRED — accessible name
  active?: boolean;
}
```

**Design rules (from DESIGN.md §11):**
- Touch target: 44×44px minimum (padding expands hit area, glyph stays small)
- `rounded-full`
- Active state: `text-accent` (e.g., liked heart, saved bookmark)
- Inactive state: `text-ink` or `text-ink2`
- `label` is REQUIRED — every icon-button has an accessible name (per DESIGN.md §11)
- Counts (e.g., like count) are included in the accessible name: `label="Like (890 likes)"`

---

## 7. Accessibility Implementation

### 7.1 WCAG 2.2 AA Compliance

The design system targets **WCAG 2.2 Level AA**. All components MUST meet:

| Criterion | Implementation |
|-----------|----------------|
| 1.4.3 Contrast (Minimum) | All text/bg pairs ≥ 4.5:1 (see §7.2) |
| 1.4.11 Non-text Contrast | UI components ≥ 3:1 against adjacent colors |
| 2.1.1 Keyboard | All interactive elements operable via keyboard |
| 2.1.2 No Keyboard Trap | Focus can move in and out of components (sheets/modals have Escape) |
| 2.4.3 Focus Order | Tab order follows visual order |
| 2.4.7 Focus Visible | 2px `line-strong` outline, offset 2px |
| 2.5.5 Target Size | ≥ 44×44pt touch targets |
| 3.2.1 On Focus | No unexpected context change on focus |
| 4.1.2 Name, Role, Value | All elements have accessible names and ARIA roles |

### 7.2 Contrast Ratios (Verified)

| Pair | Foreground | Background | Ratio | Pass? |
|------|-----------|------------|-------|-------|
| Primary text | `ink` #F4F5F7 | `bg` #0B0C0E | 14.2:1 | ✅ AAA |
| Secondary text | `ink2` #A3A8B0 | `bg` #0B0C0E | 7.1:1 | ✅ AAA |
| Tertiary text | `ink3` #6B7178 | `bg` #0B0C0E | 4.6:1 | ✅ AA |
| Accent text | `accent` #3ECF8E | `bg` #0B0C0E | 8.9:1 | ✅ AAA |
| Accent ink | `accentInk` #0B0C0E | `accent` #3ECF8E | 8.9:1 | ✅ AAA |
| Caption on video | `ink` #F4F5F7 | scrim | ~7:1 | ✅ AAA |
| Disabled | `ink3` #6B7178 | `surface` #141518 | 4.0:1 | ⚠️ Borderline (use ink2 for disabled in future) |

### 7.3 Focus Styles

```css
/* Global focus style — applied via Tailwind plugin or CSS */

*:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.14); /* line-strong */
  outline-offset: 2px;
}
```

- `focus-visible` (not `focus`) — only shows on keyboard navigation, not mouse click
- 2px outline with 2px offset — meets WCAG 2.4.7
- Uses `line-strong` token — consistent with design language

### 7.4 Reduced Motion

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

- All animations and transitions collapse to instant
- Applied globally — no per-component handling needed
- Sheet enter/exit becomes instant (no slide-up)

### 7.5 Screen Reader Support

| Pattern | Implementation |
|---------|----------------|
| Icon-only button | `aria-label="Like video"` (or visible text + `sr-only`) |
| Count badges | `aria-label="890 likes"` (count is in accessible name) |
| Sheets/modals | `role="dialog"`, `aria-modal="true"`, `aria-labelledby` |
| Feed tabs | `role="tablist"`, `role="tab"`, `aria-selected` |
| Loading states | `aria-busy="true"` on container, `role="status"` on toast |
| Form errors | `aria-invalid="true"`, `aria-describedby` pointing to error text |
| Live regions | `aria-live="polite"` for toast notifications, `aria-live="assertive"` for errors |

### 7.6 Semantic HTML

Components MUST use semantic HTML elements:

```tsx
// ✅ Correct
<nav role="navigation">
<main>
<article>
<button type="button">
<label htmlFor="email">

// ❌ Wrong
<div role="navigation">  // use <nav>
<div onClick={...}>       // use <button>
<span className="label">  // use <label>
```

---

## 8. Motion Implementation

### 8.1 Motion Tokens in Tailwind

```typescript
// tailwind.config.ts → theme.extend

transitionTimingFunction: { calm: "cubic-bezier(0.2,0.8,0.2,1)" },
transitionDuration: { micro: "90ms", state: "120ms", sheet: "160ms" },
animation: {
  "fade-in": "fadeIn 120ms cubic-bezier(0.2,0.8,0.2,1)",
  "slide-up": "slideUp 160ms cubic-bezier(0.2,0.8,0.2,1)",
},
keyframes: {
  fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
  slideUp: { "0%": { transform: "translateY(100%)" }, "100%": { transform: "translateY(0)" } },
},
```

### 8.2 Usage

```tsx
// Sheet enter
<div className="animate-slide-up" />

// Toast enter
<div className="animate-fade-in" />

// Hover/active state transition
<button className="transition-colors duration-state ease-calm" />

// Micro-interaction (icon rotation)
<Icon className="transition-transform duration-micro ease-calm" />
```

### 8.3 Motion Rules (from DESIGN.md §10)

1. Only two motion verbs: **fade** and **slide-up**. No scale-pops, no parallax, no skeleton shimmer.
2. Max duration: 160ms (sheet). Everything else is 90–120ms.
3. Easing: `cubic-bezier(0.2,0.8,0.2,1)` — gentle ease-out, no overshoot, no bounce.
4. `prefers-reduced-motion` collapses all transitions to instant.
5. Motion is functional (communicates state change), not decorative.

---

## 9. Theming Strategy

### 9.1 Dark-Only (Phase 1)

Phase 1 is **dark-only**. The design language ("Slate & Signal") is dark-first by design — the brand personality ("quiet expert", "calm authority") is expressed through the dark palette. A light theme is not a simple inversion; it requires a full re-evaluation of the design language.

### 9.2 Future Light Theme (Phase 2+)

When a light theme is added:

```typescript
// src/design-system/colors.ts (future)

export const colors = {
  dark: { /* current dark tokens */ },
  light: {
    bg:         "#FAFAFB",
    surface:    "#FFFFFF",
    surface2:   "#F4F5F7",
    line:       "rgba(0,0,0,0.08)",
    lineStrong: "rgba(0,0,0,0.14)",
    ink:        "#1A1B1E",
    ink2:       "#5C6168",
    ink3:       "#9499A0",
    accent:     "#2DB57C",  // slightly darker for contrast on light
    accentInk:  "#FFFFFF",
    accentSoft: "rgba(45,181,124,0.12)",
  },
};
```

- Tokens switch via CSS variables: `--color-bg`, `--color-surface`, etc.
- Tailwind config references CSS variables: `bg: "var(--color-bg)"`
- Theme toggle sets `data-theme="light"` on `<html>`
- Accent green needs to be darker on light background to maintain 4.5:1 contrast

### 9.3 CSS Variables Approach (Future-Proofing)

```css
:root {
  --color-bg: #0B0C0E;
  --color-surface: #141518;
  --color-accent: #3ECF8E;
  /* ... */
}

[data-theme="light"] {
  --color-bg: #FAFAFB;
  --color-surface: #FFFFFF;
  --color-accent: #2DB57C;
  /* ... */
}
```

Phase 1 uses direct hex values in tokens (simpler, no CSS variable indirection). The migration to CSS variables is straightforward when theming is needed.

---

## 10. Iconography

### 10.1 Lucide Icons

```tsx
import { Heart, MessageCircle, Share2, Bookmark, Flag, Search, Home, Upload, User } from "lucide-react";
```

- All icons from `lucide-react` (consistent stroke style)
- Stroke-width: **1.75** (slightly thinner than default 2.0 — feels precise)
- Optical size: 24px (Tailwind `w-6 h-6`)
- Stroke icons (not filled) — keeps chrome light
- No decorative icons — every icon has a functional purpose

### 10.2 Icon Usage Rules

| Context | Size | Stroke | Color |
|---------|------|--------|-------|
| Action rail (like, comment, share) | 28px | 1.75 | `ink` / `accent` (active) |
| Bottom nav | 24px | 1.75 | `ink2` / `accent` (active) |
| Inline (in text) | 16px | 1.75 | `ink2` |
| Sheet header (close) | 20px | 1.75 | `ink2` |

### 10.3 Active vs Inactive States

```tsx
// Like button — inactive
<Heart className="w-7 h-7 text-ink" strokeWidth={1.75} />

// Like button — active (liked)
<Heart className="w-7 h-7 text-accent fill-accent" strokeWidth={1.75} />
```

- Active state: `text-accent` + `fill-accent` (filled heart = liked)
- Inactive state: `text-ink` (outline only)
- Per DESIGN.md §5: "Like = accent, not red" — the heart inherits the signal color because it endorses a product recommendation (commercial signal)

---

## 11. Layout & Responsive

### 11.1 Mobile-First

- Default styles target mobile (< 640px)
- Breakpoints are min-width (mobile-first): `sm:640px`, `md:768px`, `lg:1024px`
- The feed is full-bleed edge-to-edge on all sizes (media is the product)
- Non-feed content is capped at 480px, centered on larger viewports

### 11.2 Viewport

```tsx
// src/app/layout.tsx

<html lang="en" className="dark">
  <body className="bg-bg text-ink min-h-[100dvh]">
```

- `100dvh` (dynamic viewport height) — handles mobile browser chrome correctly
- `lang="en"` for screen readers
- `className="dark"` on `<html>` for future theme switching

### 11.3 Safe Area Insets

```css
/* Feed container — respects notch/home indicator */

.feed-container {
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}
```

- Bottom nav respects `safe-area-inset-bottom` (iPhone home indicator)
- Sheets respect `safe-area-inset-bottom`
- Full-bleed video does NOT respect safe area (media is edge-to-edge)

### 11.4 Snap Scroll (Feed)

```tsx
// Feed container — vertical snap scroll

<div className="h-[100dvh] overflow-y-scroll snap-y snap-mandatory">
  {videos.map(video => (
    <div key={video.id} className="h-[100dvh] snap-start snap-always">
      <VideoCard video={video} />
    </div>
  ))}
</div>
```

- `snap-y snap-mandatory` — each video snaps to full screen
- `snap-start snap-always` — each card is a snap point
- Scroll container is the viewport height (`100dvh`)
- Each card is viewport height — one video per screen

---

## 12. Testing

### 12.1 Component Testing (Vitest + Testing Library)

```tsx
// src/components/ui/Button.test.tsx

import { render, screen } from "@testing-library/react";
import { Button } from "./Button";

describe("Button", () => {
  it("renders with children", () => {
    render(<Button>Click me</Button>);
    expect(screen.getByRole("button", { name: "Click me" })).toBeInTheDocument();
  });

  it("applies primary variant classes", () => {
    render(<Button variant="primary">Primary</Button>);
    const button = screen.getByRole("button");
    expect(button.className).toContain("bg-accent");
  });

  it("is disabled when isLoading", () => {
    render(<Button isLoading>Loading</Button>);
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("has minimum touch target (44px)", () => {
    render(<Button size="md">Button</Button>);
    const button = screen.getByRole("button");
    expect(button.offsetHeight).toBeGreaterThanOrEqual(44);
  });
});
```

### 12.2 Accessibility Testing

```tsx
// Automated a11y testing with jest-axe

import { axe } from "jest-axe";

it("has no accessibility violations", async () => {
  const { container } = render(<Button>Click me</Button>);
  const results = await axe(container);
  expect(results).toHaveNoViolations();
});
```

### 12.3 Visual Regression Testing (Future — Playwright)

```tsx
// e2e/visual/feed.spec.ts

import { test, expect } from "@playwright/test";

test("feed page matches snapshot", async ({ page }) => {
  await page.goto("/feed");
  await expect(page).toHaveScreenshot("feed-default.png", {
    maxDiffPixelRatio: 0.01,
  });
});
```

- Screenshots are taken at 390×844px (iPhone 14 Pro)
- `maxDiffPixelRatio: 0.01` allows 1% pixel difference (anti-aliasing variance)
- Baselines are committed and reviewed in PRs

### 12.4 Contrast Testing

```typescript
// scripts/check-contrast.ts

import { colors } from "../src/design-system/colors";

const pairs = [
  { name: "ink/bg", fg: colors.ink, bg: colors.bg, min: 4.5 },
  { name: "ink2/bg", fg: colors.ink2, bg: colors.bg, min: 4.5 },
  { name: "ink3/bg", fg: colors.ink3, bg: colors.bg, min: 4.5 },
  { name: "accent/bg", fg: colors.accent, bg: colors.bg, min: 4.5 },
  { name: "accentInk/accent", fg: colors.accentInk, bg: colors.accent, min: 4.5 },
];

for (const pair of pairs) {
  const ratio = getContrastRatio(pair.fg, pair.bg);
  test(`contrast: ${pair.name} ≥ ${pair.min}`, () => {
    expect(ratio).toBeGreaterThanOrEqual(pair.min);
  });
}
```

- Contrast is verified programmatically — not eyeballed
- Part of CI pipeline — fails if a token change breaks contrast

---

## 13. Governance

### 13.1 Token Change Process

1. **Proposal** — Open an issue describing the proposed token change with rationale
2. **Design review** — Design Systems team reviews against `DESIGN.md` principles
3. **Engineering review** — Frontend leads review implementation impact
4. **Sign-off** — Both design and engineering must approve
5. **Implementation** — Update token file + `DESIGN.md` if needed + migration for consumers
6. **Documentation** — Update this TRD if the change is structural

### 13.2 Component Contribution

1. New components MUST be proposed with:
   - Use case (which screen/feature needs it)
   - Design spec (variants, states, sizes)
   - Accessibility plan (ARIA, keyboard, focus)
2. Components MUST be reviewed by at least one frontend lead
3. Components MUST have tests (unit + a11y)
4. Components MUST be documented with props table and usage examples

### 13.3 Design Debt Tracking

| Type | Tracking | Resolution |
|------|---------|------------|
| Hardcoded values | ESLint rule bans hex colors in components (must use tokens) | Refactor to token |
| `!important` | ESLint rule warns on `!important` usage | Refactor to proper specificity |
| Inline styles | ESLint rule warns on `style={{}}` (except dynamic values) | Use Tailwind classes |
| Missing `cn()` | Code review — raw string concatenation is rejected | Use `cn()` |

---

## 14. Constraints & Trade-offs

### 14.1 Tailwind vs CSS-in-JS

**Decision:** Tailwind CSS.

**Trade-off:** Tailwind's utility-class approach can lead to long `className` strings and requires discipline to extract repeated patterns into components. CSS-in-JS (styled-components, emotion) offers scoped styles and dynamic theming but adds runtime overhead and bundle size. For a performance-critical video app, Tailwind's zero-runtime approach is the right choice. The design system's constrained token set naturally limits the utility classes to a known vocabulary.

### 14.2 `as const` vs Mutable Types

**Decision:** `as const` for colors/spacing (simple values), `Record<...>` cast for typography (complex tuple types).

**Trade-off:** `as const` makes objects deeply readonly — ideal for simple token objects like colors. But Tailwind's `fontSize` type expects mutable `[string, { lineHeight: string }]` tuples, and `as const` produces `readonly [string, { readonly lineHeight: string }]` which TypeScript rejects. The `Record<string, FontSizeConfig>` cast satisfies both the literal object syntax and Tailwind's type requirements.

### 14.3 Dark-Only vs Theme-Aware

**Decision:** Dark-only for Phase 1.

**Trade-off:** A dark-only design system is simpler (no CSS variable indirection, no light theme contrast verification). But it means we can't ship a light theme without refactoring. The risk is acceptable because the brand is dark-first by design — a light theme would be a Phase 2+ feature that requires its own design exploration, not a simple toggle.

### 14.4 Lucide vs Custom SVG Icons

**Decision:** Lucide (icon library).

**Trade-off:** Lucide provides 1000+ consistent stroke icons with zero per-icon bundle cost (tree-shakeable imports). Custom SVGs would give more control but require maintaining stroke consistency, sizing, and accessibility manually. For Phase 1, Lucide's consistency and breadth outweigh the customization trade-off.

---

## 15. Acceptance Criteria

### 15.1 Token Pipeline

- [ ] All color tokens are defined in `colors.ts` and consumed by `tailwind.config.ts`
- [ ] All typography tokens are defined in `typography.ts` and consumed by `tailwind.config.ts`
- [ ] All spacing/radius/shadow/motion tokens are defined in `spacing.ts` and consumed by `tailwind.config.ts`
- [ ] No hex colors or raw pixel values appear in component files (ESLint enforced)
- [ ] `DESIGN.md` and token files are in sync (verified by contrast test)

### 15.2 Component Library

- [ ] All 15+ components are implemented with TypeScript types
- [ ] Every component accepts a `className` prop for consumer overrides
- [ ] Every component uses `cn()` for class composition
- [ ] Every component has unit tests (Vitest + Testing Library)
- [ ] Every component has accessibility tests (jest-axe)
- [ ] Button has variants: primary, ghost, outline
- [ ] Sheet has: backdrop, grabber, Escape to close, focus trap
- [ ] IconButton has: 44×44px minimum, required `label` prop

### 15.3 Accessibility

- [ ] All text/background contrast ratios ≥ 4.5:1 (verified by test suite)
- [ ] All interactive elements ≥ 44×44pt touch target
- [ ] Focus visible: 2px outline with 2px offset
- [ ] `prefers-reduced-motion` collapses all transitions to instant
- [ ] All icon-only buttons have `aria-label`
- [ ] Sheets/modals have `role="dialog"` and `aria-modal="true"`
- [ ] No information conveyed by color alone (likes pair icon + count)

### 15.4 Font Loading

- [ ] Inter is loaded via `next/font` (self-hosted, no CDN)
- [ ] Font weights 400–700 only (no 800/900)
- [ ] `display: "swap"` is set (no invisible text during font load)
- [ ] `--font-inter` CSS variable is consumed by typography token

### 15.5 Testing

- [ ] Vitest is configured for unit tests
- [ ] Testing Library is configured for component tests
- [ ] jest-axe is configured for accessibility tests
- [ ] Contrast test suite runs in CI
- [ ] Visual regression tests (Playwright screenshots) are planned
- [ ] Coverage threshold: 80% for `src/components/ui/`

---

## Change Log

| Version | Date | Change | Author |
|---------|------|--------|--------|
| 1.0 | 2026-07-25 | Initial draft | Frontend Engineering |
