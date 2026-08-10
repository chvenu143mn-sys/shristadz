# Getnayi Feed V2 — Final UI Architecture

**Date:** 2026-08-10  
**Status:** Approved  
**Scope:** Feed page visual redesign only — no backend, API, database, auth, or business logic changes.

---

## Fundamental Rule

The video is the primary content. UI must adapt around the video, not force the video to make room for UI.

Maximize unobstructed video area within the viewport. The actual percentage will vary by device aspect ratio.

Do not copy TikTok, Instagram, Pinterest, or TikTok Shop visually. Use only proven interaction principles and create a distinct Getnayi implementation.

---

## Three-Layer Interaction Model

```
IMMERSIVE (default)
    ↓ tap creator/caption
CONTENT SHEET (peek → expanded)
    ↓ swipe/tap down
IMMERSIVE

PRODUCT DOCK (always visible in immersive)
    ↓ tap
PRODUCT SHEET (dedicated commerce surface)
    ↓ close
Return to exact previous feed state
```

### Hierarchy

```
VIDEO
↓
CREATOR / CONTEXT
↓
PRODUCT
↓
DETAILED COMMERCE
```

Never: video → large metadata panel → large product card → large navigation.

---

## LAYER 1 — Immersive State (Default)

### Floating Tabs (replaces FeedTabs.tsx entirely)

- **Components:** "For You" and "Following" only
- **Position:** `fixed top-0 inset-x-0 z-30 flex justify-center`
- **Padding:** `pt-[calc(12px+env(safe-area-inset-top))]`
- **Active tab:** `text-ink` (white), `text-label font-semibold`
- **Inactive tab:** `text-ink-3`
- **Separator:** thin `·` in `text-ink-3`
- **Background:** none — relies on existing `.scrim-top` gradient on the video card
- **Removed:** Getnayi logo, back button, Live badge, More button, categories scroll

**Props:** `mode: "foryou" | "following"`, `onModeChange: (mode) => void`

### Video

- Full-bleed, dominant visual element
- Preserve source aspect ratio (9:16)
- Do not artificially shrink the video to create permanent UI sections
- UI overlays use minimum possible area
- Poster + iframe (Bunny Stream) — unchanged from existing implementation
- `.scrim` (bottom gradient) + `.scrim-top` (top gradient for tab legibility) — unchanged

### Action Rail

- **Position:** right side, lower/mid-lower region, safe-area aware
- **Container:** `absolute right-3 bottom-[calc(140px+env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-6`
- **Actions (4 only):** Like, Comment, Save, Share
- **Icons:** Lucide (existing unified icon system), 26px, strokeWidth 1.75
  - Like: `Heart` (fill when active, `text-like` when active)
  - Comment: `MessageCircle`
  - Save: `Bookmark` (fill when active, `text-ink` when active)
  - Share: `Share2` (opens ShareSheet)
- **Tap targets:** 44×44px minimum
- **Counts:** `text-micro tabular-nums text-ink font-semibold` with `text-shadow: 0 1px 3px rgba(0,0,0,0.7)`
- **Press feedback:** `active:scale-90`, `duration-micro ease-calm`
- **No oversized circular backgrounds** — icons float directly over the video with drop-shadow for legibility
- **Rail must remain visually secondary to the video**
- **Removed:** Report (Flag) button — moves to ShareSheet overflow

### Content Dock (bottom-left, overlay)

- **Position:** `absolute bottom-0 left-0 z-20 p-4 pb-[calc(80px+env(safe-area-inset-bottom))]` — anchored to bottom of video via overlay/gradient, not permanently reserved space
- **Right padding:** `pr-16` to prevent collision with action rail
- **Readability:** uses existing `.scrim` gradient (transparent → black at bottom), no opaque panel

**Collapsed/default content (only):**
1. **Creator row:** avatar (36px) + display name (`text-headline text-ink`) + verified badge (14px) — single `<Link>` to `/creator/{id}`
2. **Caption preview:** `text-body text-ink line-clamp-2 max-w-[280px] mt-1` — 1-2 line clamp
3. **Expansion affordance:** small `ChevronDown` (14px, `text-ink-3`) placed inline at the end of the caption's last visible line, indicating the caption/creator area is tappable for expansion

**Hidden from default:**
- Follower count
- Full @username
- Long caption
- Music row
- Categories
- Follow button (lives on profile page)
- Three-dot menu
- Unnecessary metadata

### Product Dock (always visible in default state)

- **Position:** directly below the collapsed content information, inside the same bottom-left overlay container
- **Height:** approximately 52–56px
- **Structure:** `[thumbnail 36×36] Product Name (truncate) ... ₹Price →`
- **Thumbnail:** `OptimizedImage`, 36×36, `rounded-rsm object-cover`
- **Product name:** `text-label text-ink truncate max-w-[140px]`
- **Price:** `text-caption font-bold text-ink tabular-nums`
- **CTA arrow:** `ChevronRight` 16px, `text-ink-2`
- **Visual treatment:** NO glass pill, NO border, NO shadow, NO rounded container — a flat, integrated row. Legibility relies on the existing `.scrim` gradient behind it. No background fill.
- **Tap:** opens ProductSheet (Layer 3)
- **Must:** remain compact, communicate that the video contains a product, display name + price + CTA, avoid becoming a large shopping card

---

## LAYER 2 — Content Sheet

**Triggered by:** tapping creator, tapping caption, or tapping expansion affordance

**Implementation:** bottom sheet overlay (`fixed bottom-0 inset-x-0 z-50`), NOT a full-page expansion

### Peek State (~18–22% viewport height)

**Show:**
- Drag handle (4px × 36px, `bg-line-strong rounded-full`, centered)
- Creator avatar (44px)
- Creator name + verified badge
- Short metadata (`@handle · {followers} followers`)

**Transition:** sheet slides up from bottom with `duration-sheet ease-spring` (320ms)

### Expanded State (max ~38–40% viewport height)

**Show:**
- Drag handle
- 44px creator avatar
- Creator name + verified indicator
- `@handle` + follower count
- Complete caption (unclamped, scrollable if long)
- Compact product summary (name + price)
- **VIEW PRODUCT →** CTA (taps into Layer 3: ProductSheet)

**Transition:** drag up or tap to expand, `duration-sheet ease-spring`

**Constraints:**
- Video MUST remain visible above the sheet
- Sheet MUST NOT cover the majority of the video
- Video MUST NOT reload, restart, or change playback position when the sheet opens
- Sheet is a sibling overlay — it does not unmount or recreate the VideoCard

### Closing

- Swipe down, tap outside, or tap drag handle → sheet slides down, returns to IMMERSIVE
- `duration-sheet ease-settle` (240ms exit)

### State Management

- ContentSheet state lives in VideoCard (local `useState`)
- `const [contentSheetOpen, setContentSheetOpen] = useState(false)`
- `const [contentSheetExpanded, setContentSheetExpanded] = useState(false)`
- Sheet renders as a sibling to the video content, NOT inside the scroll container
- Opening the sheet does NOT trigger any feed-level state changes

---

## LAYER 3 — Product Sheet

**Triggered by:** Product Dock tap OR "VIEW PRODUCT →" inside Content Sheet

**Implementation:** reuse existing `ProductSheet` component — no changes needed

**Contains:**
- Product image
- Product title
- Price
- Compare-at price
- Discount badge
- Tags
- Description
- Brand
- "View at Brand →" external CTA

**Constraints:**
- ProductSheet is independent from ContentSheet
- Opening ProductSheet from ContentSheet does not merge the two
- Closing ProductSheet returns to the exact previous state (Immersive or Content Sheet)
- Video playback state, scroll position, and feed state are preserved

---

## Report Flow (Preserved, Relocated)

- Report functionality is preserved through the ShareSheet overflow
- ShareSheet gains a "Report video" link at the bottom
- Triggers the same `onReport(videoId)` callback as before
- No permanent Flag icon on screen

---

## HIDDEN From Default Feed (Complete List)

| Element | Reason |
|---|---|
| Categories | Removed — not part of feed experience |
| Live badge | Removed — no live functionality |
| Three-dot menu (MoreHorizontal) | Removed — clutter, redundant with ShareSheet report |
| Large Getnayi logo/name | Removed — content-first, not branded header |
| Back button | Removed — feed is the home page |
| Progress bar (static 34%) | Removed — fake, not wired to video progress |
| Music row | Removed — music isn't a Getnayi feature |
| Inline Follow button | Removed — lives on profile page, eliminates overlap |
| Feed hints (desktop chevrons) | Removed — keyboard arrows + scroll suffice |
| Follower count (default state) | Hidden — revealed in Content Sheet |
| Long caption | Hidden — revealed in Content Sheet |
| Detailed product information | Hidden — revealed in Product Sheet |
| Unnecessary metadata | Hidden |

---

## Navigation

- Keep the existing five-item BottomNav (Home, Discover, Create, Activity, Profile)
- Do not introduce another navigation system
- Ensure BottomNav does not overlap Content Dock or Product Dock
- Content Dock/Product Dock bottom padding accounts for BottomNav height: `pb-[calc(80px+env(safe-area-inset-bottom))]`
- Respect device safe areas

---

## Performance Constraints

### Preserve all existing Feed logic (do not modify)

- `useFeed` hook
- Infinite scrolling (`LOAD_MORE_THRESHOLD`, `ACTIVE_WINDOW`)
- Optimistic like (`useOptimisticLike`)
- Optimistic save (`useOptimisticSave`)
- View batching (`useBatchViews`)
- Position persistence (sessionStorage)
- Deep links (`?v=` video linking)
- Loading states
- Empty states
- Error states

### Render constraints

- Do not introduce unnecessary re-renders
- Opening/closing sheets MUST NOT recreate the video component (iframe)
- Sheets render as siblings/overlays, not as replacements for VideoCard
- VideoCard's `useImperativeHandle` play/pause no-ops are preserved
- Sheet open/close uses CSS transforms (GPU-composited), not layout changes

---

## Responsive Behavior

| Breakpoint | Behavior |
|---|---|
| ≤640px (small/standard mobile) | Full-bleed `100dvh` snap, floating tabs top, action rail right, content dock + product dock bottom-left overlay. `env(safe-area-inset-*)` padding. |
| 641–768px (large mobile) | Same as standard mobile. |
| 769–1024px (tablet) | Centered 9:16 column at `92vh`, `rounded-rlg`. Tabs float over column. Same overlay structure. |
| ≥1025px (desktop) | Same column. Keyboard arrows for navigation (preserved). No FeedHints chevrons. |

- Use safe-area insets on all breakpoints
- Do not simply scale the mobile layout onto desktop
- Maintain video dominance on every viewport

---

## Files Changed

| File | Change Type | Description |
|---|---|---|
| `src/features/feed/components/FeedTabs.tsx` | **Replace** | Replaced entirely with new `FloatingTabs` component (2 props, no header bar) |
| `src/features/feed/components/VideoCard.tsx` | **Major refactor** | Remove: MoreHorizontal, ProgressBar, music row, Follow button, FeedHints, Report from rail. Add: ContentDock (compact), ProductDock (52-56px), expansion affordance. Refine ActionRail (26px icons, gap-6, no Report). |
| `src/features/feed/components/ContentSheet.tsx` | **New file** | Content state bottom sheet (peek → expanded). Drag handle, creator details, full caption, product summary, VIEW PRODUCT CTA. |
| `src/app/(main)/feed/FeedClient.tsx` | **Simplify** | Remove FeedTabs props (onMore, openShare, active, onChange). Use FloatingTabs. Remove shareFor header state. |
| `src/components/ShareSheet.tsx` | **Minor** | Add "Report video" link at bottom for report overflow. |
| `src/features/feed/components/ProductSheet.tsx` | **No changes** | Reused as-is for Layer 3. |
| `src/features/feed/components/VideoFeed.tsx` | **No changes** | Snap-scroll container, position persistence, infinite scroll all preserved. |
| All hooks, types, loadFeed, mappers | **No changes** | Backend logic untouched. |
| `src/components/navigation/BottomNav.tsx` | **No changes** | 5-item nav preserved. |

---

## Component Architecture

```
FeedClient
├── FloatingTabs (mode, onModeChange)
├── VideoFeed (items, focusId, viewerId, hasMore, loadingMore, categoryKey, onLoadMore, onProductTap, onCommentsTap, onReport)
│   └── VideoCard (per video)
│       ├── Poster + iframe (video — unchanged)
│       ├── .scrim + .scrim-top (gradients — unchanged)
│       ├── ActionRail (Like, Comment, Save, Share — 26px icons, 4 items)
│       ├── ContentDock (creator name + caption preview + expand affordance)
│       ├── ProductDock (thumbnail + name + price + arrow — 52-56px)
│       ├── ContentSheet (peek → expanded — NEW)
│       ├── ProductSheet (existing — triggered by ProductDock)
│       ├── CommentsSheet (existing — triggered by Comment tap)
│       └── ShareSheet (existing + Report overflow — triggered by Share tap)
```

---

## What Is NOT Changed

- Database schema
- Authentication
- API routes
- Business logic
- useFeed hook
- loadFeed / mappers
- Optimistic like/save
- View batching
- Position persistence
- Deep linking
- Infinite scroll
- Empty/loading/error states
- BottomNav (5 items)
- ProductSheet component
- CommentsSheet component
- ReportSheet component
- Bunny Stream video playback
- All design tokens (colors, spacing, typography, radius, shadows, motion)

---

## Design Tokens Used (existing, no new tokens)

- **Colors:** `ink`, `ink-2`, `ink-3`, `like`, `surface-2`, `line`, `line-strong`
- **Typography:** `text-headline`, `text-body`, `text-caption`, `text-label`, `text-micro`
- **Radius:** `rounded-rsm` (8px thumbnails), `rounded-rmd` (12px product dock bg), `rounded-rlg` (16px — not used in feed UI)
- **Motion:** `duration-micro` (120ms), `duration-state` (240ms), `duration-sheet` (320ms), `ease-calm`, `ease-settle`, `ease-spring`
- **Spacing:** `gap-6` (action rail), `gap-2.5` (content dock), `p-4` (container padding)
