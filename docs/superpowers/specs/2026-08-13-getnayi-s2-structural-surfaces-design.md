# Getnayi Premium Redesign — S2 Structural Surfaces Design

**Date:** 2026-08-13
**Status:** Approved (direction); pending final read-through
**Phase:** S2 — Structural surfaces (navigation, sheets/Carousel/product rail, skeletons, auth, upload)
**Consumes:** S1 tokens/primitives (`src/design-system/`, `src/components/ui/`) — do not reopen S1 decisions.

---

## 0. Governing rules (inherited from S1, binding)

1. **UI/UX only.** No backend, API, Supabase, Bunny, feed logic, product gating, or security changes.
2. **Feed V2 architecture is behaviorally frozen.** `FeedController`, `FeedDataSource`, `FeedUI`, `VideoPlayer`, `ActiveVideoController`, sheet plumbing are NOT restructured. Feed changes limited to approved surface work (product rail + skeleton) in this spec.
3. **One product, one design language.** Shared tokens + `src/components/ui/` primitives only. Component-reuse rule enforced: search `src/components/ui/` before creating anything.
4. **Orange = strategic interaction/commerce accent only** (§2.1 S1 governance). Not decoration, not focus rings, not progress dots, not checklists.
5. **Verified is neutral** `#D7D9DE`. Green = success state only.
6. **Hybrid materials.** Solid charcoal = structure; translucent glass ONLY over media (`glassFill` `rgba(255,255,255,0.12)` + `blur(20px)`).
7. **System fonts only.** No web fonts.
8. **No random features.** Preserve flows; no new pages/Live/menus/categories.
9. **Admin excluded.** `apps/admin` untouched (lime `#9FFF00` token-port stays in S3).

---

## 1. Scope of THIS spec (S2)

S2 delivers structural surfaces on top of S1's foundation, in two phases (Approach A):

- **S2-Foundation:** shared primitives — `TopBar`/`PageHeader`, `Carousel`, hardened `Sheet`, skeleton presets in `Skeleton`.
- **S2-Adoption:** swap ~10 hand-rolled headers → TopBar; upgrade ProductDock → multi-product rail; wire skeleton presets per S2 surface; auth pages (illustration-led shell); upload page (illustration empty state + token pass).

**In scope:**
- Navigation: `TopBar`/`PageHeader` primitive + adoption across main + auth pages.
- `Carousel` primitive (deferred from S1) + multi-product rail upgrading `ProductDock`.
- `Sheet` harden + token audit (no new sheet types).
- Skeleton per-surface presets + adoption on S2 surfaces.
- Auth UI (login, signup, onboarding, forgot, reset) with DiscoveryPath brand moment.
- Upload UI (illustration empty state, token pass).

**Out of scope (later phases):**
- S3 Pages: Feed polish, Discovery, Product, Profile, Search, remaining pages, **Admin token-port**, full empty/error/loading adoption per page, responsive + a11y + visual-regression QA sweep.
- Any layout/flow change not specified here.

---

## 2. Navigation: TopBar / PageHeader primitive

New `src/components/ui/TopBar.tsx`. Replaces ~10 hand-rolled headers (main: discover, search, profile, settings, activity, notifications, saved, video page; auth: signup, onboarding, forgot, reset). BottomNav stays as-is (S1 shipped).

**Anatomy:** fixed 3-slot row — `[back] [title] [actions]`.

| Slot | Spec |
|---|---|
| Back | 44×44 IconButton, chevron-left 24px / 2px stroke, `ink`; hidden on entry pages (login, feed, discover). Never disabled. |
| Title | single line, `title` 17px / 600, `-0.2px` tracking, `ink`, truncates with ellipsis (trailing). Max 1 line. |
| Actions | max 2; icon 44×44 IconButton OR text 15px / 600 `ink`; loading → 20px neutral spinner replacing the action. |

**Metrics:** bar height 56px; horizontal padding `max(4px, env(safe-area-inset-*))`; top padding `env(safe-area-inset-top)`; slot gap 4px; sticky top-0; `z-header` (30).

**Material:** background `bg` `#000000` opaque; bottom border 1px `line`; when scrolled → `lineStrong`; no blur, no orange, no chips/avatars in the bar.

**Variants (prop-driven, one component):**
- `title` — plain title (settings, activity).
- `title+actions` — right slot (notifications: mark-all-read; profile: share/ellipsis).
- `search` — 36px `surface2` input, radius `rsm`, placeholder `ink3`, search-16 icon left, clear button; no bottom border (blends into search page).

**Back navigation target:** `router.back()` with fallback to route-specific default (`settings → /profile`, `signup → /login`).

---

## 3. Auth pages (login / signup / onboarding / forgot-password / reset-password)

New `src/components/auth/AuthShell.tsx` — anchored-top layout, keyboard-safe (never centered-vertically):

| Zone | Spec |
|---|---|
| Top safe | `env(safe-area-inset-top)` + 24px; back button present on signup/onboarding/forgot; hidden on login; reset-password shows wordmark, back disabled. |
| Brand zone | 240px fixed — DiscoveryPath illustration (`auth/` variant): 1.5px `accent` S-curve (~60% width), parallel faint secondary line `surface3`, filled 10px travel-dot `accent`. Static on login/signup/forgot/reset. |
| Headline zone | ~88px: eyebrow (micro uppercase `ink3`) + H1 `displayLg` (max 2 lines) + subhead `body` `ink2`. |
| Form zone | 16px gap between fields; existing token-clean Field pattern (surface fill, `rsm`, leading icon, error `like` pink, helper `ink3`). Focus border `lineStrong` (NOT orange). |
| Social zone | ~104px: divider "OR" (1px `line` both sides), Google button (surface fill, `line` border, 52px, Google SVG brand colors kept), guest/skip link `ink2`. |
| Footer | ~56px: "No account? Sign up" swap link, `ink2`. |
| Bottom safe | `env(safe-area-inset-bottom)` + 32px; gutter 24px horizontal. |

**CTAs:** single orange `Button primary` per surface (login / sign up / continue / send link / save password), 56px full-width, pressed `#E65F00` + scale 0.98, loading spinner while submitting. One CTA per surface, per S1 rule.

**Onboarding (progressive, only animated variant):** travel-dot advances along the path per step (dot position = step/4), no redraw animation — position transition only. 4 steps:
1. **Username + avatar** — 96px avatar circle, dashed `lineStrong` upload ring, username Field.
2. **Interests** — chip grid (pill, multi-select; selected `accentSoft` fill + `accent` text).
3. **Profile cards** — 3× 56px ListRows (cover/video/avatar) toggled via Switch.
4. **Done** — full-size DiscoveryPath illustration + "Enter Getnayi" orange CTA.

Progress dots (4, 8px circles) — neutral `surface3` → `ink` active (NOT orange).

**Errors:** inline field errors on blur (existing pattern); form-level error banner (surface fill, `error` border, `error` text, auto-dismiss on typing); network error → toast. Reset-password: checklists (`ink2` → `ink` as met, green only for full success state) — NOT orange.

**Illustrations used:** `src/components/illustrations/DiscoveryPath.tsx` gains an `auth/` orientation variant (path angle tuned to portrait form); static on non-onboarding pages; no looping animation.

---

## 4. Skeleton presets (extend `Skeleton.tsx`)

**System:** base block `surface2` `#18191F`; shimmer highlight `#20242B`; L→R sweep 1500ms linear; gradient `linear-gradient(90deg, #18191F 0%, #18191F 40%, #20242B 50%, #18191F 60%, #18191F 100%)` with 200% background-size. Radii: cards `rmd`, lines pill, avatars full. `prefers-reduced-motion` → static `#18191F`, no keyframes (gate keyframes behind `no-preference`).

**Presets (named exports, composed of small `SkeletonBlock` primitives):**

| Preset | Composition |
|---|---|
| `feed` | full-bleed 100dvh block; overlay: 48px avatar circle (left 16 / bottom 120), username 120×14, 2 caption lines, music pill 140×28; right action rail column (4× 44px circles + count lines, right 12 / bottom 140); product chip pill; 3px progress bar top. |
| `discover` | 2-col grid, 6× 260px cards: image 160px, price line, 2 name lines, avatar+name row, like pill; diagonal stagger. |
| `saved` | 2-col grid, 6× 220px cards: image 140px, 2 lines, avatar row; same stagger. |
| `search` | 8× 72px rows: 48px thumbnail, title 60%, subtitle 40% lines, trailing 64×28 pill; row-stagger sweep. |
| `activity` | 8× 64px rows: 40px thumbnail, title+subtitle lines, trailing square 40×40. |
| `profile` | centered 80px avatar, name 140×16, handle 100×12, bio 3 lines; 3× stat blocks; 64×32 edit CTA; 3×3 grid (cards 120px image + 2 lines). |
| `settings` | 3 grouped containers (surface fill, `rsm`): 4-5 rows of 56px (40px icon square, label 40%, chevron 16×16); group stagger 400ms. |

**Adoption on S2 surfaces:** feed, discover, search, profile, activity, saved, settings, notifications, upload (preview card + fields), video page (creator dock + caption). Replace hand-rolled `animate-pulse` divs on those pages only.

---

## 5. Upload page

Keep the existing token-clean structure; taste pass:

- **Video empty state:** dashed picker card becomes illustration-led — `upload/` DiscoveryPath variant (small, 120px, path curling toward a dot) + "Choose your video" `headline` + MP4/MOV hint `ink2`; card itself remains the tap target (56px touch area).
- **Section rhythm:** micro uppercase eyebrows (`ink3`) + 1px `line` dividers between Video / Caption / Product / Category / Disclosure / Audience. Keep existing order.
- **Preview:** unchanged (9:16, 220px, frosted play button over media, duration chip). "Replace" / "Add cover" pill buttons stay.
- **Product section:** keep single-product link row (title + url + price, edit → Sheet). Multi-product editing stays S3.
- **Publish:** single orange full-width CTA above bottom safe area; error `like` pink above it. `ProductSheet` (title/url/price) keeps Save/Add orange + Remove `like` text link.
- **Audience:** 2 cards (Public / Followers) — existing pattern, token-pass only.

---

## 6. Carousel primitive + product rail

### 6.1 `src/components/ui/Carousel.tsx`

Native horizontal scroll + CSS `scroll-snap` (mandatory snap per item; momentum preserved; no JS scroll animation so reduced-motion needs nothing extra):
- Container padding: left/right 16px (`p-4`), snap-start children; partial next-card peek ~24px.
- Right-edge fade mask: gradient overlay on the rail's right edge (`from-transparent to-black/40`, `z-chrome`).
- Keyboard: ArrowLeft/ArrowRight scrolls one card (`scrollBy`, respects reduced-motion by skipping smooth behavior).
- ARIA: `role="list"` + `aria-label`; items `role="listitem"`.
- Tokens only; no per-page widths.

### 6.2 Product rail (upgrades `ProductDock`)

Replaces single-product dock with a horizontal rail of frosted cards, rendered from `video.products[]` (FeedUI currently uses `products[0]` only — now maps all):

| Prop | Spec |
|---|---|
| Card | 200×64px frosted: `glassFill` `rgba(255,255,255,0.12)` + `blur(20px)` + `glassBorder` 1px; radius `rmd`; 40px rounded thumb (`rsm`), title `caption` truncate 1 line `ink`, ₹price `label` 600 `ink`; tap → existing auth-gated flow. |
| Placement | bottom 140px (existing dock position, verified clear of caption dock and action rail), full width, `z-chrome` (20); above BottomNav viewport. |
| Auth gate (unchanged) | signed-out → `/login?redirect=/feed?product=<url>`; signed-in → `window.open(url, '_blank', 'noopener')`. |
| Edge | right fade mask; first card flush with 16px gutter. |
| Empty | if `products[]` empty → render nothing (current behavior). |

Sheet (product details) opens on the same tap as today (Sheet bucket hardens the presentation only).

---

## 7. Sheet harden (shared `Sheet.tsx`)

Token + behavior audit, no new sheet types:
- Handle: 40×4px `surface3` pill, centered, top 8px.
- Radius `rlg` top corners; shadow `sheet` token; background `surface`.
- Animation: existing `sheet`/`sheetOut` durations; translateY from 100%; `prefers-reduced-motion` → fade-only.
- Safe area: bottom `env(safe-area-inset-bottom)`; drag-to-dismiss + backdrop tap + close button (44×44) all present.
- z-index `sheet` (50) — resolves any ContentSheet-vs-BottomNav peer conflict (sheets ≥ 50).
- Focus trap + `aria-modal` (verify; Radix already provides).

---

## 8. What S2 must NOT do

- ❌ No Feed architecture/behavior changes (frozen) — product rail is surface-only.
- ❌ No new pages, no new features, no Live/categories/menus.
- ❌ No backend/API/Supabase/Bunny/auth-logic/security changes.
- ❌ No orange on focus rings, progress dots, checklists, or decorative elements.
- ❌ No translucent fills on chrome (glass = over media only).
- ❌ No admin app changes (lime port stays S3).
- ❌ No new sheet types; no Carousel on non-feed surfaces (S3 may adopt).

---

## 9. Acceptance criteria for S2

- [ ] `TopBar` exists with title/back/actions/search variants; all listed pages consume it; no hand-rolled headers remain on main + auth pages.
- [ ] AuthShell + onboarding 4-step flow: brand zone, 240px illustration, single orange CTA, neutral progress dots, error patterns as specced.
- [ ] Skeleton presets exist; S2 surfaces use them (no `animate-pulse` hand-rolls there).
- [ ] Product rail renders `video.products[]` (multi-product feed posts show >1 card), frosted per glass tokens, auth-gated tap preserved.
- [ ] `Carousel` primitive exists, snap + peek + fade + keyboard + reduced-motion honored; not used outside feed.
- [ ] Sheet hardened: handle, safe-area, z-50, drag/backdrop/close; no regressions on ProductSheet/upload sheet.
- [ ] Upload page: illustration-led empty state; token pass clean.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` pass (OneDrive-safe temp build); admin app still typechecks.
- [ ] Vitest green (existing 56 + new: TopBar variants, Carousel snap/a11y, skeleton presets render, product rail mapping).
- [ ] Browser spot-check of every touched surface; visual QA incl. light-mode emulation + reduced-motion; no regression in sign-in/upload flows.
- [ ] Gate before S3: no legacy headers, no orange misuse, no glass-on-chrome.

---

## 10. Out-of-scope tracking (for S3)

- **S3:** Feed polish, Discovery, Product, Profile, Search, Notifications, Settings, remaining pages, **Admin token-port (lime `#9FFF00`, success/warning tokens)**, full empty/error/loading adoption per page, responsive + a11y + visual-regression QA sweep, Carousel adoption beyond feed, multi-product editing on upload.

*(Plan note: S2 is structural surfaces only. S3 gets its own spec after S2 lands, per the approved S1→S2→S3 decomposition.)*
