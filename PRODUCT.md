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
DESIGN.md (locked). Pure black #000, system fonts, indigo #6366F1 on primary actions only, like #FE2C55, verified #1DA1F2. Frosted glass on video overlays only. No glassmorphism on solid bg, no uppercase labels, no colored CTAs on product cards.

## Admin panel design
Admin uses the same tokens but in Operate mode: solid #000 bg, white text, dense tables, sidebar navigation, no glassmorphism, no decorative elements. Function over form. Indigo for primary actions and active states.

## Revenue model
Brand fees, affiliate commissions (future). Free for users.

## Key differentiator
Discovery medium, not marketplace. Product tags link externally. Trust signals (ratings, delivery info) matter more than entertainment polish.
