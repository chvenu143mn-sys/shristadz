# Getnayi — Product Context

## What it is
Video-first social commerce. Short-form vertical video feed where creators review, demo, and tutorial products. Users discover products through video and tap through to external stores (Amazon, Flipkart, brand sites). No in-app checkout, no cart.

## Market
India, mobile-first. Rupee pricing (₹). Many users on mid-range Android devices with variable connectivity. Not all users are TikTok natives (post-ban), so the UI must be self-explanatory.

## Modes
- **Feed/Discovery**: Experience — user is inside the content. Immersive, full-bleed, minimal chrome.
- **Profile/Settings/Upload**: Operate — user completes a task. Scannable, efficient, clear.
- **Admin Panel**: Operate — internal tool for moderation, analytics, configuration. Dense, functional, keyboard-friendly.

## Surfaces
1. **Consumer mobile app** (Next.js PWA) — 30 screens
2. **Admin panel** (same app, /admin route group) — 25 screens
3. **Design system documentation** — 15 pages

## Design authority
DESIGN.md (locked) + `src/design-system/` tokens. Pure black `#000` canvas, solid charcoal surfaces, system fonts, one orange `#FF6A00` accent on primary CTAs only, like pink `#FE2C55`, verified neutral gray `#D7D9DE` (no blue anywhere), rmd radii, custom illustration family for state surfaces. Frosted glass on video overlays only. No glassmorphism on solid bg, no uppercase labels, no colored CTAs on product cards. Every UI change runs through the `design-taste-frontend` skill first.

## Admin panel design
Admin uses the same tokens but in Operate mode: solid #000 bg, white text, dense tables, sidebar navigation, no glassmorphism, no decorative elements. Function over form. Admin carries its OWN accent token — lime `#9FFF00` in `apps/admin/src/design-system/colors.ts` — for primary actions and active states (z-tokens synced with the main app in S1; full admin palette alignment is deferred past S1).

## Revenue model
Brand fees, affiliate commissions (future). Free for users.

## Key differentiator
Discovery medium, not marketplace. Product tags link externally. Trust signals (ratings, delivery info) matter more than entertainment polish.
