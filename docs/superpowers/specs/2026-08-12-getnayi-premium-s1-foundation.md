# Getnayi Premium Redesign — S1 Foundation Design

**Date:** 2026-08-12
**Status:** Approved (direction); pending final read-through
**Phase:** S1 — Foundation (design tokens + typography + icons + shared primitives)
**Supersedes accent of:** 2026-08-10 feed-v2 / discovery specs (those stay valid for layout; only the color/material direction is upgraded here)

---

## 0. Governing rules (binding, do not reopen during S1–S3)

These were locked in review. They override conflicting impulses in earlier docs and must be enforced in every task.

1. **UI/UX redesign only.** No backend, API, Supabase RLS/auth, feed logic, Bunny playback/upload, product gating, or security changes.
2. **Feed V2 architecture is behaviorally frozen.** `FeedController`, `FeedDataSource`, `FeedUI`, `VideoPlayer`, `ActiveVideoController`, and the sheet plumbing are NOT restructured. Feed changes are limited to token retint + the approved light polish (S3 page task), not foundation work.
3. **One product, one design language.** Every feature consumes the shared tokens and primitives in `src/design-system/` and `src/components/ui/`. No page-specific design systems, no per-page bespoke buttons/inputs/cards.
4. **Orange is a strategic interaction/commerce accent, not decoration.** Use `#FF6A00` primarily where the user is discovering, selecting, acting, or shopping (primary CTA, active tab/state, selected filter, "SHOP NOW"). Do NOT scatter orange to make the UI colorful.
5. **Verified is neutral, never green.** Verified badges use `#D7D9DE`. Green `#22C55E` means successful/positive state only.
6. **Hybrid materials.** Solid charcoal = application structure (nav, sheets, cards, panels). Translucency = controls floating over media only. Do not make the whole app glass.
7. **System fonts only.** No web fonts (AGENTS.md). One family stack `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif`.
8. **No random features.** Preserve everything that works; add no new Live/menus/categories/decor.

---

## 1. Scope of THIS spec (S1 only)

S1 delivers the shared foundation and the component primitives every later phase consumes. **S1 does not redesign any page.** After S1, the app should look materially consistent (correct colors, one component set) with zero user-facing layout/flow changes.

**In scope (S1):**
- New color/material/spacing/typography/radius/motion/z-index tokens (orange direction).
- Shared `src/components/ui/` primitives and their adoption-defined API.
- Custom illustration registry + state primitives wired to consume illustrations.
- Removal of the duplicate/orphan components and dead code identified in the audit.
- Codify z-index scale.

**Out of scope (later phases):**
- S2 Structural surfaces (navigation, sheets/modals refinement, Product Dock/Carousel, skeletons, auth, upload).
- S3 Pages (Feed polish, Discovery, Product, Profile, Search, remaining pages, Admin token-port task).
- Any page layout/visual-hierarchy redesign.
- Any change visible on screen beyond color/material normalization and component consolidation. (A page may *look* slightly different because a stray indigo/duplicate is fixed — that's intended.)

---

## 2. Design tokens (single source of truth)

All tokens live in `src/design-system/` and are wired into `tailwind.config.ts`, replacing the current indigo/translucent values. Existing Tailwind utility names are preserved where possible to keep the migration token-level.

### 2.1 Color tokens (`src/design-system/colors.ts`)

Semantic names are the contract; hex values are their definitions.

**Naming note (`accent`, not `brand`):** the existing `Button.primary` + `accentSoft` chips/filters already use `accent` to mean "the interactive/commerce accent". To keep the migration token-level (one definition change, all `bg-accent`/`text-accent`/`border-accent` usages upgrade automatically) AND avoid a brand-vs-semantic collision with Getnayi's domain term "Brand" (a seller with profile + products), the accent keeps the name **`accent`**. `brand` would have been ambiguous here. Only the values change; governance below keeps it strategic.

| Token | Value | Use |
|---|---|---|
| `bg` (canvas) | `#000000` | app background (pure black for video contrast) |
| `surface` | `#111318` | cards, nav, sheets, structural surfaces (was translucent white/06) |
| `surface2` | `#18191F` | nested/elevated cards, hover surfaces, selected fills (existing Tailwind key `surface-2`; was white/10) |
| `surface3` | `#20242B` | strongest structural surface / pressed states (new; was white/12) |
| `ink` | `#FFFFFF` | primary text |
| `ink2` | `#A7ABB3` | secondary text / metadata (solid grey on charcoal) |
| `ink3` | `#6F747D` | muted text / timestamps / hints |
| `line` | `rgba(255,255,255,0.06)` | 1px borders (subtle) |
| `lineStrong` | `rgba(255,255,255,0.10)` | emphasized borders |
| `accent` | `#FF6A00` | **primary accent** — discovery/action/commerce/CTA/active |
| `accentHover` | `#FF7A1A` | hover on accent |
| `accentInk` | `#000000` | text on accent buttons (was #FFFFFF / indigo) |
| `accentSoft` | `rgba(255,106,0,0.14)` | accent-tinted fill (selected chips, soft highlights — re-derived from orange) |
| `like` | `#FF2D55` | like/favorite only |
| `success` | `#22C55E` | successful/positive state only (NOT verified) |
| `error` | `#EF4444` | errors / destructive only |
| `verified` | `#D7D9DE` | verified badge (neutral, no green) |
| `scrimVideo` | `rgba(0,0,0,0.55)` | on-video bottom scrim (over-media) |
| `glassFill` | `rgba(255,255,255,0.12)` | on-video glass fill (over-media only) |
| `glassBorder` | `rgba(255,255,255,0.15)` | on-video glass border (over-media only) |

**Orange-governance constraint:** `accent`/`accentHover`/`accentInk`/`accentSoft` may ONLY be applied to interaction or commerce moments (primary buttons, active tab/selected state, focused primary CTA, "SHOP NOW", active icon, selected filter, follow). They must NOT be used as general decoration, backgrounds of large surfaces, or for visual interest.

**Over-media split text ramp (unchanged behavior, now explicit):** over live video, text uses white-alpha with drop-shadow for legibility — `rgba(255,255,255,1)` / `0.70` / `0.48` with `text-shadow: 0 1px 3px rgba(0,0,0,0.7)`. On charcoal structure, text uses the solid greys above (`ink`/`ink2`/`ink3`). The Tailwind `ink-*` utilities resolve to the solid greys; on-video chrome continues using explicit `text-white/N` + shadow utilities.

**Removed (values):** legacy indigo `#5B5FE6`, indigo-derived `accentSoft` `rgba(91,95,230,.14)`, and any purple/indigo/teal/cyan/decorative color. The `accent`/`accentInk`/`accentSoft` utility names are kept — only their underlying values change. Google-brand SVG colors in auth remain (third-party brand requirement, not UI color).

### 2.2 Typography (`src/design-system/typography.ts`)

One system-ui stack. **Keep the existing scale (already consumed across the app); extend, don't break.** Existing tokens retain their current values so nothing reflows; additions are new keys only.

| Token | Size / LH / Weight | Status | Use |
|---|---|---|---|
| `display` | 24px / 1.2 / 700 | keep | page hero titles |
| `displayLg` | 28px / 1.15 / 700 | **add** | larger hero / emphasised display |
| `title` | 17px / 1.2 / 700 | keep | section titles |
| `headline` | 15px / 1.35 / 700 | keep | item headings, creator/product names |
| `body` | 14px / 1.45 / 500 | keep | default body |
| `label` | 13px / 1.45 / 600 | keep | buttons, labels |
| `caption` | 13px / 1.45 / 500 | keep | metadata |
| `micro` | 12px / 1.45 / 600 | keep | micro labels, counts |

No arbitrary `text-[Npx]` in components (the few found — BottomNav `10px`, admin `15px` — get mapped to the nearest token; BottomNav tab label becomes an explicit compact variant if `micro` 12px reads too large). No uppercase-as-decoration. Numeric counts/prices use `tabular-nums`.

### 2.3 Spacing (`src/design-system/spacing.ts`)

Scale: `0,4,8,12,16,20,24,32,40,48,64`. Wire into Tailwind `spacing` so utilities `p-*, m-*, gap-*` map to this scale. Replace arbitrary structural margins with scale values. Safe-area `calc(...env(safe-area-inset-*))` patterns are preserved (device chrome, not spacing abuse).

### 2.4 Radius

| Token | Value | Use |
|---|---|---|
| `rsm` | `8px` | inputs, small controls, thumbnails |
| `rmd` | `12px` | buttons, cards, chips |
| `rlg` | `16px` | sheets, major cards, product surfaces |
| `full` | `9999px` | avatars, pills |

No per-page bespoke radii; the single stray `rounded-[4px]` is normalized to `rsm`.

### 2.5 Shadows

Restrained. Keep `sheet: 0 8px 24px rgba(0,0,0,0.45)` for sheets/elevated overlays. No decorative stacked shadows on solid surfaces.

### 2.6 Motion

Keep existing easings/durations (already premium and subtle): `calm cubic-bezier(0.2,0.8,0.2,1)`, `spring cubic-bezier(0.32,0.72,0,1)`; durations `micro 90ms`, `state 150ms`, `sheet 300ms`, `sheetOut 200ms`. Add no new easings in S1. All animations respect `prefers-reduced-motion` (already in globals). Motion reserved for purposeful feedback (sheets, like/save, sheet transitions); no gratuitous parallax.

### 2.7 z-index (codify existing informal scale)

| Token | Value | Layer |
|---|---|---|
| `base` | 0 | content |
| `overlay` | 10 | in-video center overlays |
| `chrome` | 20 | feed chrome over video (rail, docks) |
| `header` | 30 | sticky page headers, floating tabs |
| `nav` | 40 | BottomNav, dropdown backdrops |
| `sheet` | 50 | sheets / modals / menus |
| `toast` | 60 | toasts |
| `critical` | 100 | offline veil, fatal overlays |

Replace arbitrary `z-[60]`/`z-[100]` with tokens. Resolve the ContentSheet (z-40) vs BottomNav (z-40) peer conflict: sheets must be ≥ `sheet`(50) so they always sit above nav.

---

## 3. Shared UI primitives (`src/components/ui/`)

Build/rebuild these to consume the tokens above. These are the ONLY button/card/sheet/etc. implementations the app may use going forward.

| Primitive | Status | Notes |
|---|---|---|
| `Button` | upgrade | variants `primary`(brand bg, brandInk text), `secondary`(surfaceElevated, line border, ink text), `ghost`(transparent, brand active), `destructive`(error), `icon` handling; sizes sm/md/lg; `fullWidth`; loading + disabled states; primary radius `rmd`. Replaces all hand-rolled buttons. |
| `IconButton` | upgrade + adopt | circular, 44px min target, 20–24px Lucide icon, ghost/on-media variants; replaces ~8 hand-rolled back/close buttons. |
| `Input` | **create** | text/email/password/search; label, error, leading/trailing icon, show/hide password; consistent focus ring (brand). Used by auth/search/settings/comment. |
| `Textarea` | **create** | same system as Input. |
| `SearchBar` | **create** | Input-based with search icon + clear; consumed by Discover + Search results. |
| `Select` / `Switch` / `Checkbox` | **create** | replace hand-rolled toggles/radios (upload "Paid Partnership", settings rows). |
| `Avatar` | upgrade | keep Bunny `optimizedImageUrl` + `ring` prop. |
| `Badge` / `VerifiedBadge` | upgrade | VerifiedBadge → neutral `#D7D9DE` (token), single source. |
| `Chip` / `Tag` | **create** | category/filter chips, selected state uses `brandSoft`+`brand` text. |
| `Tabs` | **create** | generic tab primitive; resolves the two divergent FloatingTabs and ad-hoc profile/settings tab rows. |
| `Card` / `ProductCard` | **create** | surface/elevated, `rlg`, subtle border; video/product imagery primary. Replaces hand-laid product tiles. |
| `FollowButton` | **create** | the most-recopied pattern (5+ sites); active = brand, inactive = border. |
| `ListRow` / `SettingsRow` | **create** | icon+label+chevron/value row used across settings/activity. |
| `Sheet` / `BottomSheet` | keep + harden | single Radix-based bottom sheet; consistent handle/radius/shadow/animation/safe-area/close behavior. |
| `Carousel` | **defer to S2** | shared horizontal snap/momentum/partial-card scroller. Lives in S2 because it's a discovery *structural surface*, not a foundation primitive; S1 ships the tokens it will consume. |
| `Toast` | keep | recolor to tokens; keep. |
| `Skeleton` | extend | keep shimmer; add per-surface composition presets (done in S2). |
| `EmptyState`/`ErrorState`/`LoadingState`/`SuccessState`/`OfflineState` | **wire to illustrations** | currently orphaned; adopt everywhere in S3; registry below. |

**Component-reuse rule (enforced):** before creating any new component, search `src/components/ui/`. If an equivalent exists, reuse it; if visually inadequate, upgrade the shared one. No `ButtonA/ButtonB`, no per-page sheets.

---

## 4. Illustration system + state registry

**Motif (locked: A — discovery path).** One recurring abstract family: a thin 1.5px orange linework "path/curve" with a filled travel-dot and faint neutral secondary line, on charcoal. It reads as video progress + shopping journey, and animates (dot travels the trail) for loading. All empty/error/loading states across all sections use this family and the locked palettes — orange primary, `ink`/`ink2`/`ink3` neutrals; semantic colors only when the state is genuinely success/error.

**Registry:** `src/illustrations/` holds one parameterized SVG motif component + per-section variants (`feed/`, `discovery/`, `search/`, `profile/`, `product/`, `upload/`, `auth/`, `admin/`, `global/`). Illustrations are lazy-loaded and use currentColor/token fills (no scattered hex).

**State primitives** (`EmptyState`, `ErrorState`, `LoadingState`, `OfflineState`, `SuccessState`) accept `{ illustration, title, description, action }` and render the motif + tokens. S1 builds them + the registry; S3 adopts them per page.

---

## 5. Cleanup / de-duplication (S1 scope)

From the audit — remove or consolidate:
- Delete orphan icon set `src/components/icons/index.tsx` (Lucide is the one system).
- Resolve duplicate `Providers` (`src/components/providers.tsx` vs `src/providers/index.tsx` → keep one).
- Resolve duplicate `FloatingTabs` (`src/features/feed/FloatingTabs.tsx` vs `components/FloatingTabs.tsx`) via the new generic `Tabs` primitive (behavioral consolidation only; no layout change).
- Remove bespoke inline sheet in `upload/page.tsx` → consume shared `BottomSheet`.
- Canonicalize stray literals to tokens: `ActionRail.tsx` `#FE2C55` → `like`; `Badge.tsx` `#1DA1F2` SVGs → `verified` (now `#D7D9DE`).
- Map the ~50 `bg-white/N` overlays: keep white/N ONLY over media; chrome hover/active states consume `surfaceElevated`.
- Replace per-page hand-rolled empty/loading states with the new state primitives (adoption happens in S3; S1 ships the primitives).

Admin app: **untouched in S1** except recording the divergence; an explicit S3 "admin token-port" task ports `surface`, `accent→brand`, and maps stock `emerald-400`/`amber-400` to new `success`/`warning` tokens, and removes the dead shadcn Sheet block.

---

## 6. What S1 must NOT do

- ❌ No page redesign / layout / visual-hierarchy changes.
- ❌ No Feed behavior/architecture changes (frozen).
- ❌ No new features, no new pages, no Live/categories/menus.
- ❌ No API/Supabase/Bunny/auth/security changes.
- ❌ No decorative recoloring; orange only per §2.1 governance.

---

## 7. Acceptance criteria for S1

- [ ] `tailwind.config.ts` + `src/design-system/` carry the orange/charcoal/typography/spacing/radius/motion/z tokens above; no legacy indigo/teal/purple remains in the main app.
- [ ] `Button`, `IconButton`, `Input`, `Textarea`, `SearchBar`, `Chip`, `Tabs`, `Card/ProductCard`, `FollowButton`, `ListRow`, `Select`/`Switch`/`Checkbox` exist and consume tokens; Lucide-only icons. (`Carousel` deferred to S2.)
- [ ] VerifiedBadge renders `#D7D9DE`; green reserved for success.
- [ ] Illustration registry + state primitives exist with the discovery-path motif.
- [ ] Duplicate `Providers`, orphan icon set, duplicate `FloatingTabs`, bespoke upload sheet are resolved.
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` all pass (build via OneDrive-safe temp copy).
- [ ] No functional/behavioral regressions in Feed/Discovery/Search/Profile/Auth/Upload (verified by spot-check + existing e2e feed spec).
- [ ] Gate before S2: running app shows zero unintentional legacy indigo/teal/purple accents.

---

## 8. Out-of-scope tracking (for later phases)

- **S2:** navigation, sheet/Carousel/product-dock refinement, skeletons per surface, auth UI, upload UI.
- **S3:** Feed polish, Discovery, Product, Profile, Search, Notifications, Settings, remaining pages, **Admin token-port**, full empty/error/loading adoption per page, responsive + a11y + visual-regression QA, final visual QA against the user's reference image (that image was unreadable during design; verified visually post-build).

*(Plan note: this spec is intentionally foundation-only. S2 and S3 get their own specs after S1 lands, per the approved S1→S2→S3 decomposition.)*
