# Getnayi — UI/UX Master Build Guide

> **Version:** 2026-10-20 (re-verified 2026-11-14) · **Scope:** entire UI/UX of Getnayi (video-first social commerce, Phase 1) across **3 device classes: Mobile (<768px), Tablet (768–1023px), Desktop (≥1024px)**.
> This guide is written so that **another agent can rebuild the full UI/UX surface** from it, and we then **apply only the parts we choose**. Each Part below is self-contained and modular. **Document status:** reference/blueprint, not an implementation plan — see "Apply part only" and the reconciliation note below.

> **Reconciliation (2026-11-14):** code is the source of truth (drift law); this file's rules were cross-checked against `src/design-system/` and `AGENTS.md`. Known deltas since 2026-10-20: `ConsentBanner` → `PreferencesDialog` (`.lg-consent`); landing/waitlist/A-B surfaces removed; scheduled posting removed; the completion gate includes `npm run build` (temp copy) and the admin-app gates. Where this file and code disagree, code wins.

---

## How to use this guide (for the executing agent)

1. Read this file (00) FIRST — it carries the locked rules and device-class law.
2. Then read the Part file matching the surface you are building:
   - **Part 01 — tokens & visual language** → build every pixel from tokens only. Never invent a color, size, radius, or shadow.
   - **Part 02 — screens inventory** → the complete list of screens and how each composes per device class.
   - **Part 03 — main-app interactions** → every click, every sheet, every sub-option, recursively.
   - **Part 04 — admin app** → the separate admin product (its own app, own login, own gate).
3. **"Apply part only" mode:** if we assign you a single Part/screen, treat everything else in this guide as fixed context — do not redesign, do not drift from the recipes. Match the existing patterns exactly. Because the live app already ships these surfaces, a partial application **will** change pixels; treat any such diff as an intentional, reviewed change (inspect the PNGs and commit new baselines with the code) rather than a "zero-baseline" refactor. If a recipe contradicts shipped code, code wins — update the Part, don't silently diverge.
4. Respect the precedence chain: **DESIGN.md + `src/design-system/` tokens + these locked rules > any generic design skill > your taste.** The project deliberately locks pure `#000000`, Geist Sans, and the vermillion accent.
5. **No grafting strategy is provided** — this guide is a rebuild blueprint, not a patch recipe. If you are modifying the live app, prefer the smallest change that satisfies the Part's recipe and the gates; do not restructure unrelated shipped code.

---

## Precedence & drift law

- If docs (including DESIGN.md) and **code disagree, CODE wins**. Known stale-doc spots are flagged at the end of each Part file under "Doc drift notes".
- Tokens live in `src/design-system/` (`tokens.css`, `colors.ts`, `typography.ts`, `spacing.ts`, `z.ts`, `theme.ts`, `animations.ts`, `index.ts`) and are re-exported via `src/design-system/index.ts`. Raw hex / ad-hoc utilities are **banned** in component code.
- Every rendering change must pass the **verification gate**: `npm run typecheck` + `npm run lint` + `npm run verify:css` + `npm run verify:illustrations` + `npm run verify:tokens` + `npm run test:visual` (+ `npm run build` in the temp copy for structural CSS/token changes; admin-app typecheck/lint/`verify:lib-fork` when touching `apps/admin`). Failures here are real failures, not advisory.
- `npm run test:visual` must stay at **zero baseline updates** for refactors; baseline updates are allowed ONLY for an intentional redesign, with every changed PNG inspected and committed together.

**Risks & limits (the project accepts these explicitly):**
- Token/verification drift across the two app trees (root + `apps/admin`) is guarded by the lib-fork gate; do not edit one copy alone.
- The `test:visual` zero-baseline rule makes any deliberate visual change a redesign-class event — budget for baseline review.
- Accessibility coverage is asserted per-part (AA contrast claims); `prefers-reduced-motion` is honored in Part 01 motion tokens.
- At the 1024px desktop boundary, SideNav 232px + feed stage 440px + rail ≤340px ≈ 1012px content — only ~12px slack before gutters. Do not add chrome that widens this; if a viewport is <1024px but ≥768px it is Tablet and must not render the desktop rail.

---

## Device-class law (universal — never mixed)

The entire app uses **one responsive composition system** with exactly **two breakpoints: 768 and 1024**. No ad-hoc breakpoints anywhere.

| Class | Range | Chrome | Content | Feed-specific |
|---|---|---|---|---|
| **Mobile** | <768px | BottomNav (`sh-nav`; feed variant `fn-nav`), no sidebar | ~520px main column | In-video ProductDock (`fn-dock`) |
| **Tablet** | 768–1023px | **Same chrome system as desktop**: SideNav 232px on every page incl. `/feed`; bottom nav hidden (`chrome-bottom { display:none }` ≥768) | Same as desktop | Products ride the **container-driven rail** (M17): `.fn-dt-right` renders when the feed row has ≥720px of content (viewport ≥952px with the 232px sidebar); below that, products return to the in-video `fn-dock`. `deriveFeedGeometry` matches the rail via `hasRail` |
| **Desktop** | ≥1024px | SideNav 232px | Two universal browse widths: **960px wide** (discover/search/trending/category/product/static/upload) and **720px narrow** (profile/settings/activity/alerts/saved/brand/creator); grids **max 4 columns** | `fn-root` flex row = 440px video stage + `.fn-dt-right` product panel (max 340px); `fn-dock` hidden via CSS |

Fixed-position overlays (`.fn-sheet`, `.ui-sheet-panel`, `.ui-toast-wrap`, `.vp-cm-composer-wrap`) use `left: 232px` at ≥768px so they clear the SideNav. **Never remove the `--sh-navcol: 232px` fallback** — `.sh-sidenav` renders OUTSIDE `.sh-root` on `/feed`, so the variable is what gives the sidenav width there.

**Geometry helpers (defined in code, referenced above):**
- `deriveFeedGeometry` (`src/features/feednext/parts/geometry.ts`) — computes feed geometry per device class; forces `hasProduct=false` on desktop-only (dock hidden ≥1024, kept on mobile/tablet).
- `FeedNextClient` (`src/features/feednext/FeedNextClient/index.tsx`) — the feed client component; owns the keyboard shortcuts, live index, and `preheat` wiring.

---

## Alternatives considered (why these rules are locked)

These decisions were made deliberately (project history, phase-1 scope); they are
recorded here so an executing agent does not re-litigate them:

- **Hand-rolled token system** (`src/design-system/`) over a UI framework
  (shadcn/MUI/Radix themes): the app's visual identity is bespoke and small;
  a framework would add weight and fight the locked tokens. Token TS sources +
  generated `tokens.css` + `verify:tokens` gate are the enforcement surface.
- **Single responsive system (two breakpoints)** over device-specific builds:
  one codebase, one nav chrome per class, verified by `test:visual` baselines.
  A separate mobile PWA was rejected — it would fork the feed and auth surface.
- **Fixed 440px feed stage + 960/720 browse widths** over fully fluid layouts:
  predictable composition and screenshot stability; the cost (edge slack at
  1024px, small viewports) is accepted and documented above.
- **JS-derived geometry (`deriveFeedGeometry`) + CSS hiding** for the dock/rail
  swap: CSS alone cannot gate on playback state; geometry alone cannot clear
  overlays. The split is the reviewed design.

## Locked design principles (non-negotiable)

1. **Pure black canvas** `#000000`; SOLID charcoal surfaces `#111318` / `#18191F` — no translucent white fills on solid backgrounds.
2. **One vermillion accent spent once per surface**: `#E8491D` (icons/selected/large text), filled CTA `#C93E17` (AA), press `#B23511`. The single primary CTA of a surface only (Upload, Sign in, Post, Save changes).
3. **Conventional signals only**: Like `#FE2C55`, Verified badge neutral gray `#D7D9DE`. **No blue anywhere.**
4. **Geist Sans premium** via `next/font/google` `var(--font-geist-sans)`; system stack is FALLBACK only. System font can never be primary.
5. **Frosted glass ONLY on video overlays**: `rgba(255,255,255,0.12)` + `backdrop-filter: blur(20px)`. Never on solid backgrounds.
6. **Radius**: `12px` (rmd) on buttons/cards/inputs; pill (`999px` in feature aliases; canonical `--radius-full: 9999px`) only for chips/toggles/avatar/always-follow.
7. **Lucide icons only**, monochrome; empty/loading/error = Lucide icon + title + body (verified by `verify:illustrations`).
8. **No uppercase labels**, no letter-spaced caps anywhere.
9. **No colored CTAs on product cards** — product rows are non-CTA (chevron affordance only).
10. **Legacy orange `#FF6A00` is banned** (contrast fail). No emerald/gold/magenta **designer accents** — semantic state tokens (`--color-success #30A46C`, `--color-save #F5C518`, `--color-error #E5484D`) are exempt. No spinners/disc gimmicks. Card drop shadows banned on solid surfaces (text shadows on video OK).

---

## Guide contents (read order)

| Part | File | Contains |
|---|---|---|
| 00 | `00-master-guide.md` | This file — rules, device law, apply-mode, gates |
| 01 | `01-design-tokens.md` | Colors, typography, spacing, radius, zIndex, blur, icons, component recipes, motion, brand assets, banned list, token index |
| 02 | `02-screens-inventory.md` | Every screen + per-device composition + chrome anatomy + screen count |
| 03 | `03-main-interactions.md` | Every interactive element per screen + recursive click-trees + destination map |
| 04 | `04-admin-app.md` | Admin product: gate, MFA, screens, tables, actions, API map |

**Screen totals:** see Part 02 for the authoritative count (main public / auth / legal / admin grouped). Surface groups not enumerated in 00 (video-detail width rule, auth routes, legal/static pages, admin composition) are specified in their Part files — 00 is the index/constraints layer, not a standalone rebuild source.

---

## Build order recommendation (for a greenfield rebuild)

1. Design tokens + fonts + globals (Part 01) → snap any pixel-per-px to tokens.
2. Global chrome: SideNav, BottomNav, PersistentChrome, toast + sheet systems, consent/PreferencesDialog (`.lg-consent`).
3. Feed (highest complexity): FeedNextClient across 3 device classes, ProductDock/fn-dt-right swap logic.
4. Browse surfaces at 960/720 widths.
5. Video detail, profile, then the settings/billing/auth graphs.
6. Upload flow (Bunny resumable — see Part 03 for the integration) & alerts/activity.
7. Admin app last (separate Vercel project; own build root). Bunny (Bunny.net) is the video storage/transcode provider; "resumable" refers to tus uploads.
