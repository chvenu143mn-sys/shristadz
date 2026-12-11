# DESIGN_SYSTEM.md — Getnayi New Frontend (Source of Truth)

> **Status:** SKELETON / ACTIVE. This document is the single source of truth for the new Getnayi frontend design system.
> **Supersedes:** `DESIGN.md` ("Signal") and `src/design-system/*` for all new-frontend work. Legacy files remain **read-only reference** until the rebuild lands.
> **Derived from:** `war-room/GETNAYI-RESEARCH/PHASE1-WEB-RESEARCH.md` (external constraints DR-01…DR-14) and `war-room/GETNAYI-RESEARCH/PHASE2-DESIGN-THESIS.md` (direction).
> **Rule:** no raw hex / ad-hoc utilities in components. Everything references a token defined here. If a token doesn't exist, add it here first, then use it.

---

## 0. Design Read (locked)

Mobile-first, video-first social-commerce **product app** for young, female-skewing, non-metro, **vernacular Indian value shoppers**. Trust-first + immersive-feed language. Role-based semantic tokens on Tailwind. **Dark-immersive feed, calm task surfaces.**

**Dials:** `DESIGN_VARIANCE 5` · `MOTION_INTENSITY 5` · `VISUAL_DENSITY 3 (feed) / 5 (task)`.

**Product constraints (not design choices):** Phase 1 = no cart/checkout/payments (external links only); backend/API/auth/Bunny read-only; no fake data.

---

## 1. Principles (binding)

1. Trust is the product.
2. Immersive feed, calm tasks.
3. Clarity over decoration — never obscure video, price, or product name.
4. Community must be visible (social presence is a conversion precondition).
5. One primary action per surface; accent spent once per screen.
6. One-handed, in motion — bottom nav, ≥44pt targets, primary CTA largest.
7. Performance is trust — CLS ≤ 0.1, LCP ≤ 2.5s, honor reduced motion.
8. Vernacular-ready — Indic scripts render cleanly; tolerate longer strings.
9. Promotion-framed copy — gains/discovery, not fear.

---

## 2. Color

### 2.1 Strategy
Role-based semantic tokens, defined once, mapped to **light + dark**. One accent, reserved for the single primary action per surface. State is never color-only (icon + label + color). Contrast guaranteed per role (body ≥ 4.5:1, large ≥ 3:1) — DR-08…DR-10.

### 2.2 Canvas & elevation (LOCKED — dark-first, live truth in `src/design-system/colors.ts`)
- Feed canvas: **`#000000`** pure black (locked per DESIGN.md + AGENTS.md).
- Elevation ramp (dark): canvas `#000000` → surface `#111318` → surface-2 `#18191F` → surface-3 `#1E1F26` → elevated `#1F2128`.
- Light theme: deferred to a follow-up (dark-first for the first review slice). Tokens are structured so a light ramp can be added without renaming.

### 2.3 Accent (LOCKED)
- **Accent = `#E8491D` (deep vermillion).** Warm, energetic, promotion-framed, high contrast on dark, clearly distinct from legacy `#FF6A00` and from the AI-purple/blue family.
- **Accessible CTA ramp (contrast-verified):**
  - `accent #E8491D` — brand/interactive (icons, selected states, large display text). **3.89:1** vs white → valid for 3:1 UI components + large text only.
  - `accent.cta #C93E17` — filled primary-button background. **5.02:1** vs white → passes WCAG AA for body-text labels.
  - `accent.press #B23511` — pressed state. **6.16:1** vs white.
  - `accent-soft rgba(232,73,29,0.16)` — tinted surfaces; `accent-ink #FFFFFF`.
- **One-accent rule:** the same vermillion hue is used for the primary CTA *and* active like/save states (no second warm color). Rejected candidates: legacy orange (inheritance, not merit), saffron (reads as warning / too close to legacy), rose (collides with like-pink convention).
- **Resolved (was TODO):** filled CTA uses `accent.cta #C93E17` so a 15px/600 white label clears 4.5:1. The brighter `#E8491D` is reserved for non-body-text accents.

### 2.4 Semantic role table (LOCKED — dark values)
| Role | Purpose | Dark | Light |
|------|---------|------|-------|
| `surface.canvas` | Feed/app background | `#000000` | deferred |
| `surface.base` | Cards, sheets | `#111318` | deferred |
| `surface.raised` | Elevated/overlay | `#18191F` / `#1E1F26` / `#1F2128` | deferred |
| `text.primary` | Headlines, body | `#F4F5F7` | deferred |
| `text.secondary` | Captions, metadata | `rgba(244,245,247,.72)` | deferred |
| `text.tertiary` | De-emphasized | `rgba(244,245,247,.46)` | deferred |
| `text.onAccent` | Label on accent | `#FFFFFF` | deferred |
| `accent` | Brand/interactive (icons, large text) | `#E8491D` | deferred |
| `accent.cta` | Filled primary-button bg (AA label) | `#C93E17` | deferred |
| `accent.press` | Active/pressed | `#B23511` | deferred |
| `success` | Positive state (+icon) | `#30A46C` | deferred |
| `danger` | Destructive/error (+icon) | `#E5484D` | deferred |
| `overlay.scrim` | Video scrim | gradient, see §5 | deferred |
| `border.subtle` | Hairlines/dividers | `rgba(255,255,255,.08)` | deferred |

---

## 3. Typography

### 3.1 Strategy (locked, live truth in `src/design-system/typography.ts` + `src/app/layout.tsx`)
**Bricolage Grotesque** for display (`var(--font-display)`, `axes: ["opsz","wdth"]`) and **Instrument Sans** for running text (`var(--font-body)`), both via `next/font/google` with `display:swap`. System stack is fallback only; hierarchy + the two voices carry the prototype feel. Font invariant: `next/font/google` import + `html className` carrying both `displayFont.variable` and `bodyFont.variable` + `typography.fontFamily.sans[0]==var(--font-body)` + `typography.fontFamily.display[0]==var(--font-display)`.

### 3.2 Stack (LOCKED)
Body: `var(--font-body), ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Helvetica Neue", Arial, sans-serif`; display: `var(--font-display)` ahead of the same fallback chain. Indic fallbacks (`Noto Sans`, `Noto Sans Devanagari`) included for vernacular rendering. Live scale in `typography.ts`: micro 12/label 13/caption 14/body 15/headline 16/title 18/display 24/displayLg 28.

### 3.3 Scale (LOCKED)
| Token | Use | Size/Line | Weight |
|-------|-----|-----------|--------|
| `display` | Hero/splash moments | 26 / 1.15 | 700 |
| `headline` | Section/sheet titles | 20 / 1.25 | 700 |
| `title` | Card titles | 17 / 1.3 | 600 |
| `body` | Default reading | 15 / 1.5 | 400 |
| `caption` | Metadata, timestamps | 12 / 1.45 | 400–600 |
| `price` | Pricing/numerals | body size, `tabular-nums` | 600–700 |

- Indic: rely on system/Noto line-heights (do not force tight leading on Devanagari); `TODO(type):` verify Devanagari conjuncts aren't clipped at 1.3–1.5 leading.

---

## 4. Spacing, radius, safe areas

- **Spacing scale:** `TODO(space):` lock a 4px-base ramp (e.g. 4/8/12/16/24/32/48).
- **Radius:** ONE scale (shape-consistency lock). `TODO(space):` e.g. buttons/cards/inputs share a value; pill reserved for chips/avatars/toggles. Document the rule.
- **Safe areas:** bottom nav respects `env(safe-area-inset-bottom)`; feed respects notch/inset top. `TODO(space):` token-ize.

---

## 5. Elevation & overlays

- Surface layering via the color elevation ramp (§2.2), not heavy shadows.
- **Video scrim:** legible gradient over video for overlaid text; must keep text ≥ 4.5:1 (DR-08) and never reduce content clarity (Principle 3). `TODO(elev):` spec scrim stops.
- **Frosted overlay:** allowed **only over video**, only where legibility holds; solid fallback under `prefers-reduced-transparency`. Not on solid surfaces.

---

## 6. Motion

- **Motivated only:** hierarchy, feedback, state transition, storytelling. Transform + opacity only. No `window.addEventListener('scroll')`.
- Honor `prefers-reduced-motion` → degrade to static/instant (DR-13).
- `TODO(motion):` lock easing curve(s) + duration tokens (fast/micro, base, slow/sheet); map each to reduced-motion behavior.

---

## 7. Components (spec list — build to these)

Each gets a full spec (anatomy, tokens used, states, do/don't) as it is built:

- [ ] **Button** — primary (accent, single per surface), secondary, ghost; ≥44pt; no wrapped labels; pressed feedback.
- [ ] **Card** — product / creator; front-loaded (price/name/handle first); no clutter.
- [ ] **Sheet** — bottom, drag affordance, safe-area aware.
- [ ] **Input** — label above, helper optional, inline multi-cue error below that preserves input; no placeholder-as-label (DR-03).
- [ ] **States** — loading skeleton matching final layout (DR-11); composed empty states; clear error states.
- [ ] **Action rail** — like/comment/share/save; ≥44pt targets, spaced for one-handed use (DR-07).
- [ ] **Product dock** — product info overlay/panel; clarity-first (Principle 3).
- [ ] **Tab bar** — 4–5 primary destinations, persistent, safe-area aware (DR-04).
- [ ] **Social proof** — show only when counts help; hide weak counts; qualitative fallback (DR-06).

---

## 8. Accessibility & performance budgets (acceptance criteria)

DR-01…DR-14 from `PHASE1-WEB-RESEARCH.md` are the acceptance bar. Summary:

- Contrast: body ≥ 4.5:1, large ≥ 3:1, both themes (DR-08).
- Targets ≥ 44×44pt, spaced; no visible-but-untappable (DR-07).
- CLS ≤ 0.1; skeletons match layout (DR-11).
- LCP ≤ 2.5s; first video frame/poster prioritized, never lazy-loaded (DR-12).
- `prefers-reduced-motion` honored (DR-13).
- One primary action per surface; role-based color; state never color-only (DR-01, DR-09, DR-10).

---

## 9. Anti-slop guardrails (review checklist)

- [ ] No AI-purple/blue neon glows; no oversaturated accents; no gradient-text headers.
- [ ] No pure `#ffffff` for surfaces (canvas is locked pure `#000000` per DESIGN.md; surfaces use the charcoal ramp).
- [ ] No placeholder-as-label; no visible-but-untappable; no wrapped primary-CTA labels.
- [ ] No generic glassmorphism on solid surfaces.
- [ ] No infinite-loop micro-animations on informational content; no scroll-listener jank.
- [ ] One accent per surface; one radius scale; one theme per surface.
- [ ] No fake data / fake counts / fake-precise numbers.

---

## 10. Governance

- **Add/change tokens here first**, then reference in components. No raw values in components.
- Every token change records: rationale + which DR/principle it serves.
- Review against §8 budgets and §9 guardrails before merge.
- Legacy `DESIGN.md` / `src/design-system/*` are read-only; do not import their tokens into new components.

---

## 11. Build order (suggested)

1. Lock color (§2): charcoal + elevation ramp + accent selection.
2. Lock type scale + spacing/radius (§3–4).
3. Wire tokens into Tailwind config / CSS variables (single theme strategy).
4. Build primitives: Button → Input → Card → States → Sheet.
5. Build feed surfaces: Action rail → Product dock → Tab bar.
6. Rebuild pages against primitives; verify §8 budgets per page.
