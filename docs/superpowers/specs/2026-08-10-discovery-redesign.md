# Discovery Page Redesign Spec

## Date: 2026-08-10
## Status: Approved

## Goal
Replace the fragmented discovery experience (5 pages: /discover, /search, /search/results, /trending, /category/[id]) with a single browse-first Discovery hub that absorbs search and trending into one page.

## Decisions
- **Consolidation**: /search and /trending redirect to /discover. /search/results and /category/[id] remain as destinations.
- **Browse-first**: Carousels of shoppable video thumbnails lead. Search is secondary (tap icon to expand inline).
- **Design language**: Pure black canvas (#000000), white text hierarchy, system fonts, frosted glass overlays, Lucide icons. Matches Feed V2 design system.

## Page Structure (top → bottom)

### 1. Header
- "Discover" title (text-display, tracking-tight)
- Search icon button (right side). Tap → expands inline search bar, focuses input.
- When search bar is active: shows trending searches + recent searches as suggestions below. Submit → /search/results?q=
- Sticky, bg-bg, safe-area padding.

### 2. Category Pills
- Horizontal scroll, no scrollbar.
- 7 category chips (Tech, Home, Fashion, Beauty, Fitness, Food, Travel).
- Pill style: rounded-full, bg-surface-2, text-caption, font-medium.
- Tap → /category/[id].

### 3. Trending Now Carousel
- Horizontal snap-scroll of 9:14 video thumbnails.
- ~1.3 cards visible (card width ~72% viewport).
- Overlay: creator avatar + username, product title + price, likes count.
- Gradient overlay bottom.
- Tap → /feed?v={id}.
- Empty state: "No trending videos yet" message.

### 4. Trending Products
- Horizontal scroll of product cards.
- Card: square thumbnail, title (truncate), brand, price (bold).
- Width ~140px.
- Tap → /feed?v={videoId} (if videoId exists).
- Empty state: hidden section.

### 5. Creators to Follow
- Horizontal scroll of creator cards.
- Card: avatar (56px), display name, verified badge, followers count, follow button.
- Width ~136px, border, bg-surface.
- Follow button: bg-ink text-bg when not following, border when following.
- Tap name → /creator/{id}.
- Empty state: hidden section.

### 6. Featured Brands
- Horizontal scroll of brand cards.
- Card: logo in circle (80px), brand name, verified badge.
- Width ~120px.
- Tap → /brand/{id}.
- Empty state: hidden section.

### 7. Just In Grid
- 2-column grid of latest videos.
- Compact 3:4 aspect ratio thumbnails.
- Same overlay as Trending carousel but smaller.
- Tap → /feed?v={id}.
- Empty state: "No videos yet" with "Be the first to upload" link → /upload.

## Data Flow
- SSR via loadDiscover.ts → get_trending_data RPC + Category query.
- Products extracted from videos' product arrays (deduplicated).
- All data passed as props to DiscoverClient.
- No client-side fetch needed for initial render.
- Search suggestions from trendingSearches constant.
- Recent searches: hardcoded for now (Phase 1).

## Empty State Strategy
Since 0 videos exist currently:
- Category pills: always show (static data from DB).
- Trending carousel: show empty message with categories.
- Products/Creators/Brands sections: hidden when empty (no data).
- Just In grid: show "No videos yet" + upload CTA.
- Trending searches: always show (from constants).
- Page is still functional — categories work, search works.

## Redirects
- /search → 301 redirect to /discover
- /trending → 301 redirect to /discover
- /search/results and /category/[id] unchanged

## Components to Build
- `DiscoverClient.tsx` — full rewrite (main client component)
- Reuse: Avatar, OptimizedImage, VerifiedBadge, formatCount, cn
- Reuse: mappers (apiVideo, apiCreatorCard, apiBrandCard, apiProduct, apiCategory)

## What NOT to Change
- /search/results page (tabbed search results — keep as-is)
- /category/[id] page (category browse with sort — keep as-is)
- BottomNav (already maps /discover to Search icon — correct)
- get_trending_data RPC (returns videos + creators + brands — sufficient)
- Design system tokens
- Feed components (FloatingTabs, ContentSheet, ProductSheet — untouched)
