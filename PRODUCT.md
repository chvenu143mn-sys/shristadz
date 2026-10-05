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
2. **Admin panel** (standalone `apps/admin/` Next.js app → admin.getnayi.com; main-app `/admin*` only 307-redirects when `NEXT_PUBLIC_ADMIN_URL` is set) — 25 screens
3. **Design system documentation** — 15 pages

## Design authority
DESIGN.md (locked) + `src/design-system/` tokens. Pure black #000, Geist Sans, vermillion accent ramp (#E8491D accent / #C93E17 filled CTA) on the single primary action per surface, like #FE2C55, verified neutral grey #D7D9DE. No blue anywhere. Frosted glass on video overlays only. No glassmorphism on solid bg, no uppercase labels, no colored CTAs on product cards.

## Admin panel design
Admin uses the same tokens but in Operate mode: solid #000 bg, white text, dense tables, sidebar navigation, no glassmorphism, no decorative elements. Function over form. Vermillion for primary actions and active states.

## Revenue model
Brand fees, affiliate commissions (future). Free for users.

## Key differentiator
Discovery medium, not marketplace. Product tags link externally. Trust signals (ratings, delivery info) matter more than entertainment polish.
