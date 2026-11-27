# 02 — Screen inventory (Getnayi, Phase 1)

> **Purpose of this document:** an agent that has never seen the codebase must be able to rebuild every
> Getnayi screen's layout from this file alone — section order, per-device behavior, list-item anatomy,
> data slots, and global chrome. Tokens and primitives are NOT re-derived here; see sibling
> `docs/uiux-spec/01-design-tokens.md`.
>
> **Source of truth:** every statement is grounded in the actual route/component files, cited inline
> (`path:aspect`). Route globs were enumerated from `src/app/**/page.tsx` on 2026-10-20.

> **Reconciliation (2026-11-14, EGM consolidated review):** this inventory is
> **frozen as of 2026-10-20** and is a *reference record*, not a guarantee the
> tree is identical today. Verified corrections:
> - The codebase now contains **74 `page.tsx` files** (not 66) → 72 real
>   screens + 2 error boundaries = 74 surfaces. Screens executed after the
>   enumeration date and therefore absent below: `/legal/grievance-policy`,
>   `/auth/profile-setup`, `/brand/manage`, `/brand/dashboard`,
>   `/brand/deals/[id]/analytics`, `/creator/workspace/videos`,
>   `/creator/workspace/analytics`, `/settings/legal/history`.
> - `landing_view` / `getnayi:ab-variant` **do not function** — removed
>   2026-10-28 (AGENTS.md; they never reached `interaction_events`). Do not
>   re-add a producer.
> - Citation fixes: B8 → `src/features/hashtag/`; E5 → `ProfileNext/`;
>   E6 → `creator/[id]/CreatorClient.tsx`; E7 → `brand/[id]/BrandClient.tsx`;
>   B3 → `SearchNext.tsx`. Some rows still carry `?`/`*` placeholders — they
>   are honest gaps, not resolves.
> - This file depends on `AGENTS.md` (responsive law, SP1 capability rule,
>   TODO-001/010/012/021); read it alongside. No standalone-rebuild promise
>   is made for rows that explicitly say "verify file" (E9/E10/F8).

---

## 0. Reading conventions

**Responsive system (universal across ALL screens — never mixed):**

| Device class | System |
|---|---|
| **Mobile <768px** | Immersive. SideNav hidden; `BottomNav` (`sh-nav`) fixed bottom; content column `.sh-main` capped **520px** centered (`src/features/shell/shell.css:51`); feed runs full-bleed with in-video ProductDock. |
| **Tablet 768–1023px** | SAME system as desktop. `sh-root` gains `padding-left: var(--sh-navcol, 232px)` and SideNav is fixed (`shell.css:52-54,122-125`); `.chrome-bottom` hides (`shell.css:38`), so `PersistentChrome` measures nav height 0. Feed = SideNav + 440px video stage; the desktop product rail (`.fn-dt-right`) is **container-driven** (M17) — it renders when the feed row has ≥720px content (viewport ≥952px), otherwise products return to the in-video ProductDock. |
| **Desktop ≥1024px** | Same SideNav system, plus: two content width caps by page family — **960px** (discover/search/trending/category/product/static/upload) and **720px** (profile/settings/activity/alerts/saved/brand/creator ops). Feed = 440px stage + right product panel ≤340px (`.fn-dt-right`; `fn-dock` hidden as products move to the rail). `/video/[id]` stage capped `max-width: calc((100dvh - 48px) * 9 / 16)`, 16px-rounded frame, centered in the content column. Grids max **4 columns**. Viewport-fixed chrome (sheets, toasts, composers) offsets `left: 232px` to clear the sidebar (`AGENTS.md → Responsive composition`). |

> Breakpoints are exactly **768** (tablet) and **1024** (desktop) everywhere. No other page-level
> ad hoc breakpoints for page composition.

**Notation**
- `[M]` mobile, `[T]` tablet, `[D]` desktop bullets describe *device deltas only*; anything not listed is identical across devices.
- **"Slots"** are the dynamic data fields (never hardcode, always bind).
- **"Not-live"** flags surfaces that exist in UI but are intentionally unplugged (dead routes, removed features). Do not "fix" them.
- All state surfaces (empty/loading/error) follow ONE pattern: monochrome Lucide icon (40px, 1.5 stroke) + title + body + optional action button. No illustrations anywhere (`AGENTS.md` design rules; enforced by `npm run verify:illustrations`).

**Parent layouts (structure every screen inherits):**
- `src/app/layout.tsx` (root): black `<html class="dark">`, Geist Sans via `next/font/google`, skip-to-content link, `#main` skip target exist globally; mounts `SplashScreen`, `Providers`, `RouteTransition`, `PersistentChrome`, `AppUpdater`, `VitalsReporter`, `SpeedInsights`, `PwaPrompts` (Install + Push prompts), `OfflineIndicator`, `PwaSelfHeal`, `StuckUserDetector`, `PullToRefresh` (`src/app/layout.tsx:168-209`).
- `src/app/(main)/layout.tsx`: gates onboarding server-side (`enforceFlow`), then renders `.sh-root` = `ReferralAutoClaim` + `SideNav` + `.sh-main` (page content) + `AppBadge` + `PolicyUpdateManager` (`src/app/(main)/layout.tsx:19-32`).
- `src/app/feed/page.tsx`: OUTSIDE the `(main)` group — `FeedNextClient` renders its own `<SideNav/>` inside `fn-root` (`src/features/feednext/FeedNextClient/index.tsx`). `/` (root `src/app/page.tsx`) renders the same feed component, so **`/` and `/feed` are one screen** with two hosts.
- `src/app/(auth)/layout.tsx`: auth-styled shell (`au-*` classes) wrapping the 6 credential routes.
- Legal pages live at top-level `src/app/legal/*` (own static layouts, `stc-*`/`lg-*`).

---

## 1. Global chrome (present on every screen)

### 1.1 SideNav — tablet + desktop ≥768
`src/components/navigation/BottomNav.tsx` (exports both `SideNav` and `BottomNav`), styled by `src/features/shell/shell.css` (`.sh-sidenav`, fixed `left:0 top:0 bottom:0 width:var(--sh-navcol,232px)`).

Vertical order top→bottom:
1. **Brand mark** (pure-SVG glyph, `public/brand/getnayi-mark.svg`) → `/feed`.
2. **Item list:** Home (`/feed`, Home icon) · Discover (`/discover`, Compass) · Activity (`/activity`, Bell — with a red unread badge from `GET /api/me/alerts` unread count) · Profile (`/profile`, user avatar when signed in, generic User icon when signed out; active-state also matches `/u/*`).
3. **Pinned CTA:** Deals — accent-filled square button (`sh-sidenav-cta`, vermillion) linking `/deals`. Pinned *out* of the semantic list order — it must stay visually separate.
4. **Footer:** Saved (`/saved`, Bookmark icon).

`[D]` & `[T]`: fixed 232px column; `--sh-navcol` fallback value must stay because on `/feed` SideNav is rendered by `FeedNextClient` **outside** `.sh-root` (`shell.css` `.sh-sidenav` rule sits outside the `@media` block it is defined in → the `var(--sh-navcol, 232px)` fallback is load-bearing).

### 1.2 BottomNav — mobile <768
Same source component; `.sh-nav` renders ≥768-hidden (`shell.css:69`). Horizontal order:
**Home · Discover · Deals (primary CTA, `sh-nav-cta` accent square) · Saved · Activity · Profile** — note the deal CTA sits center-ish on mobile but bottom-**footer** on desktop; keep both placements.

Active-route matching uses prefixes + aliases: `/u` → Profile, `/creator/*` → Profile. The bar overlays content; every page column pads `padding-bottom: calc(63px + safe-area + 12px)` (`shell.css:51`).

### 1.3 PersistentChrome + RouteTransition + skip link
`src/components/navigation/PersistentChrome.tsx` measures the mounted bottom chrome and writes `--chrome-bottom` so fixed overlays sit above the nav; it also force-hides chrome by route regex (`HIDE_ON`): `/login`, `/signup`, `/forgot`, `/reset`, `/onboarding`, `/verify-email`, `/auth/*`, `/admin/*`, `/video/*`, `/upload/share`. `RouteTransition` (`src/components/navigation/RouteTransition.tsx`) does the view-fade on navigation. Root layout renders a `.skip-to-content` link before everything (`src/app/layout.tsx:189-191`).

### 1.4 Toasts
`src/lib/ui/Toast.tsx` — `ToastProvider` + `useToast()`. Variants `success | error | info` (Check / AlertCircle / Info, green/red/neutral-gray icons), 13px white text, dark chip `ui-toast`; auto-dismiss 2200ms (3500 on error); swipeable horizontally >72px; triggers haptics. Wrapper `.ui-toast-wrap` is portrait-fixed: bottom-center **above BottomNav on mobile**, and at **`left: 232px` top-right on ≥768** to clear SideNav. `role="status" aria-live="polite"`.

### 1.5 Sheets (bottom sheet → side panel)
`src/lib/ui/Sheet.tsx` (= `BottomSheet` re-export) is the single overlay primitive for every modal in the app: a native `<dialog>` opened with `showModal()`, so focus trap, Escape and backdrop dismissal come from the browser (there is no Radix portal, no `.ui-sheet-overlay` element and no `onOpenAutoFocus`; the scrim is `dialog.ui-sheet-panel::backdrop`). Panel class `.ui-sheet-panel` with grab-handle `ui-sheet-handle`.
- `[M]` bottom-mounted card, **drag-to-dismiss** on the handle (past 96px or 0.5 velocity releases, rubber-band on overscroll), padded for safe-area + keyboard inset (`env(safe-area-inset-bottom) + var(--kb-h,0px)`).
- `[D]`/`[T]` panel anchors away from LeftNav (`left: 232px`), no drag needed, still Esc-closable.
- Focus: `showModal()` focuses the first focusable control, on close focus returns to the captured trigger (`triggerRef` + `requestAnimationFrame`); body scroll locks natively while the dialog is modal; haptic on open/close.

Specialized overlays reuse this pattern: `CommentsSheet` (feed) and `ShareSheet` (feed), `PreferencesDialog` (§1.6), confirm-sheets throughout settings/upload.

### 1.6 Consent & Preferences dialog (post-2026-10-06 gate)
`src/features/legal/PreferencesDialog.tsx` + pure gate logic `src/features/legal/consent-gate.ts`. Replaces the old `ConsentBanner` (see drift §5).
- Shows once per undecided consent state, 700ms after paint. **Tracking-only and always dismissible** (×, Escape, backdrop) — no `Policies to accept` list, no accept-wall.
- Content: locked **"Strictly necessary"** reason list (sign-in/security, remembering choices, app running) + switches for **Analytics** and **Session replay**. Session replay **requires** Analytics: its switch is disabled while Analytics is off and is auto-cleared when Analytics is turned off, so an ineffective grant can never be saved.
- Buttons: **Accept all** / **Save choices** / **Only necessary**. Each persists the two purposes through the consent store (`source POPUP`); **Only necessary** records explicit denial for undecided purposes and withdrawal for granted ones. Legal policy acceptance is NOT here — it lives at signup (`recordSignupAcceptances`), checkout, `PolicyUpdateManager` and `DeclinedContractBanner`.
- On server-persist failure the dialog stays open with a notice and a **Retry** action (no attempt limit) that replays the user's actual intent; a local decline is never rolled back to granted.
- Hidden on credential pages (`/login`, `/login/mfa`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/*`, `/onboarding`), its own `/settings/legal/consent`, and while `PolicyUpdateManager` holds a blocking reacceptance.
- `NEXT_PUBLIC_POSTHOG_KEY` missing ⇒ entire dialog inert (no analytics asks).

### 1.7 Policy updates manager
`src/features/legal/PolicyUpdateManager.tsx`, mounted on all `(main)` screens. Reads `GET /api/legal/status`; builds a queue of **reacceptance requirements** and **notifications**, each rendered as a modal card showing doc title, version and severity label (`MINOR/IMPORTANT/MATERIAL/CRITICAL`), a link to `/legal/<slug>`, and accept / remind actions. A blocking reacceptance pauses `PreferencesDialog` until resolved.

### 1.8 PWA surfaces (mounted by root layout / `(main)` layout)
| Surface | Source | Behavior |
|---|---|---|
| Splash | `src/components/pwa/SplashScreen.tsx` + `public/splash/*` (iOS mediaQueried per device-size; brand mark on black) | shows on cold start, fades when hydrated |
| Install prompt | `src/components/pwa/InstallPrompt.tsx` | **engagement-gated** — fires only after 3 videos watched or first like (`src/lib/pwa/engagement.ts`); suppressed forever after install (`getnayi-pwa-installed`) and 7 days after dismissal; bottom motion sheet with Download glyph; iOS fallback path installs via share-sheet instructions |
| Push prompt | `src/components/pwa/PushPrompt.tsx` | two-step push opt-in sheet (never auto-asked) |
| Badge | `src/components/pwa/AppBadge.tsx` (in `(main)` layout) | syncs unread count to home-screen icon `navigator.setAppBadge` |
| Offline | `OfflineIndicator`, plus `src/app/offline/page.tsx` full screen | sticky "You're offline" chip; full fallback page offline |
| Updater | `AppUpdater` ("admin-updates" toast), `PwaSelfHeal`, `StuckUserDetector` | invisible hygiene surfaces — no design work needed |
| Pull-to-refresh | `PullToRefresh.tsx` | `[M]` native PTR on list feeds; hidden ≥1024 (`shell.css:244`) |

### 1.9 Fonts & a11y invariants (recap, full detail in 01-design-tokens.md)
Geist Sans (`--font-geist-sans`, `display:swap`) via `next/font/google`; breaking the import chain (`typography.ts` ⇄ `layout.tsx` ⇄ `globals.css` ⇄ `feednext.css`) is a build-risk invariant. Every screen is `focus-visible` ring-able, `aria-modal` sheets, skip link, `role="main"` content mandate.

**Counting rule:** `src/app/api/**` is NOT screens (REST routes). `src/app/admin` is empty — main-app `/admin*` exists only as a middleware redirect to `NEXT_PUBLIC_ADMIN_URL` (`src/middleware.ts` adminRedirectTarget); the real admin app lives in `apps/admin` and is out of scope. `CommentsSheet`/`ShareSheet`/`PreferencesDialog`/`PushPrompt` are overlay chrome, not pages.

---

## 2. Screens by group

### GROUP A — Feed (1 screen)

#### A1. Feed (`/` and `/feed`)
Files: `src/app/page.tsx`, `src/app/feed/page.tsx` (`/feed` sits **outside** `(main)`, own no-op layout), `src/features/feednext/FeedNextClient/index.tsx`, `parts/FeedChrome.tsx`; CSS `src/features/feednext/feednext.css` (`fn-*`), geometry `src/features/feednext/geometry.ts` (`FEED_CONSTANTS`).

**Purpose:** immersive vertical snap video feed ("For You" | "Following" tabs) with in-video shopping dock.

**Sections top→bottom:**
`fn-root` flex row →
1. `SideNav` (T/D only; rendered inside `fn-root`, *not* by the `(main)` layout).
2. `fn-stage` (video surface):
   - `FeedChrome` top tabs **For You | Following**, unread counters, **fresh-content pill** (slim, top-center when new posts arrive offline).
   - `FeedSnap` — vertical snap-scroll of video cards (`100dvh` cubbies).
   - **FeedSheets**: `CommentsSheet`, `ProductSheet`, `AuthSheet` (login prompt on gated action).
   - `ReportSheet` (report-reason picker), `ShareSheet`.
3. Per-video in-stage stack (`fn-dock`):
   - `CreatorBlock` — avatar (→ profile), @handle (→ profile), **Follow** pill / insight-pill variant when watching own video.
   - Caption + hashtags (`HashtagText`, links → `/h/[tag]`).
   - `ActionRail` (right edge on mobile? — shipped exactly like TikTok: vertical rail) — Like ♥ `#FE2C55`, Comment, Save, Share, Report …each with count badges.
   - `ProductDock` (`fn-dock`, bottom carousel, 88px reserved): horizontally scrolling mini product cards + dot indicators; tap → `ProductSheet`, card CTA "View" → `/product/[id]`.
   - `EndCard` when feed run ends (state cards, no illustration).
4. `FeedDesktopSide` right product panel (`fn-dt-right`) — **container-driven** (M17): renders when the feed row has ≥720px content (viewport ≥952px), products for current video with prices + "View product"; max 340px wide.

**Device deltas**
- `[M]`: fullscreen stage, dock reserved 88px, BottomNav 63px, snap scrolling, hates rubber-band in chrome.
- `[T]`: SideNav appears (232px), stage = **440px** wide, dock on below 952px viewport; `.fn-dt-right` rail appears when the feed row fits it (viewport ≥952px, M17), no bottom nav.
- `[D]`: stage **440px**, `fn-dock` hidden via CSS, products promoted to `fn-dt-right` rail; `deriveFeedGeometry` releases dock/nav reservations; keyboard shortcuts j / k (next/prev), m (mute), l (like), space (play-pause).

**Slots:** per video: id, playback HLS URL, poster, caption, hashtags, likes/comments/saves counts, isLiked/isSaved, follow state, creator {handle, avatar, id}, products[{id,title,price,image}]. Feed endpoint: `GET /api/feed` (windowed, cursor).

**List-item anatomy (feed cubby):** see ProductDock mini-card: rounded thumb 84px + title 1-line ellipsis + price bold.

**Not-live:** `/feed` is canonical home; `landing_view` event type & `getnayi:ab-variant` cookie still exist but **no landing page/AB gate is rendered** (`AGENTS.md` TODO-010/012).

---

### GROUP B — Discover & search (11 screens)

Content width **960px** family unless stated. Shared CSS `src/features/discover/discover.css` (`dc-*`).

#### B1. Discover (`/discover`)
File: `src/features/discover/DiscoverNext.tsx`.
**Purpose:** browse home — hero video grid + product rails + category entries.
**Sections:** topbar (back chevron, search icon → `/search`, wordmark) → **Deals chip row** (right-aligned accent chip → `/deals`) → horizontally scrolling **category chips** → hero grid `dc-grid-hero` (**1.6fr : 1fr**, tall thumb left + stacked small cards right) → "Shop the look" `dc-shop` product card row (1/2/4 cols by device) → **Fresh drop** video grid → **Creators rail** (horizontal avatar cards). Loading skeletons; error state TriangleAlert + Retry.
**Data:** discovery APIs (videos, products, trending hashtags).
**List anatomy:** hero video card: tall 9:16 thumb + caption overlay scrim; product card: `ProductCard` shared component (`src/lib/ui/ProductCard.tsx`) — thumb (square), title (≤2 lines), price bold vermillion-free, tap → `/product/[id]`.

#### B2. Search entry (`/search`)
File: `src/features/search/?` route `src/app/(main)/search/page.tsx` (SearchNext family).
**Purpose:** query-type entry: recent searches, trending hashtags.
**Sections:** SearchBar (autofocus, cancel) → recents (localStorage `getnayi-search-recents`, chips ×-deletable) → trending hashtags list.

#### B3. Results (`/search/results?q=`)
File: `src/features/search/SearchNext` (`sr-*` in `search.css`).
**Purpose:** avoid plain-text service worker caching; query results page.
**Sections:** SearchBar prefilled + sort → **Tab row: All / Videos / Products / Hashtags / Creators / Brands** (`Tabs` comp) → paged result grids per tab (video grid, product grid, hashtag rows, creator avatar rows, brand cards). Empty: "No results for q".
**List anatomy:** VideoCard (thumb 9:16, scrim caption bottom, like count) / ProductCard as Global §1.9/§2 above.

#### B4. Trending (`/trending`)
File: `src/features/discover/TrendingNext.tsx` (`tr-*`).
**Sections:** topbar (back + search) → trending videos grid → product row → creators + brands rails. Same list anatomies as Discover.

#### B5. Deals (`/deals`)
File: `src/features/deals/DealsClient.tsx` (`dl-*`, `src/features/deals/deals.css`).
**Purpose:** deal wall — external shop links only (no checkout in Phase 1).
**Sections:** topbar (back) → category filter chips → deals grid:
**Deal card anatomy:** thumb, **discount badge** (top-left, accent), brand row + verified mark, name 2-line, price w/ strike-through MRP, **Ends soon** chip when window closes, **Open deal** primary CTA row ( accent, external link `target=_blank`).
**Slots:** deal {id, title/brand, discountPct/MRP, imageUrl, externalUrl, store, endsAt}. Filter `dl-category` by deal category or by video-tag.
**Not-live:** no cart / payments anywhere (Phase 1); clicking deals leaves site.

#### B6. Categories (`/categories`)
File: `src/features/category/CategoriesClient.tsx`.
**Sections:** topbar → 2-column emoji/icon tile grid (name + count); tap → `/category/[id]`.

#### B7. Category details (`/category/[id]`)
File: `src/features/category/CategoryClient.tsx` (`ct-*`).
**Sections:** topbar (back, title = category name, **sort dropdown**: Popular / Latest / Price) → same `VideoCard` grid.

#### B8. Hashtag explore (`/hashtags`)
File: `src/features/hashtags-explore/...` (`hn-*`).
**Sections:** topbar with search field → **Trending hashtags** list (name + video count) → recents.

#### B9. Hashtag detail (`/h/[tag]`)
File: `src/features/hashtag/HashtagDetailClient.tsx` (`sr-grid` reuse).
**Sections:** topbar (back, `#tag`) → sort tabs **Top | Recent** → `sr-grid` videos; **related hashtags** chips row below.

#### B10. Product detail (`/product/[id]`)
Files: route `src/app/(main)/product/[id]/page.tsx` (server loads `get_product_detail` RPC → `ProductDetail`), client `ProductDetailClient/index.tsx` + `parts/*` (`ProductHero`, `ProductHead`, `ProductCta`, `ProductVideo`, `ProductSiblings`, `ProductFooter`), CSS `src/features/product/product.css` (`pd-*`).
**Purpose:** product landing page reached from feed/products; hosts real vs catalogue photo comparison,CTV CTA and the review video.
**Sections:** `pd-root` (floating `pd-backbtn` top-left) → `pd-shell` grid *gallery | details*:
1. `pd-col-gallery`: 
   - `pd-product-selector` — chip radio-group when several products attach to the video (label ≤24 chars + price),
   - `ProductHero` (main imagery),
   - `pd-photo-strip` — **creator photo libre** side-by-side with **official catalogue photo** (duo cards with captions "Creator's photo — the product they actually reviewed" / "Official catalogue photo"); single-photo strip when only the creator's image exists.
2. `pd-col-details`:
   - `ProductHead` — title, price, brand + store verify, **disclosure label** if non-affiliate (`disclosureLabel`), "link unavailable" fallback if product URL exists but store missing,
   - `ProductCta` — **Open deal / Go to shop** external CTA + "price alert" toggle (`alertDone` after `POST /api/price-alert`); link-checked label (`checkedLabel` — "Verified ✓" when recent).
3. `ProductVideo` — attached review video card + creator row (avatar, handle, Follow button via `useFollow`, own-video badge suppresses follow).
4. `pd-col-below`: `ProductSiblings` (other products in same video, horizontal cards; select swaps hero and `router.replace(/product/<id>)`) → `ProductFooter` (store info, meta, brand links).
**Device:** `[M]` single column (gallery → details → below); `[D]` 2-column shell (gallery left, details right). Width 960 family.
**Slots:** product {title, price, MRP, imageUrl, realImageUrl, brandId, store{name,approved}, url, urlCheckedAt, isAffiliate}, video {disclosure, thumbnailUrl}, creator {id, handle}, siblings[].

#### B11. Best-of landing pages (`/best/[slug]`)
Files: `src/app/(main)/best/[slug]/page.tsx`, `src/features/best/*` (`stc-*`).
**Purpose:** static SEO surfaces (e.g. `/best/korean-skincare`), server-rendered.
**Sections:** stc-shell topbar → hero copy (H1 + lede) → **video grid** (of the collection) → **product grid** → `how-box` ("How we pick these") → footer note. Data from DB `concepts/`-like curated collections; only shipped slugs appear.

---

### GROUP C — Video viewing (2 screens)

#### C1. Video detail page (`/video/[id]`)
Files: `src/app/(main)/video/[id]/page.tsx`, `VideoPlayerPageClient` + `VideoPlayerClient/index.tsx` + `parts/*` (`PlayerSurface`, `PlayerOverlay`, `PlayerContent`, `PlayerControls`), comments embedded in-page, CSS `src/features/video/video.css` (`vp-*`).
**Purpose:** single-video permalink (share target); NOT the feed look — structured page, comment bodies inline.
**Sections:**
1. **State triad**: error (TriangleAlert + Retry) → loading poster + spinner → 404 state (own copy).
2. `PlayerSurface` (max-width: calc((100dvh − 48px) × 9/16), 16px radius, black canvas):
   - `PlayerOverlay` — top: **back chevron** (history back) + **category pill** (→ category).
   - `PlayerContent` — center: progress bar (global scrub), caption via `HashtagText`, `#FE2C55` likes + date line, **socialProof** boilerplate ("X watched recently"), **creator panel** (avatar, @handle, **Follow** button) + attached product tag card (mini card w/ price, → `/product/[id]`), **action row** horizontal (Like/Comment/Save/Share/Report like the feed rail).
   - `PlayerControls` — bottom: play/pause, mute, growth/fullscreen, scrub visible on hover `[D]`.
3. **Comments section** below the surface — `CommentsClient` in-page body: sort `Top | Newest`, `CommentRow` (avatar, handle, time, body, like count + heart, reply trigger — replies flat list), `vp-cm-composer` bottom composer (input, send; pinned `left:232px` offset ≥768 — from `AGENTS.md` responsive rule).
**Device:** `[M]` full-bleed-ish 9:16 at top, comments under; `[T]/[D]` stage capped ~aspect box centered in column; nav chrome present where the app has it (PersistentChrome hide list EXCLUDES /video — video page keeps chrome).

#### C2. Comments full page (`/video/[id]/comments`)
Files: route `.../comments/page.tsx`; `src/app/(main)/video/[id]/comments/CommentsClient.tsx` + `parts/Topbar`, `Body`, `CommentRow`, `Composer`.
**Purpose:** separate deep-link comment screen (PWA share-target + URL pragmatics); same `CommentRow` anatomy as C1 but as a **single-purpose screen**: topbar (back + video thumb chip), body list, composer.
**Sort:** `top | newest` tabs. This page renders standalone (no player chrome). Otherwise identical list spec; **do not drift C1 vs C2 anatomy.**

---

### GROUP D — Upload (1 screen)

#### D1. Upload / publish (`/upload`)
Files: `src/features/upload/UploadNext.tsx`, CSS `src/features/upload/upload.css` (`up-*`). Width: 960 family on desktop.
**Purpose:** 3-step creator video publish.
**Sections:** topbar title + **jump links** (Numbered step chips Video / Product / Details — clickable when complete) → stacked completion:
1. **VideoSection** — file picker/record CTA, upload **via resumable tus → Bunny**; progress % persists across tab blur; "Do not close" copy; preview poster.
2. **CoverSection** — auto frame or upload cover.
3. **CategorySection** — single-select category.
4. **ProductsSection** — attach 0–3 products (`ProductSheet` picker); each product chip removable.
5. **CaptionSection** — textarea + hashtag insertion (`#` chips row).
6. **DisclosureSection** — disclosure radio (Organic / Paid-partnership / Affiliate); audience gate.
7. **AudienceSection / AudiencePicker** — beauty profile gate per Indian ad rules (age-based audience picker).
8. `PublishFooter` — the large **Publish** CTA; **blocker logic**: disabled w/ unsatisfied list (e.g. "Select video", "Add a category"); on interact → staged phases `uploading %` → `processing` → `submitting` → **PublishSuccess** terminal card (article zeros, "Go to video", "Upload another").
9. Discard → confirm Sheet.

**Shared state:** PWA `share_target` entry point — `POST /upload/share` → `/upload` prefilled with shared caption (`AGENTS.md` PWA section; query-param prefill). 
**Not-live:** **NO scheduled posting** — no scheduler field anywhere; the picker was deliberately removed (`AGENTS.md` TODO-001, `/api/videos` passes `p_scheduled_at: null`).

---

### GROUP E — Profiles & identity (10 screens)

Content width **720px** family. CSS `src/features/profile/profile.css` (`pf-*`, `.pf-shell{max-width:720px}`), `src/features/creator/creator.css` (`cr-*`), `src/features/brand/brand.css` (`br-*`).

#### E1. Own profile (`/profile`)
Files: `src/features/profile/ProfileNext.tsx` + `src/features/profile/ProfileHeader.tsx`.
**Sections:** topbar (analytics icon → `/creator/workspace`, settings icon → `/settings`) → **ProfileHeader**: avatar (tap → edit), display name, @handle, bio, **count row = stat buttons** (Posts | Liked | Saved — as tap-target tabs), stats badge (Followers/Following line), **Edit profile** CTA (text). → `ProfileCompletionCard` (task-list progress, "Add a bio +20%") → tab bar (Videos / Liked / Saved per stat tap) → **pf-grid** video tiles with **like-count scrim**; empty states have per-`canUpload` copy variants (creator ⇒ "make your first video"). Private-locked variant for Liked when privacy hides.
**Not-live:** the old `ProfileClient.tsx` is deleted; only ProfileNext lives.

#### E2. Edit profile (`/profile/edit`)
**Sections:** EditTopbar (back, title, **Save** primary) → avatar picker (circular button, optional avatar source) → fields (name, handle with availability check, bio 0/160 counter, gender/date optional) → save; changes → **discard dialog** Sheet when back pressed with dirty state.

#### E3–E4. Following / Followers (`/profile/following`, `/profile/followers`)
**Sections:** topbar (back, count chip) → search filter field → `VirtualList` of rows.
**Row anatomy:** avatar, handle + name, trailing **Follow button** (`FollowButton` comp — states Follow/Following, `aria-pressed`).
**Tablet/desktop:** 720px column; list rows full width.

#### E5. Public profile (`/u/[username]`)
Files: `src/features/profile/ProfilePublic?` + `parts/*` (`pf-public-*`).
**Sections:** skeleton while loading | **not-found variant** ("This account doesn't exist") | loaded: topbar (back, **share icon**, **report icon**) → avatar (ring), name, @handle, bio, **stats row** (Posts | Followers | Following tap-toggles), **Follow** primary (or "Edit profile" if self) → private note ("Videos are private" if locked) → **Videos** tab label strip → `pf-public-grid` tiles (like-count scrim). 
**Login-free OK** (public page renders with sign-in prompt on Follow).

#### E6. Creator public profile (`/creator/[id]`)
Files: `src/features/creator/CreatorPublic*` (`cr-topbar`, `creator.css`).
**Sections:** cr-topbar (back, share) → header (avatar big, handle, bio) → stats (Posts | Followers | Following) → **Follow** → **socials** strip ( Instagram/YouTube l icons where set) → tab bar (Videos | About) → `cr-grid`.

#### E7. Brand public profile (`/brand/[id]`)
Files: `src/features/brand/BrandPublic*` (`br-`).
**Sections:** br topbar (back, share) → centered brand identity block (logo avatar, verified badge mark `#D7D9DE`, name, category chip, bio) → **stats row Followers | Videos** → own-view **Post Deal** CTA opening `PostDealSheet` → `br-grid` product tiles with product-title scrim (store-linked) — deals grid may follow brand tab. Tapping deal → `/deals` context.
**Gate note:** brand *deal self-posting* is gated by `brand_profile_complete()` (`AGENTS.md` SP1 capability rule) — UI hides CTA silently when incomplete.

#### E8. Brand application (`/brand/application`)
Files: route `src/app/(main)/brand/application/page.tsx` + `BrandApplicationClient` (`lib/brand-application.ts` state machine).
**Purpose:** SP1 self-serve route for BRAND applicants — status machine: **intro → form → pending → needs-changes → approved → not-eligible**.
**Sections:** intro (eligibility bullets, "Apply" CTA) → form (brand name, category, site, socials, size, **why-brand** textarea) → submit → pending (clock + copy) → needs-changes banner (re-edit) → approved confetti-free state card ("Start posting deals →" `/brand/<id>`) → not-eligible (contact link).
**Device:** `[D]/[T]` 720 form column; review console for admins lives in the **admin app**, not here.

#### E9. Creator setup (`/creator/setup`)
Files: `src/app/(main)/creator/setup/page.tsx` + `CreatorSetupClient`.
**Purpose:** become-a-creator onboarding (name/initial demo video), part of the pre-approval flow; supersedes legacy `/become-creator` (redirect, §5). Sections: privacy explainer → upload first video → pending theory card. **Status/often re-designed — verify against files before major reuse.**

#### E10. Creator workspace (`/creator/workspace`)
Files: `src/app/(main)/creator/workspace/page.tsx` + `WorkspaceClient` (+ analytics view `WorkspaceAnalytics` component).
**Sections:** workspace topbar → tab bar **Overview | Analytics** (Analytics tab **disabled without entitlement**) → Overview: setup-needed card (missing steps to publish), **quota stats 2-col grid** (videos this month, storage, followers, lifetime views), **Upload** primary CTA + ghost "manage media" (`/settings/media`). Analytics view (not authored here in depth) shows days/heatmap of first-payments — see `WorkspaceAnalytics.tsx` for slots.
**Device:** `[D]` two-pane (tabs rail) — confirm in file before implementing (source of truth is file, not this bullet).

---

### GROUP F — Settings (12 screens)

Content width **720px** family. CSS `src/features/settings/settings.css` (`st-*`). Shared ingredient: `SettingsRow` (icon + label + value/switch + chevron). Sign-out flow uses a **confirm Sheet**.

#### F1. Settings hub (`/settings`)
File: `src/features/settings/SettingsClient.tsx`.
**Sections (5 groups + footer):**
1. **Your Getnayi** — Account (`/settings/account`), Personal details (→ `/profile/edit`), Creator (`/creator/workspace`), Brand (`/brand/application` or brand profile).
2. **General** — Notifications (`/settings/notifications`), Price alerts, Deals, Your videos *(creator-role-only row)*.
3. **Subscription** — Plan & billing (`/settings/billing`) *(row only when eligible/approved)*.
4. **Trust & Safety** — Privacy (`/settings/privacy`), Security (`/settings/security`), Blocked accounts (`/settings/blocked`).
5. **Data & Legal** — Account data (export), Legal (`/settings/legal`), Feedback (`/settings/feedback`), Help (`/help`).
Footer: **Sign out** row → confirm Sheet.

#### F2. Account (`/settings/account`)
Files: `src/features/settings/AccountClient.tsx` (stage machine `home → deactivate-flow → delete-flow`), `ChangeEmailClient`, `LinkedAccountsClient`.
**Sections:** stage **home**: email row (→ ChangeEmail inline stage), linked accounts (Google link/unlink), **Deactivate** CTA, **Delete account** CTA; stage **deactivate**: reason radio list + confirm (reauth) → deactivated; stage **delete**: reasons, type-confirm ("DELETE"), reauth (Google re-login or password), **data export** teaser (request row). Uses `DELETE /api/me/delete` only through the real confirm stage.
**Not-live:** `DELETE /api/me/delete` is a **permanent 410 tombstone** (`AGENTS.md` TODO-021) — never wired from a stale bundle; the real delete path is the 30-day grace flow. Do not "re-enable".

#### F3. Billing (`/settings/billing`)
Files: `src/features/settings/BillingClient.tsx` — largest screen.
**Purpose:** subscription management, checkout, plan grid, Elite request, creator application.
**Sections (account-state branched):**
- `PurchaseStateBanner` — when a checkout is **pending**: processing banner w/ "we'll apply it automatically" (atomic pending columns).
- `priceHero` variants: out-of-uploads (quota exhausted), incomplete checkout recovery, dunning (failed payment → fix payment CTA).
- `CurrentPlanHero` — plan name, status pill, **cycle pills** (renews date, days left).
- `ApplicationChecklist` — for creator applicants: step list of the application (visibility SP1 `hasCreatorCapability`).
- `PlanGrid` — FREE / PRO / GOLD cards (feature bullets, current plan marked, Select CTA → Razorpay checkout API; `ELITE` row 404s **by design**).
- `EliteStrip` — invite-based Elite request card (`POST /api/creator/elite {action:"request"}`); accepted = plan flips after ack checkbox; offered state shows **Accept/Reject** with the warn "no gold or silver will be now longer available" + ack checkbox.
- `ComparisonTable` — plan diff matrix (hidden under `?intent=creator` so a surface never shows two plan lists).
- `CreatorApplication` form — only under `?intent=creator`.
- `ReadOnlyPlans` — when not approved (creators view + application CTA only).
- FAQ accordion.
**Data slots:** plan events from RPC `apply_plan_event` (single writer of `User.plan`/`planStatus` — never write plans elsewhere).

#### F4. Notifications settings (`/settings/notifications`)
**Sections:** push subscribe banner (PushPrompt parity, dismiss) → 4 toggle groups: **Social** (likes/comments/follow), **Shopping** (price drops, deal reminders), **Creator** (upload/update), **Getnayi** (product email, security) — `Switch` rows per toggle; all persist via API.

#### F5. Privacy settings (`/settings/privacy`)
**Sections:** visibility radio rows (Private account / Public), **private likes** toggle (hide liked videos), comments visibility toggle; mobile/creator variants.

#### F6. Security settings (`/settings/security`)
**Sections:** password change (current/new/confirm + strength meter), social-only account variant (hide password fields, show G wrapper), `MfaClient` — 2FA optional (QR enroll + backup codes). Data slots follow admin MFA parity. 

#### F7. Media (`/settings/media`)
Files: `src/features/media/MediaSettingsClient.tsx`.
**Purpose:** creator's video manager ("Your videos").
**Sections:** topbar (back) → list of `Video` rows.
**Row anatomy:** thumbnail, **status chip** (PUBLISHED/PROCESSING/PENDING/FAILED color-coded), title/caption excerpt, stats (views/likes), trailing kebab → **analytics** (`/settings/media/[id]/analytics`) + delete → confirm Sheet. Realtime refresh (one shared channel — do not multi-insert listeners).
**Not-live:** no scheduling row (`AGENTS.md` TODO-001).

#### F8. Media analytics (`/settings/media/[id]/analytics`)
Files: `src/app/(main)/settings/media/[id]/analytics/page.tsx` (server) + `VideoAnalyticsView`.
**Status:** **stale detail — only the unlock state is read today** (`AGENTS.md` debt note). Layout: locked state card (watch-gate) / unlocked: views+likes+retention charts. **Verify file before redesign — spec here is thin on purpose.**

#### F9. Legal hub (`/settings/legal`)
**Sections:** **published documents** list (Privacy Policy, Terms, Cookies, Community Guidelines …) each → `/legal/[slug]`; shows version pill + acceptance state row per doc.

#### F10. Consent & preferences page (`/settings/legal/consent`)
**Sections:** two live switches (Analytics, Session replay) bound to the consent store (`syncLocal` after server confirms — never double-POST); **acceptances history** from `GET /api/legal/status` (doc · version · date list); partner links: `/legal/cookies` toggles. PreferencesDialog stays hidden on this page (§1.6).

#### F11. Blocked accounts (`/settings/blocked`)
**Sections:** search filter field → blocked rows; **Unblock** per row → confirm Sheet.

#### F12. Feedback (`/settings/feedback`)
**Sections:** textarea (min 10 chars, submit disabled until valid) + optional screenshot attach; success toast; delivered to `FEEDBACK_EMAIL` (default support@).

---

### GROUP G — Engagement (3 screens)

#### G1. Activity feed (`/activity`)
Files: `src/features/activity/ActivityClient.tsx` (`ac-*`).
**Sections:** topbar (back, "Mark read" icon) → grouped by day: alert rows {actor, action, thumb, time}. Rows deep-link to video/profile. Unread dot; mark-all button.
**Slot note:** server `Activity` store; paginated `VirtualList`.

#### G2. Alerts / notifications (`/alerts`)
Files: `src/features/alerts/AlertsClient.tsx`.
**Sections:** topbar (back + unread chip) → alert stream, same anatomy as Activity rows but **price-drop/deal** flavors too (alerts upstream vs activity social — observe distinctions in `AlertsClient` before overriding).

#### G3. Saved (`/saved`)
Files: `src/features/saved/SavedClient.tsx`.
**Sections:** tab chips (Videos | Products) → `pf-grid` tiles / ProductCard grid; empty state per tab.

---

### GROUP H — Static / info (6 screens)

Shared `stc-*` shell styles (`src/features/static/static.css`), width 960 family on desktop (per AGENTS: discover/search/trending/category/product/static/upload). Topbar pattern with back + wordmark, centered article body, generous leading.

#### H1. About (`/about`) — mission block, stat trio, "How it works" 3-up, team line, join CTA. No illustrations (typographic).
#### H2. Contact (`/contact`) — 3 channel cards (support email, press, partnerships); each opens `mailto:` or external.
#### H3. Help (`/help`) — FAQ `<details>`-accordion groups (getnayi basics, account, creator) + "Contact support" card. The `/help` FAQ **must not** re-introduce a scheduled-posting Q (removed; see Drift §5).
#### H4. Privacy (public marketing, `/privacy`) — same as legal privacy but ABOUT-landing flavored; either links `/legal/privacy-policy`.
#### H5. Security (public, `/security`) — trust page with **responsible disclosure** (bug-bounty contact, safe-harbor); links `/legal/security-policy`.
#### H6. Pricing (`/pricing`) — public plan cards, ELITE framed as **invite-only** verbiage, FAQ, ~max-w-5xl; CTA → login or `/settings/billing`.

---

### GROUP I — Auth (11 screens)

Shared `src/features/auth/auth.css` (`au-*`): centered `au-shell` card on black, entrance staggered; auth group gates: **no SideNav/BottomNav** (PersistentChrome hide list), no PreferencesDialog (§1.6). Layout `src/app/(auth)/layout.tsx` hosts the 6 core credential routes; the 2 `auth/verify-email` pages live OUTSIDE `(auth)` but are `au-verify*` styled (`src/app/auth/*`).

#### I1. Login (`/login`)
Files: `src/features/auth/LoginForm.tsx` (+ parts). 
**Sections:** brand mark → email + password (Turnstile widget when env keys present) → **primary Sign in** (accent) → divider → **Google** → **OTP fallback step** appears when Turnstile verification fails (email → 6-digit code) → **guest** → footer links (signup, forgot). MFA accounts redirect → `/login/mfa` (ticket-gated). Show/hide password, inline errors, aria-live status.
**Not-live:** NOT a marketing landing — immediate credential surface (landing was removed).

#### I2. MFA challenge (`/login/mfa`)
Files: `MfaChallengeClient` (ticket-handled) — 6-digit code input, verify key gated (5-min pending cookie `gn_admin_mfa_pending` in admin contexts), resend, back to login. Admin TOTP parity (`apps/admin`), but this is the **main-app surface** used for admin sign-in from main (redirect `NEXT_PUBLIC_ADMIN_URL` interplay documented in AGENTS.md).

#### I3. Signup (`/signup`)
Files: `src/features/auth/CreateAccount.tsx`, `SignupFormFields`.
**Sections:** brand mark + one-line value prop → **name / email / password / confirm** → **terms checkbox** (link → `/legal/terms`) → primary **Create account** (Turnstile when env set) → **Google** → forgot-mode variant. On submit → signup analytics event + onboarding.

#### I4. Forgot password (`/forgot-password`)
**Sections:** email field → **Send reset link** → sent-confirmation stage ("check your email", support hint). Supabase GoTrue + ZeptoMail SMTP.

#### I5. Reset password (`/reset-password`)
**Sections:** new password + confirm + strength meter + checklist; invalid/expired token error stage (re-request link).

#### I6. Onboarding (`/onboarding`)
Files: `src/features/onboarding/OnboardingClient.tsx`.
**Sections:** 6 steps UI `au-onb`: 3 welcome slides (marketing statements, skip) → **interests chips** multi-select → **username** claim (availability) → **creator path** single-select (Shop & Discover / Create / For Brands) → dots + **back/skip**; last step completes `enforceFlow` gate (`(main)/layout.tsx:19-21`). No nav chrome (PersistentChrome hide).

#### I7. Delete account request (`/delete-account`)
`au-*` screen, outside routine: info card (30-day grace copy) → confirm CTA mirrors settings flow. Rendered for PWA deep-link parity.

#### I8. Pending deletion (`/account/pending`)
Deletion-interruptus status: "deletion scheduled" countdown, restore CTA, contact support.

#### I9. Reactivation (`/account/reactivate`)
Deactivated → "sign back in restores account" with reactivate CTA and deactivation reason recap.

#### I10. Verify email (`/auth/verify-email`)
`au-verify*`: "check your inbox" staged card + resend; auto-detect on verification success (deep link from email).

#### I11. Verified (`/auth/verified`)
Confirmation layout: success iconography-free plain card ("Email verified — continue to app") → next-step links (onboarding/login). Outside `(auth)` route group; fetched from email query — **auto-handles invalid token states.**

---

### GROUP J — Legal (5 screens)

`lg-*` (features legal CSS) and `stc-*`; DB-driven.

#### J1. Index hub (`/legal`) — published docs list (each row: title, version, last-updated) → child pages.
#### J2. Document view (`/legal/[slug]`) — DB-stored markdown document rows (Heading render, TOC optional), reacceptance-aware ("accept" prompt when requirement pending, PolicyUpdateManager parity).
#### J3. Terms (`/legal/terms`) — 5 accordion sections (hero + terms body from redlines; static SSR mirror of DB version).
#### J4. Community guidelines (`/legal/guidelines`) — same accordion pattern + enumerated violations.
#### J5. Cookies (`/legal/cookies`) — **interactive consent categories** (toggleable switches per Analytics/necessary replay categories) + **JSON cookie export** action; writes back into the same consent store (link both ways from `/settings/legal/consent`).

---

### GROUP K — Status surfaces

#### K1. Maintenance (`/maintenance`) — under-maintenance page (brand mark + copy; 503 from `MAINTENANCE_MODE` or `AppSetting`), verbatim from `src/app/maintenance/page.tsx`.
#### K2. Offline (`/offline`) — PWA offline fallback (icon + "You're offline" + retry), shown by `OfflineIndicator` navigation to `/offline` or SW catch.
#### K3. not-found (404) — `src/app/not-found.tsx`, global boundary screen, full page incl chrome.
#### K4. error (500) — `src/app/error.tsx`, global boundary screen ("something's wrong", reset attempt).

---

## 3. Totals

Counting rule (recap §1): `page.tsx` files = 66; **`/` + `/feed` = one screen** (−1) and **`/become-creator` = pure redirect, not a screen** (−1, noted below) → **64 real screens**; plus the two global boundaries (404, 500) = **66 renderable surfaces**.

| Group | Screens | Members |
|---|---|---|
| A Feed | **1** | `/` + `/feed` |
| B Discover & search | **11** | discover, search, search/results, trending, deals, categories, category/[id], hashtags, h/[tag], product/[id], best/[slug] |
| C Video | **2** | video/[id], video/[id]/comments |
| D Upload | **1** | upload |
| E Profiles & identity | **10** | profile, profile/edit, profile/following, profile/followers, u/[username], creator/[id], brand/[id], brand/application, creator/setup, creator/workspace |
| F Settings | **12** | settings hub, account, billing, notifications, privacy, security, media, media/[id]/analytics, legal, legal/consent, blocked, feedback |
| G Engagement | **3** | activity, alerts, saved |
| H Static / info | **6** | about, contact, help, privacy, security, pricing |
| I Auth | **11** | signup, login, login/mfa, forgot-password, reset-password, onboarding, delete-account, account/pending, account/reactivate, auth/verify-email, auth/verified |
| J Legal | **5** | legal hub, legal/[slug], legal/terms, legal/guidelines, legal/cookies |
| K Status | **2** (+2 boundaries) | maintenance, offline (+404, +500) |
| **TOTAL real screens** | **64** | +2 global boundaries = 66 surfaces |

**Entry-point note (not counted as a screen):** `/become-creator` 302-redirects → `/settings/billing?intent=creator` (`src/app/(main)/become-creator/page.tsx`). Keep the route alive for old links; render no UI.

---

## 4. Global chrome × device matrix

| Chrome element | Mobile <768 | Tablet 768–1023 | Desktop ≥1024 |
|---|---|---|---|
| SideNav `sh-sidenav` (232px) | hidden | **shown** | shown |
| BottomNav `sh-nav` | **shown** (63px + safe area) | hidden (`chrome-bottom display:none`, `shell.css:38`) | hidden |
| PersistentChrome height capture | BottomNav height | 0 | 0 |
| Content column `.sh-main` | 520px centered | `sh-root` padded-left 232px; content free | same + width caps (960/720 family) |
| Feed stage | full-bleed + `fn-dock` | 440px stage + `fn-dock` below 952px viewport; `fn-dt-right` rail when content ≥720px (M17) | 440px stage + `fn-dt-right` rail ≤340px |
| Sheets (`ui-sheet-panel`) | bottom, drag-dismiss | left-offset 232px, no drag | left-offset 232px, no drag |
| Toasts `ui-toast-wrap` | above BottomNav | left-offset 232px | left-offset 232px |
| Composer `vp-cm-composer-wrap` | plain | left-offset 232px | left-offset 232px |
| Pull-to-refresh `.ptr` | on | on | hidden (`shell.css:244`) |
| `/video/[id]` stage cap | full-width 9:16 at top of column | capped stage, 16px radius, centered | capped stage `max-width: calc((100dvh − 48px) × 9/16)`, 16px radius, centered |
| Splash / offline / install prompts | all device classes | all | all (install prompt iOS-only variants) |

---

## 5. Doc-drift notes (things an implementer MUST NOT "fix")

1. **`/` vs `/feed`:** two routes, one screen. `/feed` sits outside `(main)` and renders its own chrome (`FeedNextClient` → `<SideNav/>`); `.sh-sidenav` fallback `var(--sh-navcol, 232px)` is load-bearing — never inline the value in a way that breaks that var.
2. **Admin is NOT part of the app:** `src/app/admin` is an empty directory; `/admin*` routes 307 to `NEXT_PUBLIC_ADMIN_URL` (falls back to 404 when unset in local dev). Real admin app: `apps/admin` (separate Vercel project). Admin screens are **out of scope** of this document.
3. **Landing / waitlist / A–B are data-only:** no landing page exists; `src/app/page.tsx` IS the feed. `GET /api/waitlist`, `GET /api/weekly`, `landing_view` events, and the `getnayi:ab-variant` cookie machinery still function but have no in-app caller (admin consoles read historical rows). Don't "re-activate".
4. **Scheduled posting does NOT exist** (`TODO-001`): the DB columns and `p_scheduled_at` RPC arg remain, but no picker/FAQ/cron flips pending → published. The upload flow passes `p_scheduled_at: null` explicitly.
5. **`ConsentBanner` → `PreferencesDialog` (2026-10-06):** older docs reference the banner; the live gate is the dialog (§1.6). Stale references to `ConsentBanner.tsx` may exist in memoized docs.
6. **`DELETE /api/me/delete` 410 tombstone:** stale PWA bundles must never reach the hard-delete path; grace-window flow only (`TODO-021`).
7. **E caps & counts conflict with old habits:** 1120px and 5-column grids were removed deliberately — do not reintroduce them. Breakpoints ONLY 768/1024 for composition.
8. **Legacy names on the CSS map:** creator pages use `cr-*`, brand `br-*`, operate `op-/ac-*`. Feature families have their own stylesheet file; check the right file before adding a class.
9. **`Cron plan rule` affects deployment not screens** — `vercel.json` crons must match plan tier; not a UI concern but protected by `npm run verify:crons`.
10. **`/best/[slug]`, `/legal/[slug]`, `/h/[tag]`, `/u/[username]`, `/category/[id]`, `/brand/[id]`, `/creator/[id]`, `/product/[id]`, `/video/[id]`, `/video/[id]/comments`, `/settings/media/[id]/analytics` are **dynamic routes** — each is one screen archetype. 404 state per each is part of the screen spec.
