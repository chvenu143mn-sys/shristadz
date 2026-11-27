# Part 03 — Main App: Complete Interaction Tree

> **Version:** 2026-10-20 (re-verified 2026-11-14) · **Scope:** every interactive element in the **main app** (`src/app/` — excluding `apps/admin/`, see Part 04), screen by screen, recursively: chrome, sheets, dialogs, menus, inline toggles, empty-state CTAs, keyboard, gestures, and every confirm dialog.
> Written so another agent can implement every click from this file alone. Doc-vs-code mismatches are flagged at the end under **Doc drift notes** (code wins).

> **Reconciliation (2026-11-14, EGM consolidated review):** code is the source
> of truth. Verified corrections to statements in this file:
> - `StuckUserDetector` was **absent** at review time (the idle-stuck overlay
>   did not exist) — built on 2026-11-14 to this row's spec:
>   `src/components/pwa/StuckUserDetector.tsx` (idle 90s, excludes feed/playback
>   surfaces, `stuck:reload` report, mailto feedback, Esc/X dismiss), mounted
>   via `PwaDeferred` in the root layout. The row below is now accurate.
> - `Saved` is **not** a SideNav item or BottomNav tab: `NAV_ITEMS`
>   (`src/lib/navigation.ts`) is Home/Discover/Deals/Activity/Profile; Saved
>   renders once as the SideNav foot link. Drift note #5's "renders twice"
>   is itself wrong.
> - `POST /api/me/email` does not exist — the endpoint is `POST /api/auth/change-email`;
>   `CreatorWorkspaceClient.tsx` does not exist (workspace client lives in
>   `StudioShell/StudioOverview/VideosTab/AllVideos.tsx`); `HIDE_ON` lives in
>   `src/lib/navigation.ts`, not `PersistentChrome.tsx`.
> - The "Following" anonymous gate is a **server redirect** to
>   `/login?redirect=/feed?tab=following` (the AuthSheet variant is not used);
>   the Saved duplication row in §1.1 is a single footer link.
> - "View analytics" on own profile resolves to the analytics hub; the
>   per-video route (`/settings/media/[id]/analytics`) is the video-context
>   target and is Pro-gated — treat the gate note as authoritative.
> - Rows marked `⚠`/"code truth" are **deferrals**, not implemented specs;
>   treat this file as an annotated index, not a standalone build source.

---

## Legend

| Marker | Meaning |
|---|---|
| ★ | Primary CTA of the surface (single vermillion) |
| ⟨cond⟩ | Conditionally rendered — gating stated inline: `⟨creator⟩` = `canUpload` = `hasCreatorCapability` = `role∈{CREATOR,ADMIN} OR (BRAND ∧ approved CreatorApplication)`; `⟨auth⟩` = signed-in only; `⟨own⟩` = own content only; `⟨plan⟩` = paid-plan entitlement |
| → | navigates to |
| ⤴ | opens external link (new tab; wrapped by `openStoreLink`/`openExternalUrl` with noopener) |
| 🔔 | fires an analytics event (name in italics, e.g. *store_click*) |
| ⚠ | toast/inline feedback message quoted as in code |
| 📟 | screen-level state, not a control |

**Column format for every interaction table:** `Element | Where | Control | Action | Destination | Confirm/notes`.

Fit/limits kept verbatim: comments **600 chars**, caption **280 chars**, hashtags **≤100 tags**, feedback **1500 chars**, bio **150**, question **500** (min 5).

---

## §0 Shared interaction primitives (the contract every screen reuses)

`Files: src/lib/ui/Sheet.tsx · src/lib/ui/Toast.tsx · src/lib/ui/CouponCopy.tsx · src/lib/ui/Button.tsx · src/hooks/useBack.ts · src/components/navigation/BackAnchor.tsx · src/features/legal/UniversalBack.tsx · src/lib/open-store.ts · src/lib/batch-events.ts (enqueueEvent)`

| Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|
| Sheet | every bottom sheet (comments, product, share, report, auth, publishing dialogs, deal composer, retries, confirmations) | native `<dialog>` panel (`showModal`) w/ drag handle | Drag handle down ≥96px or with velocity >0.5 → closes; flick up rubber-bands 0.25× | closes sheet | Native backdrop/overlay click + `Esc` (`onCancel`) close; opens with haptic `sheetOpen`, the browser focuses the first focusable control; body scroll locked while modal; keyboard inset padding `--kb-h`; focus returns to the captured trigger on close |
| Toast | app-wide `ui-toast-wrap` (top-right on desktop ≥768, clears SideNav at 232px) | status banner, swipeable | Auto-dismiss: success/info **2200ms**, error **3500ms**; tap, `Enter`/`Space`/`Esc`, or horizontal swipe >72px dismisses (haptic `dismiss`) | none | Variants: ✅ Check (green), ⚠ AlertCircle (red), ℹ Info (gray) |
| CouponCopy | product dock, product sheet, desktop rail, product page | dashed pill button with `Copy`→`Check` icon | Writes code to clipboard (fallback `execCommand`); *coupon_copy* enqueued when `videoId+productId` present | clipboard | Label morphs code → "Copied" for 1600ms; failure → toast ⚠ "Copy this code manually: <code>" |
| useBack(fallback) | every Back button (except legal `UniversalBack` & `BackAnchor` users) | pop-history back | `window.history.length ≤ 1` → `router.push(fallback)` instead (default `/feed`) | back or fallback | Deliberate: deep links never trap/exit the app |
| BackAnchor | server-rendered pages (/best/[slug] topbar) | `<a href>` styled back | `preventDefault` + `useBack(href)` pop | href as fallback | Exists so copy-link/open-in-tab still has a real href |
| UniversalBack | `/legal`, `/legal/[slug]` topbar | ChevronLeft button | Back if same-origin referrer or history; else `push(fallback)` (default `/legal`) | back or `/legal` | |
| openStoreLink(url, productId) | all Shop CTAs | external open | *store_click* fired → `window.open(url, target="_blank", noopener)` | store site | |
| openExternalUrl | creator socials | external open | new tab, noopener | social site | |
| Unread badge | SideNav "Activity", BottomNav "Activity", home-screen icon | badge span `99+` cap | count from `useUnreadCount()` (resubscribes on `gn:notifications-read` events) | none | `AppBadge` mirrors count to `navigator.setAppBadge(min(count,99))` / clears at 0 |
| haptics | all chrome/nav taps, toasts, sheets | `select()` on nav links, `toggle()` on pill CTAs, sheet open/close, toast success/error | none | none | Web Vibration API where supported |

---

## §1 Global chrome (renders on every non-auth route)

`Files: src/components/navigation/{PersistentChrome,BottomNav}.tsx · src/app/(main)/layout.tsx · src/components/flow/AppBoot.tsx · src/components/pwa/{OfflineIndicator,PullToRefresh,AppUpdater,PwaPrompts,StuckUserDetector,AppBadge}.tsx`

### 1.1 SideNav — tablet + desktop (≥768px), `sh-sidenav`, 232px column

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Brand mark + "Getnayi" | top of sidebar | Link `sh-sidenav-brand` | go home | → `/feed` | aria-label "Getnayi home" |
| 2 | Home | list | Link (+ haptic select) | open feed | → `/feed` | active state matches `/feed` & `/` |
| 3 | Discover | list | Link | open browse | → `/discover` | active on `/discover/**` |
| 4 | Saved | list | Link | open saved grid | → `/saved` | |
| 5 | Activity | list | Link | open activity inbox | → `/activity` | unread badge overlay (`99+` cap) from `useUnreadCount` |
| 6 ★ | Deals (pill) | bottom of sidebar | Link `sh-sidenav-cta` (+ haptic toggle) | open deals | → `/deals` | icon-only primary styling |
| 7 | Saved (foot link) | footer strip | Link | open saved | → `/saved` | duplicate affordance of #4 (both render in code) |

Active-state law: `/u/[username]` and `/creator/[id]` highlight... (see 1.2 — alias map applies to both navs; SideNav list has no Profile item, aliases only affect BottomNav).

### 1.2 BottomNav — mobile (<768px), `sh-nav`, rendered once per app route by `PersistentChrome` (`.chrome-bottom`)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Home | tab 1 | Link (+pop animation on activate) | open feed | → `/feed` | |
| 2 | Discover | tab 2 | Link | open browse | → `/discover` | |
| 3 ★ | Deals | center pill, icon-only | Link `sh-nav-cta` (haptic toggle) | open deals | → `/deals` | |
| 4 | Saved | tab 4 | Link | open saved | → `/saved` | |
| 5 | Activity | tab 5 | Link | open activity | → `/activity` | `sh-nav-badge` unread count, `99+` cap |
| 6 | Profile | tab 6 | Link | open own profile | → `/profile` | |

Active-alias law (`ACTIVE_ALIASES`): `/u/**` and `/creator/**` light the **Profile** tab. Hidden entirely by `PersistentChrome` on: `/login*`, `/signup`, `/forgot-password`, `/reset-password`, `/onboarding`, `/verify-email` ⚠(route doesn't exist), `/auth/**`, `/admin/**`, `/video/[id]`, `/upload/share`. Publishes measured height to `<html data-chrome-bottom>` + `--chrome-h` so sheets/docks clear the real nav (height 0 at ≥768).

### 1.3 Global overlays (mounted app-wide, in render order of the (main) layout)

| # | Element | Trigger | Control | Action | Notes |
|---|---|---|---|---|---|
| 1 | AppBoot recovery dialog | fetch `/api/flow/state` fails after soft retry (6s prod) or hard timeout 9s | full-screen alertdialog | `Try again` (vermillion) retries boot; `Continue to feed` → /feed; `Sign in` → /login (hidden when `status=UNAUTHENTICATED`) | 📟 otherwise renders nothing; copies: "We couldn't load your account" / "We couldn't reach Getnayi." / "This is taking longer than expected." |
| 2 | OfflineIndicator pill | `offline` event or `!navigator.onLine` confirmed after 1500ms | status pill (top, non-interactive) | none — "Offline — some videos may be unavailable" | on reconnect shows green "Back online" pill for 2500ms |
| 3 | PullToRefresh spinner | touch-drag ≥72px at top (blocked on /feed,/video,/upload,auth,/admin,/offline and inside `.fn-sheet`/`.ui-sheet-panel`/`[data-no-ptr]` surfaces) | odometer arrow → spinner | `router.refresh()` of current route; 650ms min spinner | Modifier 0.45×, max pull 96px |
| 4 | Toasts (§0.2) | any `toast()` call | see §0 | | |
| 5 | StuckUserDetector card | `useStuckDetection` idle prompt (excludes feed/playback surfaces) | alertdialog (non-modal, no autofocus) | **Reload page** → `window.location.reload()` (reports *stuck:reload*); **Send feedback** → `mailto:support@getnayi.com?subject=Feedback — stuck on <path>`; **X / Esc** dismisses | copy: "Seem stuck?" / "Nothing has happened for a while on <path>. Want to reload, or tell us what went wrong?" |
| 6 | PreferencesDialog (consent) | 700ms after mount when undecided — see §26.1 | dialog | Accept all / Save choices / Only necessary | Never blocks on credential pages; always dismissible (×, Escape, backdrop). Yields while `PolicyUpdateManager` holds a blocking reacceptance |
| 7 | InstallPrompt (PWA) | `isEngagedForInstall()` — 3 videos watched or first like, never timer-driven; hidden forever after install | bottom sheet | see §26.2 | suppressed by `getnayi-pwa-installed`; dismiss TTL 7d via `getnayi-pwa-dismissed-at` |
| 8 | PushPrompt | signed in + subscription complete + engaged + permission "default" + not recently dismissed | bottom sheet | see §26.3 | |
| 9 | AppUpdater | new build id while tab hidden & idle | none | silent reload, then one-shot toast ⚠ "App updated to the latest version" | not user-facing otherwise |

### 1.4 Route-level chrome exceptions

- `/feed` lives OUTSIDE the `(main)` group (`src/app/feed/`) but renders the same feed UI and its own flow gate; SideNav renders outside `.sh-root` there (§2).
- BottomNav hidden on the auth group and `/video/[id]` — those screens own their chrome (§3, §22).
- /upload/share is a PWA share-target hop to /upload (§20.8).

---

## §2 Feed — `/` and `/feed` (same component; `/feed` sits outside the `(main)` group with its own gate)

`Files: src/app/feed/page.tsx (+ layout.tsx) · src/app/page.tsx · src/features/feednext/FeedNextClient/index.tsx (+ parts FeedSnap/FeedSheets/FeedChrome, interactions.ts) · components: TopBar, ActionRail, CreatorBlock, ProductDock, ProductSheet, CommentsSheet, AuthSheet, FeedDesktopSide (all under src/features/feednext/components/) · ShareSheet: src/components/ShareSheet/index.tsx + parts/ShareActions.tsx + lib/shareTargets.tsx · ReportSheet: src/components/ReportSheet.tsx + lib/report-reasons.ts`

📟 Entry params: `?v=<videoId>` snaps to that video; `?tab=following` selects the Following tab (anonymous → server `redirect /login?redirect=/feed?tab=following`); `?product=<intent>` forwards a product-surface intent; `?src=<ref>` records a *referral_visit* event server-side (not a control).

### 2.1 TopBar

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | "For you" tab | top bar | segmented tab | switch to personalized feed (rescroll, keep position state) | same | active pill styling |
| 2 | "Following" tab | top bar | segmented tab | switch to following feed | same | ⚠ anonymous features may reveal the AuthSheet intent on tap too |

### 2.2 Video stage (FeedSnap)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Snap-scroll video pager | stage | vertical snap scroll (mouse wheel/trackpad/swipe; whole-surface scroll) | prev/next video; autoplay with sound per feed rules; paused when offscreen | same | tracks *view* on entry + *progress* heartbeats while watching; first credited heartbeat fires one-shot *first_watch* |
| 2 | `fn-fresh-pill` | top center under tabs | pill button | refresh the feed (refetch + snap to first video) | same | appears on staleness ⚠ exact trigger condition not pinned |

### 2.3 ActionRail (right edge of each video)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Like | rail | Heart button | optimistic toggle like/unlike; count refresh | same | 🔔 *like*; ↓ anonymous → AuthSheet (gate) |
| 2 | Comments | rail | MessageCircle button | open comments sheet | §2.6 | count below icon |
| 3 | Save | rail | Bookmark button | optimistic save/unsave; count refresh | same | 🔔 *save*; toast ⚠ "Video saved"; anonymous → AuthSheet |
| 4 | Share | rail | Share2 button, label "Share" | open share sheet | §2.7 | |
| 5 | Report | rail | Flag button, label "Report" | open report sheet | §2.8 | |
| 6 | Sound | rail | Volume2/VolumeX button, label "Sound" | mute/unmute the snap feed (global audio state) | same | synced with keyboard `m`; mirrors watch page |

### 2.4 CreatorBlock (bottom-left overlay)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Avatar + @username row | overlay | button/link | open creator page | → `/creator/<userId>` (public `/u/<username>` variant renders from feed too — ⚠ which exact dest per context kept as code truth: CreatorBlock links the video's user profile) | 🔔 *profile tap* events not asserted |
| 2 | Follow / Following | under name | pill button `ua-follow`-style | toggle follow (optimistic; disabled while busy) | same | 🔔 *follow*; own video → hidden |
| 3 | Caption + hashtags | overlay | text | hashtags inline-link the hashtag pages (→ `/h/<tag>`) → see §10.2 | | |
| 4 | "More" toggle | when caption > clamp | text button | expand/collapse caption | same | aria-expanded |
| 5 | View analytics pill ⟨own⟩ | overlay | pill button | open per-video analytics | → `/settings/media/[id]/analytics` | §21.8 (Pro-locked page) |

### 2.5 ProductDock (in-video, mobile + tablet) & product rail (desktop)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Product card swiper `fn-dock` | lower overlay | horizontal swipe/pager | flip between tagged products (≤N cards per video) | same | autocycle exposure → 🔔 *product_impression* |
| 2 | Shop (per-card ★) | card CTA | round button "Shop" | open product sheet | §2.6 | 🔔 *product_tap* (source dock) |
| 3 | Coupon pill | card | CouponCopy (§0) | copy code | clipboard | 🔔 *coupon_copy* |
| 4 | Desktop product panel `.fn-dt-right` | container-driven (M17): renders when feed row has ≥720px content (viewport ≥952px) | panel beside 440px stage | product carousel: main ★ button opens store, "View product" button opens product page, "View all N products" expands/rests | ⤴ store / → `/product/[id]` | 🔔 *store_click* from panel; dock hidden by CSS when rail present; below 952px viewport products return to the dock |

### 2.6 ProductSheet (bottom sheet)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Product chips | header row | chip selector (multi-product videos) | switches the sheet body to that product | same | 🔔 *product_open* per productId on open/switch |
| 2 | Hero media | sheet | image/thumbnail | view only (no action asserted) | | |
| 3 | Price + title | sheet | read-only | display price (₹) and MRP if present | | |
| 4 | Coupon row | sheet | CouponCopy (§0) | copy coupon | clipboard | 🔔 *coupon_copy* |
| 5 | Store CTA ★ | sheet | filled button with label per seller config | 🔔 *store_click* → external store | ⤴ store URL | caption: "You'll complete your order on <domain>" |
| 6 | Clicks count `N store clicks` | sheet | read-only | social proof for the store CTA | | fetched live `/api/products/[id]/clicks` |
| 7 | View product | sheet | text button | open the full product page (detail, QA, dupes) | → `/product/[id]` | |

### 2.7 ShareSheet (bottom sheet, then optional second panel)

`Files: src/components/ShareSheet/index.tsx · parts/ShareActions.tsx · src/lib/shareTargets.tsx — sharing records 🔔 *share* via POST /api/videos/[id]/share with channel meta`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Copy link | share grid | icon target | copies `https://getnayi.com/video/<id>` style link; 🔔 *share* channel copy | clipboard | ⚠ toast "Link copied" |
| 2 | WhatsApp | share grid | icon target | open `wa.me` web share with link; 🔔 *share* | ⤴ WhatsApp | |
| 3 | Telegram | share grid | icon target | `t.me/share/url` | ⤴ Telegram | |
| 4 | X / Twitter | share grid | icon target | intent tweet | ⤴ X | |
| 5 | Messages | share grid | icon target | `sms:?&body=` link | OS messenger | |
| 6 | Email | share grid | icon target | `mailto:?body=` link | mail client | |
| 7 | More | share grid | icon target | OS native share (`navigator.share`) when available | OS sheet | |
| 8 ↓ | Second panel (ShareActions, replaces grid) | same sheet | view | shows after choosing a target (or directly via actions) | | |
| 9 | Save (watermarked download) | actions | button | downloads video with creator watermark | file download | |
| 10 | Save Video | actions | button | ⚠ toast only — **stub, no server action wired** | none | doc-drift: appears actionable but only ends in toast |
| 11 | Not Interested | actions | button | ⚠ toast only "We'll show fewer videos like this" — **stub, no preference written** | none | doc-drift |
| 12 | Report | actions | button | open report sheet | §2.8 | |
| 13 | Cancel | actions | button | closes sheet | closes | |

### 2.8 ReportSheet (unified, 3 steps)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Reason list | step 1 | radio row set from `REPORT_REASONS` | select report reason, Continue | step 2 | standard + copyright variants share list |
| 2 | Details | step 2 | textarea + optional URL field (copyright variant requires URL + explanation; shows fake "proof upload" button ⚠ hanging behavior) | add context, Continue | step 3 | |
| 3 | Submit | step 3 | button | POST report → 401/409 handled (sign-in / already-reported toasts) | closes; toast ⚠ "Report submitted" (expires 48h per copy) | |

### 2.9 CommentsSheet

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Comment list | sheet body | virtualized/scroll list | shows username, text, timestamp | | loading + error "Retry" row |
| 2 | Composer | sheet footer | input + Post send button | add comment (600 chars max, char counter); draft stashed if you leave; unauthorized → AuthSheet | same | 🔔 *comment* |
| 3 | Retry | error state | button | re-fetch comments | same | |

### 2.10 AuthSheet (feed gate)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Intent copy + buttons | bottom sheet | view → primary/secondary buttons | carries one of 7 intents (like / save / comment / share / follow / download / report-family) with copy per intent | → `/login?redirect=<origin+query>` | after auth, resolver returns the user to the exact video/sheet state |

### 2.11 EndCard (end of a video's autoplay loop)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | "Watch again" | end overlay | button | replay current video | same | |
| (2) | Creator/product prompts per endcard config | overlay | buttons | open creator/profile or product sheet | | ⚠ variants exist in render tree; treat as conditional |

### 2.12 Feed keyboard shortcuts (no sheet open)

| Key | Action |
|---|---|
| `j` / `↓` | next video |
| `k` / `↑` | previous video |
| `m` | mute/unmute |
| `l` | like |
| `space` | play/pause |
| `Esc` | close open sheet |

### 2.13 Feed sheet stack (nesting law, recursive)

| From | Can open | Returns |
|---|---|---|
| Video rail | Comments / Product / Share / Report / Auth | each is its own sheet; only one at a time |
| ShareSheet → Report | ReportSheet layered intent | cancel returns to share context |
| Any gate on anonymous tap | AuthSheet | after login feed returns to the same video/sheet |

---

## §3 Watch page — `/video/[id]`

`Files: src/app/(main)/video/[id]/page.tsx (+ comments/page.tsx) · VideoPlayerClient/* · PersistentChrome hidden here (§1.2)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back (ChevronDown) | top bar | icon button | returns to feed at that video | → `/feed?v=<id>` via `useBack` | |
| 2 | #category pill | top bar | chip | open category page | → `/category/<slug>` | |
| 3 | Player surface | stage | HLS player (hls.js dynamic import) | tap toggles play/pause; auto retry + manual retry control on stream error | same | *view* + *progress* heartbeats |
| 4 | Sound toggle | player | icon button | mute/unmute | same | |
| 5 | Caption + hashtags | below title | text | hashtag → `/h/<tag>` | | |
| 6 | Meta row: views + likes | under caption | read-only | social proof line | | |
| 7 | Creator panel toggle | row | avatar/name button | expand panel with creator info + "View profile" | → `/creator/<id>` | |
| 8 | Like | actions | Heart | toggle like; count updates | same | 🔔 *like*; anonymous → auth redirect `/login` |
| 9 | Save | actions | Bookmark | toggle save | same | 🔔 *save* |
| 10 | Comments → | actions | MessageCircle | pill navigates to route-driven comments | → `/video/[id]/comments` | count on pill |
| 11 | Share (copy link) | actions | Share2 | copies link + count; 🔔 *share* | clipboard | ⚠ toast "Link copied" |
| 12 | Report | actions | Flag | open unified ReportSheet | §2.8 | |
| 13 | Product tag row | lower area | chip(s) per tagged product | open product detail | → `/product/[id]` | multiple chips per video supported |
| 14 | Pagination heartbeat | page | passive | resume progress from heartbeat when returning | same | |

## §4 Discover

`Files: src/app/(main)/discover/page.tsx · src/features/discover/DiscoverNext.tsx`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top bar | ChevronLeft | pop history | useBack | |
| 2 | Search bar | top | field (read-only entry) | Enter/submits query | → `/search/results?q=<q>` | focus opens keyboard; icon = Search |
| 3 | Category tiles | rail | ≤6 tile buttons | open category | → `/category/<slug>` | overflow → "Deals" cat chip? ⚠ Deals chip shows in Discover rail per code (`"Deals" cat`) — treat as conditional |
| 4 | "Top 10 this week" hero | section | video cards | open video in feed | → `/feed?v=<id>` | grid/rails layout |
| 5 | "Shop the look" rail | section | product card CTA | open product page | → `/product/[id]` | "See all" → `/trending` |
| 6 | "Fresh drop" tan | section | CTA | open categories | → `/categories` | |
| 7 | "Creators to follow" rail | section | creator card | open creator page | → `/creator/[id]`; "See all" → `/search?tab=creators` | useFollow visual only — follow lives on destination pages |
| 8 | Empty state | section 📟 | CTA per `COPY.discoverEmptyTitle/Sub` | none asserted server-side | | |

## §5 Search — `/search` (redirect) + `/search/results`

`Files: src/app/(main)/search/page.tsx (redirect) · src/app/(main)/search/results/page.tsx → src/features/search/SearchNext.tsx`

📟 `/search?q=x` redirects to `/search/results?q=x` (no UI). `/search?tab=creators` deep link opens the creators tab.

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Tabs | top | all / videos / products / hashtags / creators / brands | switch result tab; state in URL | same | |
| 2 | Search field | top | input, 300ms debounce | type → live results | same | Enter commits; recent list push |
| 3 | Recents | empty state | list rows (cap **8**, stored in `getnayi:search-history`) | tap → re-run query; per-row X removes; Clear all removes all | same | |
| 4 | Trending searches | empty state | static chips | open that query's results | same | |
| 5 | Video result | results | VideoCard | → `/feed?v=<id>` | | |
| 6 | Product result | results | ProductCard — direct "View store" affordance | ⤴ openStoreLink | 🔔 *store_click* from card | |
| 7 | Hashtag result | results | chip row | → `/h/<tag>` | | |
| 8 | Creator result | results | CreatorCard | → `/creator/[id]` | | |
| 9 | Brand result | results | BrandCard | → `/brand/[id]` | | |
| 10 | Infinite scroll sentinel | results bottom | passive | fetch next page | | error → Retry row |
| 11 | Retry | error 📟 | button | re-run last query | same | |

## §6 Trending — `/trending`

`Files: src/app/(main)/trending/page.tsx · src/features/trending/TrendingNext.tsx`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top bar | ChevronLeft `tr-backbtn` | pop; fallback `/discover` | | |
| 2 | "Trending now" video card | grid → video | 6 cards | open in feed | → `/feed?v=<id>` | |
| 3 | "Trending products" card | grid | ≤4 cards | open product page | → `/product/[id]` | |
| 4 | "Top creators" rail item | horizontal | avatar+name | open creator page | → `/creator/[id]` | |
| 5 | "Top brands" rail item | horizontal | logo+name | open brand page | → `/brand/[id]` | |
| 6 | Retry | load error 📟 | vermillion button | `router.refresh()` | same | copy: "Something went wrong" / "Trending couldn't load. Check your connection and try again." |
| 7 | Empty 📟 | no videos | — | reading empty state | | copy: "Nothing trending yet" / "Videos with the most likes land here first." |

## §7 Categories — `/categories`

`Files: src/app/(main)/categories/page.tsx (+ CategoriesClient.tsx)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top bar `ct-topbar` | ChevronLeft | pop history | useBack | |
| 2 | Category card | grid `ct-grid` (sorted by videoCount) | image/emoji tile + "N videos" | open category | → `/category/<slug>` | emoji fallback per `CATEGORY_ICONS` map |
| 3 | Empty 📟 | no categories | — | — | | copy: "No categories yet" / "Categories will appear here as creators tag their videos." |

## §8 Category detail — `/category/[id]`

`Files: src/app/(main)/category/[id]/page.tsx (+ CategoryClient.tsx)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top bar | ChevronLeft | pop | useBack | |
| 2 | Sort button `Popular ▾` | top right | dropdown toggle → scrim + listbox | options: Popular / Latest / Price: Low to High; picks re-sort client-side | same | aria listbox; scrim click / selection closes |
| 3 | Video tile | grid `ct-card` | poster + creator avatar + product title · ₹price · likes | open watch page | → `/video/[id]` | |
| 4 | Upload CTA ⟨creator⟩ | empty state | `COPY.categoryEmptyCta` = "Upload a video" | → `/upload` | | title "Nothing here yet", sub with category name |
| 5 | Not-found 📟 | unknown slug | "Go back" button | pop | | |

## §9 Deals — `/deals`

`Files: src/app/(main)/deals/page.tsx · src/features/deals/DealsClient.tsx (+ loadDeals.ts)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top bar `dl-topbar` | ChevronLeft | pop (fallback /feed) | | inline goBack (history ≤1 → /feed) |
| 2 | Category chips | under topbar, role=tablist | "All" + category chips | refetch `/api/deals?category=<id>&limit=24`; loading skeleton ×8 | same | active chip state |
| 3 | Deal card media | card | image + badge "% off" + "Ends soon" (when <72h left; recheck every 30s while visible) | — | | |
| 4 | Deal card body | card | title, sale ₹/MRP, brand row | — | | |
| 5 ★ | "Open deal" | card CTA | button | 🔔 *deal tap* — `trackDealTap(id,"deals_page")` + POST `/api/deals/[id]/tap` → openStoreLink | ⤴ store | |
| 6 | Try again | load error 📟 | button | re-run `load(category)` | same | copy: "Couldn't load deals" / "Something went wrong on our side." |
| 7 | Empty 📟 | no items | — | — | | copy: "No deals right now" / "Brands drop offers here — check back soon, or browse Discover for products in videos." |

## §10 Hashtags

### 10.1 Explore — `/hashtags`

`Files: src/app/(main)/hashtags/page.tsx → src/features/hashtags/HashtagExploreNext.tsx`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top bar | ChevronLeft | pop; fallback `/discover` | | |
| 2 | Search field | top bar | input, 300ms debounce, single-flight, 10s timeout | live-filter hashtags; Enter or topbar Search button records query to recents | same | Clear (X) button resets; result mode shows "Results for “q”" |
| 3 | Trending hashtags grid | default mode | `TrendingCard` (#tag · N videos) | open hashtag page (records current query to recents) | → `/h/<tag>` | |
| 4 | Recents chips | default mode | chip rows (Clock icon), per-row X (aria "Remove <q>") | re-run / remove; "Clear all" wipes | same | storage `getnayi:search-history`, cap 8 |
| 5 | Infinite scroll | both modes | sentinel, 200px margin | next page (≤20/page) | | |
| 6 | End of list 📟 | no `hasNext` | — | "End of hashtags" / "End of results" divider | | |
| 7 | Try again | both error states 📟 | button | `retryToken++` re-fetch | same | copy: "Couldn't load hashtags" / "Search failed" |
| 8 | No hashtags yet / No hashtags found 📟 | empties | — | second offers "Clear search" button | same | empty copy: "No hashtags yet" / "Be the first to tag a video with a hashtag." |

### 10.2 Hashtag detail — `/h/[tag]`

`Files: src/app/(main)/h/[tag]/page.tsx (server component, sort/cursor in URL)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back `← Back` | top bar | Link (`sr-back`) | push to `/discover` (plain link, not pop — ⚠ differs from most screens) | → `/discover` | |
| 2 | Sort tabs | under header | "Top Posts" / "Recent Posts" Links (`sr-tab`) | reload page with `?sort=top/recent` | same (URL) | |
| 3 | Video tile | grid `sr-card` | poster + creator line | open in feed | → `/feed?v=<id>` | |
| 4 | Load more | bottom | form-submit button (GET, carries cursor+sort) | next ≤20 results server-rendered | same (URL) | |
| 5 | Create a video ⟨creator⟩ | empty state | Link `sr-tab` | → `/upload` | | copy: "No videos yet" / "No videos have been tagged #tag. Be the first to post!" |
| 6 | Related hashtags | footer | `#tag (N)` chips | open that hashtag | → `/h/<tag>` | stats row also shows views + top creator (read-only) |
| 7 | Error 📟 | load fail | — | fatal empty state | | copy: "Something went wrong" / "Couldn't load videos for #tag. Please try again." |

## §11 Product detail — `/product/[id]`

`Files: src/app/(main)/product/[id]/{page.tsx,ProductDetailClient/*}` — parts: ProductHero, ProductHead, ProductCta, ProductVideo, ProductSiblings, ProductFooter + `src/features/products/{DupesSection,ProductQA}.tsx`

### 11.1 Shell + gallery

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top-left floating | arrow button | pop | useBack | |
| 2 | Product selector chips ⟨N>1⟩ | top of gallery | radiogroup chips (title · ₹) | switch active product in-place | same | active fill |
| 3 | Hero image | gallery | image | static | | uses catalogue or real-photo fallback |
| 4 | Real-photo strip ⟨creator uploaded one⟩ | gallery | two tiles: "Creator's photo — the product they actually reviewed" vs "Official catalogue photo" | display pair | | |

### 11.2 ProductHead

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Title "More/Less" toggle ⟨len>72⟩ | head | text button | expand/collapse | same | aria-expanded |
| 2 | Price row + "% OFF" | head | read-only | ₹ price, strikethrough MRP | | caption: "Price as shown by the creator — may have changed at the store" |
| 3 | Coupon card `pd-coupon--copy` | fact strip | button | copy code + 🔔 *coupon_copy* (via videoId), label morphs to "Copied" 1600ms | clipboard | shows `couponLabel` text when present |
| 4 | Clicks counter `N store clicks` | fact strip | read-only, live refresh | — | | `/api/products/[id]/clicks` |
| 5 | "Affiliate link — the creator may earn a commission" / disclosure chip | fact strip | read-only | — | | non-affiliate disclosure shown as chip |
| 6 | "Good for" / "Skip if" verdict | below strip | read-only | ✓/✗ summary from creator | | |
| 7 | Description "More/Less" ⟨len>140⟩ | below strip | text button | expand/collapse | same | |
| 8 | Link-unavailable notice 📟 | head | — | "The product link for this item is no longer available." | | |

### 11.3 ProductCta (store)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 ★ | Store button `pd-btn-primary` ⟨approved seller⟩ | CTA block | filled button, seller `ctaLabel` | 🔔 *store_click* → openStoreLink | ⤴ store | subline: "You'll complete your order on <domain>" + `ShieldCheck` link-checked badge |
| 2 | "Price drop alert"🔔 | CTA block | secondary button (Bell) | POST /api/alerts `{productId, targetPrice}`; 401 → ⚠ toast "Sign in to set a price alert"; success → ⚠ "Price alert set. We'll notify you on a price drop."; disabled/morphs to "Alert set" after | same | |
| 3 | Unreview-seller notice ⟨store exists, not approved⟩ | CTA block | notice + (conditional) "Visit <domain>" secondary button ⤴ when URL allow-listed | visit | | copy: "This seller hasn't been reviewed yet. Check prices and delivery details on their site before ordering." |
| 4 | No store at all 📟 | CTA | — | nothing renderable (head shows link-unavailable note) | | |

### 11.4 Review video + creator

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Video card | detail column | thumbnail + title + duration/views/likes/comments row | open watch page | → `/video/[id]` | |
| 2 | Video title More/Less ⟨len>72⟩ | card | text button | expand/collapse | same | |
| 3 | Creator row | card | avatar + name (+verified) + @handle · followers | display | | |
| 4 | Follow / Following ⟨not own⟩ | creator row | pill button `pd-btn-follow` | toggle via `useFollow` (optimistic, busy-locked) | same | |

### 11.5 More options + extras

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Sibling rail "More options" ⟨N>1⟩ | below | cards (image, title, ₹ · % off · coupon) | switch product in-page + `router.replace(/product/<id>)` (URL follows active) | same | prevents back-trap by replace |
| 2 | Dupes strip `pd-dupes` | footer | fetched alternatives | card → `/product/<id>` | | |
| 3 | Q&A `pd-qa` "Ask your doubt" | footer | input (≤500, min 5) + Send button | POST `/api/products/[id]/questions`; ⚠ toasts: "Sawaal thoda lamba likho" (too short), "Login karke sawaal poocho" → `/login?redirect=/product/[id]`, "Sawaal bhej diya — creator jawaab dega"; Enter submits; answer shown when present, else "Jawaab ka intezaar hai — creator reply karega" | same | |
| 4 | Report | footer | ReportButton (Flag + "Report" ≥sm text) | open unified ReportSheet, target type "product" | §2.8 | |

## §12 Budget landing — `/best/[slug]` (SEO pages)

`Files: src/app/(main)/best/[slug]/page.tsx · lib/bestQueries.ts · static.css `

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top bar `stc-topbar` | BackAnchor → `/discover` | pop with fallback | | |
| 2 | Video card | `stc-videoGrid` (≤12) | poster + stats + @creator | open watch page | → `/video/[id]` | |
| 3 | Product card | `stc-productGrid` (≤12, filtered under ₹<price>) | image + title + ₹ + "Seen in video" | open product page | → `/product/[id]` | sub: "Same vibe, kam daam — tap to see the video that vouched for it." |
| 4 | "Explore discover" | empty 📟 | Link `stc-btn` | → `/discover` | | copy: "No results yet for <category> under <price>" |
| 5 | How-we-pick box | footer | read-only | disclosure ("No paid ranking… creator-reported prices…") | | |

---

## §13 Alerts — `/alerts`

`Files: src/app/(main)/alerts/page.tsx (+ AlertsClient.tsx)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Title row | topbar | read-only | "Price alerts" + subline "We'll alert you the moment a price drops · N active" | | |
| 2 | Alert row | list | thumb + title + price + "alert at ₹X" + date | — | | product info via `ProductLink` |
| 3 | View `↗` | row | Link `op-link-accent` | open product page | → `/product/[id]` | |
| 4 | Remove (Trash) | row | icon button → inline "Confirm / Keep" pair | first tap arms; `DELETE /api/alerts/[id]`; Confirm removes; Keep cancels | same | aria-label flips to "Confirm remove alert" when armed; failure → role=alert error line |
| 5 | Sign in ⟨anon⟩ | empty | vermillion Link | → `/login?redirect=%2Falerts` | | copy: "Sign in to see price alerts" / "Price drop alerts are tied to your account." |
| 6 | Browse Discover | empty (signed in) | vermillion Link | → `/discover` | | copy: "No alerts yet" / "Tap “Price drop alert” on a product page — we will ping you when the price falls." |
| 7 | Error line 📟 | above list | — | "Something went wrong. Try again." | | |

## §14 Activity — `/activity`

`Files: src/app/(main)/activity/page.tsx (+ ActivityClient.tsx) — live table subscription on Notification INSERT + 15s throttled refresh + `gn:notifications-read` unread event`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | topbar | ChevronLeft | pop | useBack | |
| 2 | Title + unread count | topbar | read-only badge (99+ cap) | — | | |
| 3 | Mark all read | topbar ⟨any unread⟩ | text button | optimistic all-read + `PATCH /api/notifications {markAllRead:true}` → dispatch `gn:notifications-read` | same | failure → silent refresh |
| 4 | Notification row (kind icon: Heart/MessageCircle/UserPlus/MessageSquareQuote/Scale/Bell) | list groups "New" then "Earlier"/"This month" | whole-row button | marks that row read (`PATCH {notificationIds:[id]}` → dispatch) then navigates `item.href` or actor `/u/<username>` | varies | video thumbnail on right when present (not for follow rows) |
| 5 | Follow back button ⟨kind=follow⟩ | row end | pill "Follow Back" → "Following" | toggle via `useFollow(actorId)` (stopPropagation) | same | |
| 6 | Infinite scroll sentinel `Loading more…` | bottom, 300px margin | passive | next ≤30 via cursor | | |
| 7 | Try again | load-more error 📟 | button | `loadMore()` | | copy: "Couldn't load more" / "Check your connection and try again" |
| 8 | All-caught-up 📟 | end | — | CheckCheck + "You're all caught up" | | |
| 9 | Sign in ⟨anon⟩ | empty | vermillion Link | → `/login?redirect=%2Factivity` | | copy: "See what's happening" |
| 10 | Empty 📟 | signed in, none | — | "No activity yet" / "When creators and shoppers interact with you, it will show up here." | | |

## §15 Saved — `/saved`

`Files: src/app/(main)/saved/page.tsx (+ SavedClient.tsx)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Saved video tile | grid | poster card | open watch page | → `/video/[id]` | **no tile-level unsave here** — unsaving happens on the video surface (rail Save toggle §2.3 / watch page §3.9) |
| 2 | Load more | bottom (cursor) | vermillion button | next page fetch | same | "Loading…" while busy |
| 3 | Retry | error 📟 | vermillion button | `window.location.reload()` | | |
| 4 | Empty CTA | empty 📟 | Link to `/discover` | browse | | |

## §16 Own profile — `/profile`

`Files: src/app/(main)/profile/page.tsx · src/features/profile/ProfileNext/* · bottom nav: /profile + aliases /u*/ creator*`

### 16.1 Profile shell

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | View analytics ⟨cond⟩ | topbar | BarChart3 icon button | opens analytics overview | → `/settings/media/[id]/analytics` for selected video context / analytics hub | gate = creator capability + plan entitlement ⚠ page combo |
| 2 | Settings gear | topbar | icon button | open settings | → `/settings` | persists across scroll |
| 3 | Avatar + @handle + name (+verified) | header | display; stats row: Videos / Followers / Following buttons | each stat selects the matching tab | same (tab state) | Followers/Following stats may deep-link their list pages ⚠ |
| 4 ★ | Edit profile | header | 12px button | open editor | → `/profile/edit` (§16.3) | |
| 5 | Profile completion card ⟨incomplete⟩ | header | dismiss/progressive card | links to missing steps (avatar/username/bio/…) | varies | ⚠ exact item list not pinned |

### 16.2 Content tabs + grids

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Posts tab | tab stream (`Grid3x3`) | own videos | tile → `/video/[id]` | | |
| 2 | Liked tab ⟨own privacy rules⟩ | tab (Heart) | liked videos | tile → `/video/[id]` | | |
| 3 | Saved tab ⟨own⟩ | tab (Bookmark) | saved videos | tile → `/video/[id]` | | private per privacy settings |
| 4 | Upload CTA ⟨creator⟩ | empty posts | "Upload a video"-class CTA | → `/upload` | | non-creator empty state has no CTA |
| 5 | Private note ⟨non-followable rows⟩ | streams 📟 | — | padlock + private copy | | |

### 16.3 Edit profile — `/profile/edit`

`Files: src/app/(main)/profile/edit/* — EditTopbar/EditAvatarPicker/EditFieldsForm/EditDiscardDialog`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | topbar | ChevronLeft | if dirty → DiscardDialog; else pop | same | requestClose |
| 2 ★ | Save | topbar | text button (disabled until dirty/saving) | `PATCH /api/me {name, username, bio}` → ⚠ toast "Profile updated" → `router.refresh()` + back | → `/profile` | errors surface via toast "Could not update profile" |
| 3 | Change photo | header | camera bubble + "Change photo" text button | hidden file input (jpeg/png/webp) → resize avatar → `POST /api/me/avatar` → ⚠ toast "Photo updated" (+ router.refresh) | same | label "Uploading…" while busy |
| 4 | Name field | form | input, max 50 | typing | same | |
| 5 | Username field | form | input, max 24, lowercased, spaces stripped | typing | same | |
| 6 | Bio field | form | textarea max 150 + live counter "N/150" (warn color at cap) | typing | same | |
| 7 | DiscardDialog | modal 📟 | "Keep editing" / "Discard" | Discard → `router.back()` without saving; Keep/overlay → dismiss | | copy: "Discard changes?" / "Your edits haven't been saved. If you leave now, they'll be lost." |
| 8 | Sign-in guard 📟 | `/api/me` 401 → `router.replace("/login")` | — | | | |

### 16.4 Followers — `/profile/followers` · Following — `/profile/following`

`Files: src/app/(main)/profile/{followers,following}/page.tsx (identical shells, different source + default row state)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | topbar | ChevronLeft | pop | useBack | title "Followers"/"Following" + count chip (loaded rows) |
| 2 | Search field | under topbar | input, 200ms debounce, client filter by name/@handle + clear X | filter list | same | |
| 3 | Row → avatar/name buttons | list (VirtualList, 72px) | buttons ×2 | open creator page | → `/creator/[id]` | |
| 4 | Follow/Following toggle | row end | pill (Followers default idle; Following default active) | `POST /api/users/[id]/follow` (same toggle both lists); optimistic; revert on failure | same | |
| 5 | Load more | bottom ⟨cursor⟩ | vermillion button | next page | same | error state relabels "Couldn't load more. Retry" |
| 6 | Retry 📟 | initial error | vermillion button | re-fetch | same | |
| 7 | Empty 📟 | none / no search hits | — | "Not following anyone yet"/"No followers yet" or "No results" copy | | |

## §17 Public profile — `/u/[username]`

`Files: src/app/(main)/u/[username]/page.tsx (+ ProfileClient.tsx) · ReportButton from shared lib`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | topbar | ChevronLeft | pop | useBack | |
| 2 | Share profile | topbar | Share2 icon | uses `useShare` + `userShareUrl(username)` | share surface/⤴ | ⚠ same targets as feed share sheet or navigator.share |
| 3 | Report | header | ReportButton (Flag) | open unified ReportSheet, target type "profile" | §2.8 | |
| 4 | Header stats | header | Videos/Followers/Following | stat-select tab (mirrors own profile) | same | |
| 5 | Follow / Following ⟨not own⟩ | header | pill via `useFollow` | toggle | same | 🔔 *follow* |
| 6 | Verified badge | name | read-only | | | neutral gray |
| 7 | Private note 📟 | videos area ⟨account private⟩ | — | padlock + "This account is private" copy | | |
| 8 | Videos grid | tabs | tiles | → `/feed?v=<id>` | | |
| 9 | profile_visit 🔔 | page | passive | once per session | | |
| 10 | Empty 📟 | isOwn vs other branching | — | own+capable → upload CTA; others → no CTA copy | | |

## §18 Creator page — `/creator/[id]`

`Files: src/app/(main)/creator/[id]/page.tsx (+ CreatorClient.tsx) · invalid GUID/error → not-found card`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | topbar | ChevronLeft | pop | useBack | |
| 2 | Share | topbar | Share2 icon | share profile of creator | share surface/⤴ | |
| 3 | Follow / Following ⟨not own⟩ | stats area | pill `cr-btn-follow` | `useFollow` toggle (initial from RPC `isFollowing`) | same | |
| 4 | Social link buttons ⟨any⟩ | header | link chip + ArrowUpRight | `openExternalUrl` + ⚠ toast `Opening <label>` | ⤴ site | |
| 5 | Stats row | header | Videos/Followers/Following | display | | |
| 6 | Videos tabbar | `Grid3x3 Videos` | static strip | display-only (single tab) | | |
| 7 | Video tile | grid | poster + ♥ count via `cr-tile-scrim` | → `/feed?v=<id>` | | |
| 8 | "Back to feed" | empty 📟 | button | → `/feed` | | copy: "No videos yet" / "Check back soon." |
| 9 | Not-found 📟 | null creator | "Go back" button | pop | | copy: "Creator not found" |

## §19 Brand page — `/brand/[id]`

`Files: src/app/(main)/brand/[id]/page.tsx (+ BrandClient.tsx, PostDealSheet.tsx)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | topbar | ChevronLeft | pop | useBack | |
| 2 | Share | topbar | Share2 | share brand page | share/⤴ | |
| 3 ★ | Post deal ⟨own brand⟩ | header | composer button | open PostDealSheet | §19.1 | |
| 4 | Follow / Following | header | pill | `useFollow` | same | 🔔 *follow* |
| 5 | Verified badges | name/logos | read-only | | | |
| 6 | Product-video tiles | body | tiles | → `/feed?v=<id>` | | |
| 7 | store link ⤴ ⟨if listed⟩ | header | link | openStoreLink-style external | | |

### 19.1 PostDealSheet (own-brand deal composer)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | 6 form fields | sheet | inputs (deal title, description, discount/coupon, prices, image URL, dates … exact full order in code) | typing | same | |
| 2 | Category + slot selector | sheet | select picking category & a posting slot | conflicts surface slot error on submit | same | |
| 3 ★ | Submit | sheet | filled button | `POST /api/deals/new` → success closes + refreshes brand page | | error paths: `BRAND_PROFILE_INCOMPLETE` → prompts completing ▸ `/brand/application`; `DEAL_PLAN_REQUIRED` → → `/settings/billing`; slot conflict → inline field error |
| 4 | Cancel/sheet close | sheet | handle/overlay/Esc | closes composer | | |

---

## §20 Upload — `/upload` (creator composer)

`Files: src/app/(main)/upload/page.tsx · src/features/upload/UploadNext/index.tsx + parts + hooks/usePublish.ts · tus resumable upload via tus-js-client (trust feature — never regress) · share-target hop: src/app/(main)/upload/share/route.ts (PWA `share_target` → redirect `/upload` with prefilled caption · share_text/share_title/share_url)`

### 20.1 Wizzard shell (3-step progress bar, scroll-anchored)

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Progress bar steps | top | indicator (pick → cover + details → publish) | clicking step scrolls to anchor; not a gate | same | |
| 2 | Video picker | step 1 | file input (mp4/mov/webm/m4v, ≤2GB) | picks file, streams to Bunny via tus (resumable, retry array) | same | progress in step bar |
| 3 | Cover picker | step 2 | image/file input | cover thumbnail | same | |
| 4 | Category accordion | step 2 | accordion list | selects video category(ies) | same | expands by tap |
| 5 | Products section ⟨step 2⟩ | detail | "Add product" flow states + per-product Link/edit sheet | see §20.2 | same | audience/content-type sections appear ONLY when `products.length>0` |
| 6 | Caption field | detail | text 280 chars + hashtag chips (≤100 tags) auto-split on space/enter? per code ⚠ | typing/tracking count | same | |
| 7 | Disclosure radios | detail | SELF_PURCHASED / AFFILIATE / PAID_PARTNERSHIP | picks one — required | same | shown on every product tag downstream |
| 8 | Audience Picker ⟨products>0⟩ | detail | public / followers | sets visibility | same | |
| 9 | Content-type section ⟨products>0⟩ | detail | chips | classifies surface | same | |
| 10 ★ | Publish footer button | bottom | vermillion | blockers checked in UI order; blocked shows message under button; offline guard ("You're offline — publish resumes when back online" ⚠ wording) then phases `uploading → processing → submitting → done` then toast ⚠ "Submitted for review — track its status in Settings → Media" | → `/feed` after 1600ms + success view | |

### 20.2 Product link editor sheet

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Link field + auto-check | sheet | URL input, 800ms debounce allow-list check | validates store domain | same | ✓/✗ indicator |
| 2 | Store + real product photo upload | sheet | image pickers | catalogue + "creator's real photo" | same | pairs on product page §11.1 |
| 3 | Coupon field | sheet | input | attaches coupon | same | renders CouponCopy downstream |
| 4 | goodFor / skipIf verdicts | sheet | inputs | copied to product page verdict block | | |
| 5 | Save product | sheet | button | gates on required fields (valid URL etc.); adds chip to products list | same | |
| 6 | Edit per-product chip | products list | chip Edit reopens sheet pre-filled | | | |

### 20.3 Discard

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Discard confirm sheet ⟨fieldset touched⟩ | leaving composer | Cancel / Discard | Discard abandons tus upload and returns | → previous | |

### 20.4 Publish success

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Success view | end state | auto | "Submitted for review — track its status in Settings → Media" toast + redirect after 1600ms | → `/feed` | pending-status note: do NOT add scheduled posting — the state does NOT exist (audit TODO-001) |

### 20.5 `/upload/share` route

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Share-target handler 📟 | PWA | no UI (Chrome hidden) | receives shared text/title/url from OS | redirect 302 → `/upload?...` prefilled | PersistentChrome hidden |

### 20.6 Upload gating

| # | Gate | Behavior |
|---|---|---|
| 1 | `canUpload = hasCreatorCapability` | route/absorbs: non-creators never see composer CTAs anywhere in app (feed Empty CTA §2/feeds, category empty §8.4, hashtag empty §10.2.5, profile empty §16.2.4) |
| 2 | Monthly quota | limit errors during submit ⚠ per plan (workspace §23.2 quota card is the source of truth) |

## §21 Settings — `/settings` + subroutes

`Files: src/app/(main)/settings/page.tsx (+ SettingsClient.tsx) and each subfolder client — *.css in src/features/settings/ · width 720px narrow on desktop`

### 21.0 Hub

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Profile head (avatar/name/@) | top | Edit profile row | open editor | → `/profile/edit` | |
| 2 | ACCOUNT group (3 rows from `getAccountPaths` → `src/lib/account-paths.ts`) | list | ChevronRows | see rows 3–5 | | unqualified accounts keep static rows (no dead links) |
| 3 | Personal | ACCOUNT | static value row (state label, `aria-disabled`, no href) | none | | |
| 4 | Creator | ACCOUNT ⟨href varies by `creatorPathState`⟩ | row | ACTIVE → `/creator/workspace`; NOT_STARTED / NEEDS_CHANGES / PENDING → `/settings/billing?intent=creator`; SUSPENDED → static | varies | value shows "N/M uploads left" when active |
| 5 | Brand | ACCOUNT ⟨href varies by `brandState`⟩ | row | NOT_STARTED / PENDING / NEEDS_CHANGES / APPROVED_HOLDING → `/brand/application`; ACTIVE → static ("Active — Manage your deals", no href) | varies | |
| 6 | Notifications row | GENERAL | row | → `/settings/notifications` | | |
| 7 | Price alerts row | GENERAL | row | → `/alerts` | | |
| 8 | Deals row | GENERAL | row | → `/deals` | | |
| 9 | Your videos row ⟨creator ACTIVE (capability)⟩ | GENERAL | row | → `/settings/media` | | hidden for non-creators |
| 10 | Plan & billing row | SUBSCRIPTION | row | → `/settings/billing` | | always renders (route into application flows); `canSeeBilling` runs INSIDE the billing page (gates plan actions) |
| 11 | Privacy & consent row | TRUST | row | → `/settings/privacy` | | |
| 12 | Security row | TRUST | row | → `/settings/security` | | |
| 13 | Blocked accounts row | TRUST | row | → `/settings/blocked` | | |
| 14 | Account data row | DATA | row | → `/settings/account-data` ⚠ (AccountControlClient mount) | | |
| 15 | Legal & policies row | DATA | row | → `/settings/legal` | | |
| 16 | Send feedback row | DATA | row | → `/settings/feedback` (or `mailto:FEEDBACK_EMAIL` depending on env) | | |
| 17 | Help row | DATA | row | → `/help` | | |
| 18 | Sign out | bottom | row | confirm sheet (Sign out / Cancel) → `resetAnalytics()` + `/login` | | |

### 21.1 Personal details + change email + linked accounts — `/settings/account`

`AccountControlClient.tsx + ChangeEmailClient + LinkedAccountsClient`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Export account data | card | button | export JSON (data rights); may demand password/mfa | download | ⚠ exact file naming per code copy "GETNAYI-ACCOUNT-data.json" |
| 2 | Deactivate account | card | secondary button | moves to PENDING_MODE — restores possible from `/account/reactivate` or re-login | status flip | ⚠ subtitle exact |
| 3 | Delete flow | card | dangerous "Delete account" button | opens reason list → password verify → type "DELETE" confirm → `POST /api/me/delete` (Marked PENDING as permanent after 30d) | `/account/pending` | ⚠ provider reprint: `DELETE /api/me/delete` is the 410 tombstone per AGENTS |
| 4 | Change email | subcard | email + password fields | `POST /api/me/email` (confirm new + refresh cookie) | same | ⚠ verbatim confirmation copy |
| 5 | Google link/unlink | subcard | row buttons | `LinkedAccountsClient` | same | |
| 6 | Reactivate / cancel pages | `/account/reactivate` · `/account/pending` | Restore account button | `reactivateMyAccount()`/`cancelAccountDeletion()` with toasts "Deletion cancelled — your account is back", "Welcome back — account reactivated" | → `/feed` | toast + Sign out buttons (details §22.5) |

### 21.2 Notifications — `/settings/notifications`

`NotificationsSettingsClient.tsx — 11 toggles in 4 groups, one POST per change`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Pref switches ×11 (likes, comments, follows, mentions, price drops, product, weekly, marketing, security, activity, digest — enumerate exact per code) | sections | toggle rows | `POST /api/push/preferences` (optimistic, revert on error) | same | |
| 2 | Browser push Enable/Disable | section | CTA row | two-step turn-on: push sheet → browser permission → subs creates; ⚠ "Enable/disable browser push" | same | VAPID + SW bootstrap wired; subscription-complete gating §26.3 |
| 3 | SW preload note | section | read-only | | | |

### 21.3 Security — `/settings/security`

`SecurityClient.tsx (MFA UI lives in MfaClient.tsx)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Change password | card | 3-password form (current/new/confirm) | change succeeds → toast "Password updated. You've been signed out everywhere ⚠ / sign-in refresh" | → /login | ⚠ exact post-change behavior |
| 2 | Show/hide password rows | card | eye toggles | reveal | same | |
| 3 | Email-code / SMS fallback | card ⟨visible next step⟩ | — | | | full MFA enrollment §26.4 |
| 4 | Two-factor auth | card MFA | enroll/configure — enrolls TOTP secret, verify code, recovery codes (see MFA §26.4) | enroll/verify/`disable` with warning + confirm | same | |

### 21.4 Privacy — `/settings/privacy`

`PrivacySettingsClient.tsx — 3 visibility radios + 3 toggles chained through PATCH /api/me/privacy`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Account visibility radios ×3 | section | radio (everyone/followers/private, order per code) | long-chained PATCH? per-change submit; serial chain with revert on failure | same | |
| 2 | Private account switch | section | toggle | PATCH | same | ⚠ duplicates radio #1 semantics |
| 3 | Liked-visible switch | section | toggle | PATCH | same | |
| 4 | Comments-visible switch | section | toggle | PATCH | same | |

### 21.5 Blocked accounts — `/settings/blocked`

`BlockedUsersClient.tsx`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Search field | header | input | filter by name/handle | same | |
| 2 | Unblock (Delete/Confirm/Keep pattern ×N) | row | trash → Confirm/Keep | first tap arms confirm inline; confirm `DELETE` unblocks | same | per-row state |
| 3 | Empty 📟 | none | — | "You haven't blocked anyone" copy | | |

### 21.6 Send feedback — `/settings/feedback`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Message field | card | textarea 1500-char (min 10, live counter) | typing | same | |
| 2 ★ | Submit | card | button | `POST /api/feedback` → done state | same | error toast path |

### 21.7 Media library — `/settings/media`

`MediaSettingsClient.tsx (+ /settings/media/[id]/analytics VideoAnalyticsPage)`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Video row | list | poster + status pill (PENDING/PUBLISHED/…) + title | — (row not clickable? ⚠ — treats as display row) | | live refetch after actions |
| 2 | Analytics icon ⟨per row⟩ | row | iconBtn | deep link | → `/settings/media/[id]/analytics` | |
| 3 | Delete | row | icon → confirm sheet (Delete/Cancel) | delete video | same | |
| 4 | Upload CTA | empty state | — | → `/upload` | | creator-conditional |
| 5 | Per-video analytics page | subroute | charts + Pro gate ⟨no plan⟩ | — | | "See plans" CTA → `/settings/billing` |

### 21.8 Billing — `/settings/billing` (also reached from workspace, pricing, legal, deals: `DEAL_PLAN_REQUIRED`)

`BillingClient.tsx (+ ComparisonTable + PlanGrid + EliteStrip + dunning banner) + checkout state machine`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Cycle switcher Monthly/Yearly | top | segmented control | repagination of PlanGrid (annual pricing) | same | |
| 2 | Plan cards | grid | upgrade/downgrade + "current plan" state | checkout machine | — | |
| 3 ★ | Purchase CTA on plan | card | primary button (per plan) | checkout → Razorpay; `purchaseInFlight` modal locks all plan CTAs until settle | sheet/modal | dunning banner shown when past-due |
| 4 | Manage/cancel subscription | card ⟨subscribed⟩ | secondary | cancel flow confirmation | same | |
| 5 | Elite strip | strip | request/accept/decline buttons | request → POST creator elite; accept → warning dialog + cancel Razorpay + switch; decline → feedback required | same | §26.5 (sub-tree) |

### 21.9 Consent — `/settings/legal` (+ `/settings/legal/consent`)

`ConsentClient.tsx + src/features/legal/PreferencesDialog.tsx`

| # | Element | Where | Control | Action | Destination | Confirm/notes |
|---|---|---|---|---|---|---|
| 1 | ANALYTICS switch | consent page | toggle | `POST /api/legal/consent {purpose:"ANALYTICS", action:"grant"\|"withdraw"}` | same | two-way RPC guard (same as withdraw) |
| 2 | OPTIONAL_TRACKING / session replay switch | consent page | toggle | same shape | same | gating BOTH PostHog and Clarity (`analytics_Storage` grants incl. first-party imagery) |
| 3 | Policy → Accept row | policy list | vermillion Accept (source SETTINGS) → status accepted history | POST /api/legal/accept | same | docs map to `/legal/<slug>` |
| 4 | "Read" link | history rows | Link | open policy page | → `/legal/<slug>` | |
| 5 | PreferencesDialog (popup surface) | global dialog | Accept all / Save choices / Only necessary + toggles before save | consent POSTs (source POPUP) — see §26.1 | | |

---

## §22 Auth group (own screens, no chrome)

`Files: src/app/(auth)/login/{page.tsx,LoginClient.tsx,parts/LoginForm.tsx,AuthFooter.tsx,mfa/*} · signup/{page.tsx,SignupClient.tsx,parts/*} · forgot-password/page.tsx · reset-password/page.tsx · onboarding/* · delete-account/* · account/{reactivate,pending}/* · layout.tsx · src/lib/supabase/{actions,mfa-actions}.ts · src/features/auth/*` — Turnstile optional (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`+`TURNSTILE_SECRET_KEY`); post-auth resolver sends the user back to `?redirect=` (validated); ⚠ signups accepted only with consents recorded.

### 22.1 Login — `/login`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Email field | form | input | typing; onchange clears error | same | |
| 2 | Password field | form | password input | typing | same | |
| 3 | Show/hide password | field | Eye/EyeOff icon button | toggles | same | aria-label |
| 4 | Forgot password? | under field | Link | → `/forgot-password` | | |
| 5 | Turnstile widget ⟨configured⟩ | form | checkbox challenge | validation gate for submit | same | |
| 6 | Email OTP fallback step 📟 ⟨Turnstile blocked⟩ | stacked step | 6-digit code input | verify email code (5-min expiry) | → redirect target | toast when re-sent ⚠ |
| 7 | Sign in ★ | form | vermillion submit (`au-btn--primary`) | password auth → resolver → `?redirect=` destination / `/feed` | | |
| 8 | Google | below | OAuth row | OAuth popup/redirect | → resolver | |
| 9 | Continue as guest ⟨mode⟩ | below | secondary | skip into browsing | → `/feed` | |
| 10 | Already-signed-in visit 📟 | any login view | — | resolver redirects or the session surfaces normally (no separate control) | | |
| 11 | TOTP challenge router 📟 | `totpEnabled` | — | after password → pending cookie → `router.replace("/login?redirect=/login/mfa…")` | → `/login/mfa` (§22.3) | proxy-level admin gate doubles down with TOTP |

### 22.2 Signup — `/signup`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Name field | form | input | typing | same | |
| 2 | Email | form | input | typing | same | |
| 3 | Password + checklist | form | password + PasswordChecklist (8-128 chars rules) | strength meter | same | |
| 4 | Confirm password | form | password | matches check | same | |
| 5 | Terms checkbox + ToS/Privacy links | form | checkbox + 2 Links | → `/legal/terms` and the Privacy policy doc (per auth copy) | | |
| 6 | Sign up ★ | form | submit | create account → `recordSignupAcceptances()` (source `SIGNUP`) writes accepted docs → resolver | → resolver | |
| 7 | Google | row | OAuth | same flow | | |
| 8 | Forgot password mode 📟 | `?mode=forgot` swaps `CreateAccount` for inline `ForgotPassword` component (email → "Send reset link" → sent view + "Back to create account") | — | → | | separate canonical `/forgot-password` page also exists (§22.4) |
| 9 | Sign in link | footer | Link | → `/login` | | | 

### 22.3 MFA challenge — `/login/mfa`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | OTP cells (6, hidden input) | form | numeric inputMask | type code, filled-cell ring; verify submit | → redirectTo/resolver | "Verify and continue" disabled until 6 digits |
| 2 | Recovery-code mode | alt row | toggle Link "Use a recovery code" ↔ "Use a 6-digit code instead"; input ⌂ 24 chars; verify | same | word/`-` chars only |
| 3 | Auto-send email code ⟨emailleet⟩ | mount | passive | auto-send once per 10min (sessionStorage `getnayi-mfa-last-sent`) | | resend flow below |
| 4 | Resend row ⟨emailEnabled⟩ | meta row | Link/button states: "Email me a code" → "Resend code in <N>s" (60s cooldown) → "Resend code" | `sendEmailMfaCode()` → toast "Code sent — check your email"; "Too many" error sets full cooldown | same | |
| 5 | Use a different account | alt row | ChevronLeft link | `resetAnalytics()` + `abandonMfaChallenge()` + `router.replace("/login")` + refresh | → `/login` | |
| 6 | Verify ★ | form | submit | `verifyMfaChallenge` → toast "You're verified" → replace + refresh | → redirect | signedOut result → `/login` |

### 22.4 Forgot password — `/forgot-password`

| # | Element | where | control | action | destination | destination/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top | ChevronLeft | pop; fallback `/login` | | |
| 2 | Email field | form | input | typing | same | |
| 3 | Send reset link ★ | form | submit | validate email regex → `resetPassword({},{email})` → done view | | |
| 4 | Done view 📟 | success | — | "If an account exists for <email>… reset instructions… The link expires in 1 hour." + "Back to sign in" Link → `/login` | | |
| 5 | Link-error copy ⟨`?error=…`⟩ 📟 | top | read-only | expired/missing_code/generic variants ("That reset link …") + fresh form | | |
| 6 | Footer | bottom | "Remembered it? Sign in" | → `/login` | | |

### 22.5 Reset password — `/reset-password`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top | ChevronLeft | pop; fallback `/login` | | |
| 2 | New password field | form | password + Eye toggle | typing | same | |
| 3 | Strength meter + checklist | under | read-only | 0→4 seg ("Weak/Fair/Good/Strong"); "Too common" short-circuit | | |
| 4 | Confirm field | form | password | match check | | |
| 5 | Update password ★ | form | submit | `updatePassword({},{password})`; policy errors surface; success → 1500ms → `signedOut ? /login?message=password-updated-sign-in : /feed` | | |
| 6 | Done view 📟 | success | — | "Password updated" + Continue links (`Continue to sign in` / `Continue to feed` Links) | | |

### 22.6 Delete account — `/delete-account` (permanent intent)

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | top | Link → `/feed` (plain; aria "Back") | | | |
| 2 | Info stage 📟 | default ⟨active account⟩ | checklist what gets removed (profile/videos/CDN files/follow/socials/notifications/creator-brand info) + legal retain clause (Link → `/privacy`) + gentler alternatives (Pause notifications → `/settings/notifications`; deactivate → Settings) | read-only | | |
| 3 | Keep my account | info stage | secondary Link | → `/settings/account` | | |
| 4 | Continue to deletion ★ | info stage | danger button | `requestAccountDeletion()` → confirm stage | same | error line on failure |
| 5 | Confirm stage 📟 | after request | purge-date card ("Permanent deletion date: <date>. Until then you can cancel…") | | | |
| 6 | Cancel deletion | confirm | primary button | `cancelAccountDeletion()` → toast "Deletion cancelled — your account is back" + refresh | same | |
| 7 | Sign out for now | confirm | secondary button | `resetAnalytics()` + `signOut()` | → login flow | |
| 8 | Passive note | bottom | — | "Continue deletion simply by doing nothing — after the date above the account is permanently removed." | | |

### 22.7 Deactivated / pending-deletion interceptors — `/account/reactivate` & `/account/pending`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Reactivate account ★ (reactivate page) | card | primary | `reactivateMyAccount()` → toast "Welcome back — account reactivated" → `/feed` | | "Stay deactivated" secondary → sign-out |
| 2 | Restore account ★ (pending page) | card | primary | `cancelAccountDeletion()` → toast "Deletion cancelled — your account is back" → `/feed` | | "Sign out for now" secondary |
| 3 | Both pages show: header icon (PauseCircle/CalendarClock), purge date, what comes back copy, passive "Continue deletion simply by doing nothing" note | | | | | |

### 22.8 Onboarding — `/onboarding`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Welcome slides ×3 | steps 0–2 | dots + continue | step-forward | same | |
| 2 | Skip | any step | text button | leaves onboarding early | → `/feed` | |
| 3 | Content-type chips | step 3 | up to 5 chips set from `VIDEO_CONTENT_TYPES` | store prefs | same | |
| 4 | Username field | step 4 | input (debounced availability check) | claims handle; rules = USERNAME_MIN/MAX/PATTERN | same | |
| 5 | Path choice cards ★ | step 5 | three cards: Shop & Discover → `/feed`; Create → `/settings/billing?intent=creator`; For Brands → `/brand/application` |  finish onboarding, record choice | routes as listed | |
| 6 | Progress dots | bottom | read-only | — | | |

## §23 Creator zone

### 23.1 Setup — `/creator/setup`

`Files: src/app/(main)/creator/setup/{page.tsx,CreatorSetupClient.tsx} · saveCreatorProfile() flow action (auth+role-gated)`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Step 0: display name field | form au-fieldBox | input ≤60 chars (required) | typing | same | |
| 2 | Step 0: tagline field | form | input ≤120 | typing | same | |
| 3 | Continue ★ | step 0 | button + ChevronRight | validates name → step 1 | same | dots "Step N of 3 · <label>" |
| 4 | Step 1: category chips | chip row | single-select toggles (`au-chip--active`) | none → error allowed? chip select | same | empty categories note: "No categories available yet — you can add one later." |
| 5 | Back | step 1 | ghost button | → step 0 | same | |
| 6 | Finish setup ★ | step 1 | submit "Saving…" | `saveCreatorProfile({displayName, tagline, categoryId, socialLinks:null})` → step 2 + `router.refresh()` | | error line on failure |
| 7 | Ready view 📟 | step 2 | "Your creator workspace is ready" + Plan badge | | | |
| 8 | Go to workspace ★ | ready | primary button | → `/creator/workspace` | | |
| 9 | Upload your first video | ready | ghost button | → `/upload` | | |

### 23.2 Workspace — `/creator/workspace`

`Files: src/app/(main)/creator/workspace/{page.tsx,CreatorWorkspaceClient.tsx,WorkspaceAnalytics.tsx} · /become-creator → server redirect `/settings/billing?intent=creator` (no UI)`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Back | backRow | ChevronLeft | pop; fallback `/feed` | | |
| 2 | Tabs Overview / Analytics | tablist | tab buttons | switch pane; Analytics disabled unless `entitlements.analytics` | same | |
| 3 | Finish-setup card ⟨incomplete⟩ | overview | vermillion button | → `/creator/setup` | same | |
| 4 | Ready card ⟨complete⟩ | overview | read-only ("N of M uploads left this month." / exhausted copy) | | | |
| 5 | Quick stats ×4 | overview | read-only cards (uploads, remaining, max resolution, plan) | | | |
| 6 ★ | Upload video | overview | primary button | quota ≤0 → toast "You've reached your monthly upload limit. Upgrade to upload more." + → `/settings/billing`; else → `/upload` | | |
| 7 | Manage plan & billing | overview | ghost button + ChevronRight | → `/settings/billing` | | |
| 8 | Settings | overview | ghost button | → `/settings` | | |
| 9 | New upload | overview | ghost button | → `/upload` | | |
| 10 | Analytics pane ⟨plan⟩ | analytics | WorkspaceAnalytics charts (quota+plan) | read-only | | |
| 11 | See Creator Silver ⟨no plan⟩ | analytics panel | button `wk-btn` | → `/settings/billing` | | |

## §24 Pricing — `/pricing` (public, no auth)

`Files: src/app/(main)/pricing/page.tsx · razorpay plan catalog decides purchasability`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Get <plan> ★ | plan card (ELITE excluded) | vermillion Link | → `/settings` ⚠ (drift: payment hub is `/settings/billing`) | | |
| 2 | Request an invitation ⟨ELITE⟩ | elite card | inline text Link | → `/settings/billing?intent=creator` | | copy: "Elite is available by invitation only after review." |
| 3 | Plan features + prices | cards | read-only (was-price strikethrough, "Save N%", annual copy) | | | |
| 4 | Footer | page | read-only | prices in INR · Razorpay · Terms & Privacy in prose (⚠ not links) | | |

## §25 Static / info surfaces (main app)

| # | Screen | File | Interactive elements |
|---|---|---|---|
| 1 | `/about` | src/app/(main)/about/page.tsx | Back Link → `/` only; all prose |
| 2 | `/security` (public) | src/app/(main)/security/page.tsx | Back Link → `/` only |
| 3 | `/privacy` (app) | src/app/(main)/privacy/page.tsx | static doc page; back nav of chrome |
| 4 | `/help` | src/app/(main)/help/page.tsx | BackAnchor → `/settings`; FAQ `<details>` ×7 (expand/collapse); "Email support" mailto: `support@getnayi.com`; "Community Guidelines" → `/legal/terms` |
| 5 | `/contact` | src/app/(main)/contact/page.tsx | Back Link → `/`; mailto chips: support@, business@, privacy@ + moderation footnote |
| 6 | `/legal` | src/app/legal/page.tsx | UniversalBack (fallback `/`); doc rows → `/legal/<slug>` (title + audience + version) |
| 7 | `/legal/[slug]` | src/app/legal/[slug]/page.tsx | UniversalBack (fallback `/legal`); static paragraphs; `legal@getnayi.com` mailto |
| 8 | `/legal/terms`, `/legal/guidelines` | TermsClient/GuidelinesClient | static content + same topbar back pattern |
| 9 | `/offline` | src/app/offline/page.tsx | `OnlineRetry` auto reload when connection returns; "Try again" Link → `/feed`; "Go home" → `/` |

## §26 Cross-cutting surfaces (mount points rendered by every screen)

### 26.1 Consent & Preferences dialog — `PreferencesDialog`

`Files: src/features/legal/PreferencesDialog.tsx (+ src/features/legal/consent-gate.ts) — hidden on `/login`, `/login/mfa`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/**`, `/onboarding` and its own `/settings/legal/consent`; defers to PolicyUpdateManager while `hasBlockingReacceptance`. Tracking-only, always-dismissible (×, Escape, backdrop); no policy-acceptance list, no accept-wall.`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Strictly necessary reasons | top | locked rows ×3 ("Always on") | none | | |
| 2 | Analytics switch | purpose list | toggle | pending save (or direct grant per.Accept-all path) | | disabled while saving and for minors (`isMinor`), who see the under-18 note |
| 3 | Session-replay switch | purpose list | toggle | same | | Requires Analytics; disabled when Analytics is off; auto-cleared on Analytics off. |
| 4 ★ | Accept all | footer | primary button | grant both purposes in one go | close | |
| 5 | Save choices | footer | button | persist current switches (POPUP) | close | disabled while saving |
| 6 | Only necessary | footer | tertiary text link | `deny` for undecided purposes, `withdraw` for granted ones (distinct audit outcomes, so they stay separate requests) | close | Retry on server failure (no attempt limit, replays the same intent) |
| 7 | Footer links | intro + bottom | intro: "Cookie Policy" → `/legal/cookies` · "Privacy Policy" → `/legal/privacy-policy`; bottom: "Settings" → `/settings/legal/consent` · "Privacy policy" → `/legal/privacy-policy` | | | |

### 26.2 PWA install prompt — `InstallPrompt` (engagement-gated)

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Gift/dialog bottom sheet (brand logo) | auto after `isEngagedForInstall()` (3 videos watched OR first like; never timer) | sheet with handle | | | shows once; suppressed forever after install (`getnayi-pwa-installed`); dismiss TTL 7 days (`getnayi-pwa-dismissed-at`) |
| 2 ★ | Install | sheet | primary | triggers native install flow (`install-prompt-event` capture) | OS dialog | on success key persists |
| 3 | Not now | sheet | secondary | dismiss + 7d TTL | close | |
| 4 | iOS fallback view ⟨criteria⟩ | variant | "Got it" + Add to Home Screen instruction list | dismiss | | Safari two-step reality accepted |

### 26.3 Push prompt — `PushPrompt`

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Push sheet ⟨auth + subscription complete + permission "default" + engaged + not dismissed recently⟩ | auto | Enable / Not now | request browser permission → subscribe (VAPID) → `/api/push/subscribe`; iOS gets follow-up two-step sheet | | lifecycle listener on permission change updates state |
| 2 | Disable ⟨settings bulk flow⟩ | `/settings/notifications` §21.2 | CTA | unsubscribe | | |

### 26.4 TOTP enrollment & codes — `/settings/security` (MfaClient)

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Set up button | card (disabled row) | primary → `beginSetup()` | secret + otpauth URI produced | same | copy secret + QR? (per view); "Copy secret" ghost + Check morph |
| 2 | Verify code field | card | 6-digit input | `action:"verify"` → toast "Two-factor authentication is now on" | same | |
| 3 | Disable MFA | card (enabled) | 6-digit code + buttons: Clear / Disable ("Disabling…") | `action:"disable"` → toast "…now off" | same | |
| 4 | Generate recovery codes | card | button («needs current code») | `action:"recovery-codes"` → list + toast "Recovery codes generated — save them now" + "Copy all" ghost (Copied morph) | same | |
| 5 | Email-code toggle | card | enable flow: `email-enable-start` → "Code sent — check your inbox" → confirm → "Email codes are now on"; disable w/ confirm-off toggle + call → "Email codes are now off" | same | on/off states per screen |

### 26.5 EliteSwitchDialog (from EliteStrip accept path)

| # | Element | where | control | action | destination | confirm/notes |
|---|---|---|---|---|---|---|
| 1 | Acknowledgement checkbox | dialog | checkbox | enables continue (copy: "no gold or silver will be now longer available") | | warning per `priorPlan PRO/GOLD` |
| 2 | Continue/accept | dialog | primary | cancels Razorpay subscription immediately (best-effort, never blocks the switch) + accept offer | switches plan | |
| 3 | Cancel | dialog | secondary | no change | | |

---

## §27 Sub-navigation trees (drill-down chains, verbatim labels)

```
Feed (video) → Share → [target pulses] 
                ├─ Copy link → toast "Link copied"
                ├─ WhatsApp / Telegram / X / Messages / Email / More → external OS sheet
                └─ (second panel) → Save (watermark) · Save Video ⚠stub · Not interested ⚠staub · Report → ReportSheet → report.step.reason → report.step.details (URL + explanation) → report.step.submit → toast "Report submitted" (48h)
Feed (video) → Comments → [
    list rows · draft stash · input max 600
] → Post
Feed (video) → Product → chips → [store CTA ⤴ store] · [coupon copy] · [View product → /product/[id]]
Feed (video) → Report → reasons → details → submit
Feed → Like aggregate? etc. (rail events)

Settings → Personal/Creator/Brand/accountPaths rows → /brand/application or /creator/workspace or /settings/billing?intent=creator
Settings → Notifications → 11 toggles in 4 sections → POST /api/push/preferences
Settings → Notifications → Browser push → [Enable → iOS follow-up two-step sheet] (from §26.3 stack)
Settings → Security → Change password → signed out everywhere
Settings → Security → MFA → [Set up → secret + Copy secret] → verify code → "Two-factor authentication is now on"
                                → [Generate recovery codes → toast + Copy all]
                                → [Disable MFA w/ code → "now off"]
                                → [Email codes enable/disable flow]
Settings → Privacy → radios (3) + switches (3) → PATCH chain, revert on failure
Settings → Blocked accounts → search → per-row [Trash → Confirm/Keep] → CLEAR
Settings → Account data → [Export account data (JSON) · Deactivate · Delete flow: reason list → password verify → type "DELETE" → PENDING delete]
Settings → Legal & policies → consent page (2 switches + policy Accept + accepted history w/ Read)
Settings → Send feedback → textarea (1500, min 10) → Submit → done state
Settings → Help & support → /help FAQ

Billing: plan cards → checkout state machine (Razorpay) → purchaseInFlight modal
     └─ dunning banner → manage past-due

Upload: picked video → cover → products → [Link/Edit sheet (URL allow check → store + photos → coupon → goodFor/skipIf → Save)] → caption + disclosure + audience/content-type → Publish → phases → toast → /feed

PWA prompts (any screen): Consent dialog → save preferences → [Analytics/Replay switches POST /api/legal/consent ×]
                 → Currently undecided policy blocking: hidden × while pending
Install:  gift sheet → Install/Not now (7d TTL; iOS adds Home Screen instructions)
Push:     sheet (authed + default permission) → Enable → (iOS: two-step sheet) → subscribe
Stuck:    card → Reload page / Send feedback (mailto) / Esc
Boot:     failed overlay → Try again / Continue to feed / Sign in

Feed→ Following (anon): gate → AuthSheet → /login?redirect=/feed?tab=following → back to feed share slate

Deal compose: Brand page → Post deal → 6-field sheet: BRAND_PROFILE_INCOMPLETE → /brand/application · DEAL_PLAN_REQUIRED → /settings/billing · slot conflict → inline error
Flags (report): any surface → Flag → ReportSheet → [reason → details → submit max 600? ...]
Price alerts: product → [Price drop alert] → toast "Price alert set…" | 401 → toast; alerts page → [View → /product/[id]] | remove (Confirm/Keep)
Product Q&A: input (≥5) → Send → 401 → "Login karke sawaal poocho"... → /login?redirect=/product/[id]
```

## §28 FULL CLICK-TREE INDEX (every path in one outline)

```
MAIN APP
├── GLOBAL CHROME
│   ├── SideNav (≥768)
│   │   ├── Brand → /feed
│   │   ├── Home → /feed
│   │   ├── Discover → /discover
│   │   ├── Saved → /saved
│   │   ├── Activity (badge) → /activity
│   │   ├── ★ Deals pill → /deals
│   │   └── foot Saved → /saved
│   ├── BottomNav (<768)
│   │   ├── Home → /feed
│   │   ├── Discover → /discover
│   │   ├── ★ Deals pill → /deals
│   │   ├── Saved → /saved
│   │   ├── Activity (badge) → /activity
│   │   └── Profile → /profile
│   └── OVERLAYS
│       ├── AppBoot → Try again / Continue to feed / Sign in
│       ├── OfflineIndicator (passive)
│       ├── PullToRefresh (drag ≥72px → refresh)
│       ├── StuckUserDetector → Reload / Send feedback / Esc
│       └── Toasts (tap/swipe/esc to dismiss)
├── FEED (/ , /feed?v=&tab=&product=&src=)
│   ├── TopBar: For you · Following (anon → login gate)
│   ├── Video stage (snap scroll · m·l·space · view/progress)
│   ├── ActionRail
│   │   ├── Like (anon → AuthSheet) · save events
│   │   ├── Comments → CommentsSheet → list/composer 600/drafts/Retry
│   │   ├── Save (anon → AuthSheet)
│   │   ├── Share → ShareSheet
│   │   │   ├── Copy link · WhatsApp · Telegram · X · Messages · Email · More
│   │   │   └── panel 2: Save (watermark) · ⚠ Save Video stub · ⚠ Not Interested stub · Report → ReportSheet · Cancel
│   │   ├── Report → ReportSheet (reasons → details → submit)
│   │   └── Sound (mute)
│   ├── CreatorBlock → creator link · Follow · caption More · ⟨own⟩ analytics pill
│   ├── ProductDock (mobile/tablet) → per-card Shop → ProductSheet (chips · store CTA · coupon · clicks · View product)
│   │      · coupon CopyCopy · desktop rail (.fn-dt-right): store ★ · View product · View all N products
│   ├── EndCard → Watch again (+ prompts)
│   ├── fn-fresh-pill (refresh)
│   ├── AuthSheet gate: anon like/save/comment/share/follow → /login?redirect=
│   └── Keyboard: j/k/↓/↑ · m · l · space · Esc
├── WATCH /video/[id]
│   ├── Back ↓ → /feed?v=
│   ├── #category pill → /category/<slug>
│   ├── player (mute · retry) + caption hashtags
│   ├── actions: Like · Save · Comments → /video/[id]/comments · Share copy-link · Report
│   ├── creator panel → View profile → /creator/<id>
│   └── product tags → /product/<id>
├── DISCOVER
│   ├── back · search → /search/results?q=
│   ├── Deals/category tiles → /category/<slug>
│   ├── Top-10 videos → /feed?v= · See rails  (See all → /trending)
│   ├── Fresh drop / See all → /categories
│   └── Creators to follow → /creator/[id] (See all → /search?tab=creators)
├── SEARCH /search → /search/results
│   ├── tabs (all/videos/products/hashtags/creators/brands)
│   ├── recents (cap 8 · X per · Clear all) + trending chips
│   └── results → /feed?v= · ⤴ store · /h/<tag> · /creator/[id] · /brand/[id] · Load more · Retry
├── TRENDING → video cards · product cards · creator rail · brand rail · Retry
├── CATEGORIES /categories → back · category card → /category/<slug>
├── CATEGORY /category/[id] → back · sort menu (3 opts) · video tiles → /video/[id] · ⟨creator⟩ Upload CTA
├── DEALS
│   ├── category chips (All + …) → refetch
│   ├── deal card → Open deal (trackDealTap + POST tap) ⤴ store
│   └── Try again · empty copy
├── HASHTAGS /hashtags → back · search (debounce · recents · Clear all) · Trending cards → /h/<tag> · Try again
│   HASHTAG DETAIL /h/[tag] → ← Back(/discover) · Top/Recent tabs · tiles → /feed?v= · Load more (GET form) · ⟨creator⟩ Create a video · related → /h/<tag>
├── PRODUCT /product/[id]
│   ├── back · product chips ⟨N>1⟩ · real/catalogue photo strip
│   ├── head: title More/Less · price row · coupon card (copy · coupon_copy) · store clicks (live) · affiliate/disclosure chips · Good for/Skip if · desc More/Less · link-unavailable note
│   ├── CTA: store ★ ⤴ + subline + ShieldCheck badge · Price drop alert (POST, 401 toast) · unreviewed-seller notice + Visit <domain> ⤴
│   ├── review video → /video/[id] (+More/Less) · creator row (Follow)
│   ├── More options rail ↔ router.replace(/product/<sibling>)
│   └── footer: DupesSection → /product/<id> · Q&A (POST · toasts · 401 → login) · ReportButton
├── BEST /best/[slug] → back(/discover) · video cards → /video/[id] · product cards → /product/[id]· empty → /discover
├── ALERTS /alerts → remove (arm → Confirm/Keep, DELETE) · View → /product/<id> · ⟨anon⟩ Sign in · empty → /discover
├── ACTIVITY /activity → back · Mark all read (PATCH + event) · row (PATCH read + href/actor push) · Follow-back pill · Try again · sentinels · ⟨anon⟩ Sign in
├── SAVED /saved → tiles → /video/[id] · Load more · Retry · empty → /discover
├── PROFILE /profile
│   ├── topbar: View analytics ⚠ · Settings → /settings
│   ├── stats select tabs (Videos/Followers/Following) · stats deep-links ⚠
│   ├── ★ Edit profile → /profile/edit
│   ├── tabs: Posts/Liked/Saved → /video/[id] · ⟨creator⟩ Upload CTA · private notes
│   └── completion card ⚠
├── EDIT /profile/edit → back (dirty → DiscardDialog: Keep editing/Discard) · Save (PATCH → refresh+back) · Change photo (upload) · fields name/username/bio(150)
├── FOLLOWERS/FOLLOWING lists → search · rows → /creator/[id] · Follow toggle (POST) · Load more · Retry
├── PUBLIC PROFILE /u/[username] → back · share · Report → product/profile ReportSheet · follow · stats · videos → /feed?v= · ⟨private⟩ note
├── CREATOR /creator/[id] → back · Share · Follow · socials ⤴ · tiles → /feed?v= · empty back-to-feed · not-found
├── BRAND /brand/[id] → back · Share · ⟨own⟩ ★ Post deal → PostDealSheet (6 fields · slot select · submit w/ BRAND_PROFILE_INCOMPLETE → /brand/application · DEAL_PLAN_REQUIRED → /settings/billing · slot error) · follow · tiles
├── UPLOAD /upload (+ /upload/share PWA hop)
│   ├── steps progress · video pick (≤2GB, tus) · cover · category accordion
│   ├── products (+ link/Edit sheet: URL debounce → allow-list · photos · coupon · goodFor/skipIf · Save)
│   ├── caption 280 + tags ≤100 · disclosure radios · audience + content type ⟨products>0⟩
│   ├── ★ Publish (blocker messages + offline guard) → phases → toast → /feed (1600ms)
│   └── Discard confirm sheet
├── SETTINGS hub → paths (see tables) + sign-out confirm
│   ├── ACCOUNT /settings/account: Export (JSON) · Deactivate · Delete flow (reason → password → type "DELETE") · Change email + Linked accounts · Google link/unlink
│   ├── NOTIFICATIONS: 11 toggles · Browser push Enable/Disable w/ VAPID+SW
│   ├── SECURITY: password change · MFA setup/verify/codes/disable · email-code flow
│   ├── PRIVACY: 3 radios · 3 toggles (PATCH chain)
│   ├── BLOCKED: search · per-row unblock confirm
│   ├── FEEDBACK: textarea 1500 (min 10) · Submit · done state
│   ├── MEDIA: rows (+ status) · analytics → /settings/media/[id]/analytics · delete confirm · Upload CTA · pro-locked analytics page → See plans
│   ├── BILLING: cycle switcher · plan cards (Razorpay checkout · purchaseInFlight modal) · cancel · dunning banner · Elite strip (request/accept w/ priorPlan PRO/GOLD ack dialog + Razorpay cancel · decline w/ feedback)
│   └── LEGAL+CONSENT: ANALYTICS/OPTIONAL_TRACKING switches (POST /api/legal/consent) · policy Accept rows (source SETTINGS) · accepted history + Read
├── CREATE AUTH GROUP
│   ├── /login (email+password · show/hide · forgot Link · Turnstile · OTP fallback step · Google · guest · post-auth resolver · MFA redirect → /login/mfa)
│   ├── /signup (fields + checklist + ToS links + SIGNUP acceptances → resolver · Google · inline ?mode=forgot variant)
│   ├── /login/mfa (cells/6 digits · recovery mode · auto-send 10min lock · resend 60s cooldown · different account · Verify → toast "You're verified")
│   ├── /forgot-password (email → Send · done view "Check your email · 1 hour expiry" · link-error variants)
│   ├── /reset-password (new+confirm+strength+checklist · Update → /login?message=… or /feed after 1500ms)
│   ├── /onboarding (3 welcome slides · skip · content chips ≤5 · username check · path: /feed · /settings/billing?intent=creator · /brand/application)
│   ├── /delete-account (info → Continue → confirm stage: Cancel deletion / Sign out · passive death note)
│   ├── /account/reactivate (Reactivate → feed · Stay deactivated)
│   └── /account/pending (Restore → toast · Sign out)
├── CREATOR ZONE
│   ├── /creator/setup steps: fields/chips/Continue/Back/Finish → ready view → workspace or /upload
│   ├── /creator/workspace (tabs · setup card · quota stats · ★ Upload video (quota guard → billing) · Manage plan · Settings · New upload · analytics: real pane or locked panel → See Creator Silver)
│   └── /become-creator → 307 /settings/billing?intent=creator
├── PRICING /pricing → Get <plan> ⚠ → /settings · Request invitation (ELITE) → /settings/billing?intent=creator
├── STATIC: /about · /security · /privacy · /help (FAQ + mailto + Community Guidelines) · /contact (3 mailto)
├── LEGAL: /legal (rows) · /legal/[slug] (back) · /legal/terms · /legal/guidelines · /legal/cookies (toggles → consent · Export settings · FAQ · mailto privacy@)
└── OFFLINE /offline → auto retry · Try again → /feed · Go home → /
```

---

## §29 Doc drift notes (doc-vs-code mismatches; code wins)

| # | Note | Where |
|---|---|---|
| 1 | `PersistentChrome` HIDE_ON lists `/verify-email` but no such route exists in `src/app` (no screen) — carriers: sweep regex only. | src/components/navigation/PersistentChrome.tsx:26 |
| 2 | Share panel "Save Video" and "Not Interested" are **toast-only stubs** — no save-watermark server action, no negative-preference writer. Implementers must not wire UI without backend. | src/components/ShareSheet/parts/ShareActions.tsx |
| 3 | Pricing page "Get <plan>" links to **`/settings`**, but the payment hub is `/settings/billing` (all other flows deep-link there). | src/app/(main)/pricing/page.tsx:170 |
| 4 | `/feed` lives OUTSIDE the `(main)` route group (`src/app/feed/`) — the master guide says "(main) routes" as shorthand for the whole app; remember its gate + layout are separate files. | src/app/feed/{page,layout}.tsx |
| 5 | SideNav renders Saved **twice** (list item #4 + foot link #7). Intentional duplication as of code, not a rendering bug. | src/components/navigation/BottomNav.tsx:56,84-89 |
| 6 | Preferred empty CTA strings live in `scripts/lib/copy.ts` (shared `COPY`) — e.g. category empty = "Upload a video", product rail = "More options". Implementers should reuse `COPY`, not retype. | src/lib/copy.ts |
| 7 | `.h/[tag]` back is a plain Link push to `/discover` (not pop-history) unlike every other back control — deliberate but atypical; keep code truth when implementing. | src/app/(main)/h/[tag]/page.tsx:109-111 |
| 8 | Catch onboarding path destinations: /brand/application is the brand apply page (per `account-paths.ts`), NOT a self-serve "post deal" — deal posting stays brand-page-only. | src/app/(main)/brand/application/page.tsx |
| 9 | Shared videos record analytics anonymously too (`referral_visit` server-side on `/feed?src=`) — implementers adding share must keep the trusted RPC. | src/app/feed/page.tsx:32-76 |
| 10 | Report copyright variant includes a **fake "proof upload" button** (no real file upload wired) — artifact of the unified sheet, treat as display-only until backend exists. | src/components/ReportSheet.tsx (copyright branch) |
| 11 | Haptics helpers are used in nav/toasts/sheet (web Vibration API) — do not import a native library; there is none. | src/lib/haptics.ts |
| 12 | `useUnreadCount`/feedback count badge caps at "99+" visually and in `AppBadge` — count unwrapped anywhere else is a copy drift to fix in implementing agent's memory. | src/components/pwa/AppBadge.tsx:16 |

### Scope uncertainties (flag before implementing)
- Exact verbatim toast copy for some feed/locale toasts (noted ⚠ inline) — confirm in-code before replicating strings that require product-copy parity.
- `?product=` share-intent behavior on /feed (state machine in FeedNextClient) — verified present; exact auto-open mechanics were summarized but not line-audited in this pass.
- CreatorBlock destination for "creator link" (creator vs /u page) — both surfaces exist; code picks one per row, doc conservatively says "user profile link".
- Profile completion card step list (partial read).
- Activity `item.href` values are generated server-side by the notification builder; numeric kind mapping is pinned but href targets flow from backend.






