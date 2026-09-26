# getnayi-illustrations — refined + completed set (31 files)

Adopted from `SHRISTY-BRAND-REWORK/illustrations/` (13 files). **The originals
were not modified** — this folder holds refined copies plus 18 new drawings in
the same construction language. Nothing here is wired into the app (`SHRISTY/`
untouched).

## The bug that started this

Every stroke in the base set is `currentColor` — "inherit whatever text color
the surrounding page sets." Opened standalone (no page, no `color`), that falls
back to black: black strokes on a dark viewer, invisible. Only the hardcoded
`#E8491D` accent survived, so the drawings read as "only orange visible."

## The fix (the only change to the artwork)

`currentColor` → explicit `#FFFFFF` ink, 72 replacements across 13 files. The
opacity steps (`.92/.42/.24/.05`) are untouched, so the hierarchy works exactly
as authored. The accent stays exactly one `#E8491D` element per drawing. Fixed
pixel sizing (`width="320" height="240"`) replaced with responsive
`width:100%`.

Deliberately unchanged: geometry, stroke weight (5.5), construction language,
labels, aria attributes, file names and folder layout.

## View

Double-click `index.html` (works from `file://`), or `node serve.mjs` →
http://localhost:4173.

## Provenance

| | |
|---|---|
| Base | `SHRISTY-BRAND-REWORK/illustrations/` — exploratory set, undocumented, never wired anywhere |
| Technique | circles / rounded rects / straight lines, one stroke weight (5.5 on a 320×240 grid), monochrome + one `#E8491D` accent — same construction language as the logo rebuild in that folder |
| Changed | ink made explicit (this README's bug section); responsive sizing |
| Added (18) | full-app audit, one drawing per gap — see mapping below |
| Not changed | base geometry, stroke weight, accent budget, labels, aria attributes |

## Audit mapping — every drawing and the surface it covers

Base set (13, adopted):

| File | Covers |
|---|---|
| `empty/empty-feed` | feed for-you, profile posts, creator/brand/user video lists, category, settings media |
| `empty/empty-search` | search results, blocked-list search, following-list search |
| `empty/empty-saved` | saved, profile saved tab |
| `empty/empty-notifications` | notifications (consumer) |
| `empty/empty-people` | followers |
| `empty/empty-products` | (kept — closest match for tag-shaped contexts) |
| `error/error-generic` | every inline "Something went wrong" + retry (discover, trending, hashtag, saved, search, comments) |
| `error/error-offline` | `/offline`, `NoInternet` |
| `error/error-notfound` | `not-found.tsx`, `u/[username]` user-not-found |
| `success/success-posted` | `SuccessState` (upload complete) |
| `page/page-video-to-product` | onboarding slide 1 |
| `page/page-trust` | onboarding slide 3 |
| `page/page-discover` | discover marketing |

New drawings (18, same language):

| File | Covers |
|---|---|
| `empty/empty-comments` | `CommentsSheet`, `/video/[id]/comments` |
| `empty/empty-following` | `profile/following` |
| `empty/empty-liked` | `ProfileGrid` liked tab |
| `empty/empty-hashtags` | hashtag explore |
| `empty/empty-trending` | trending |
| `empty/empty-discover` | discover empty |
| `empty/empty-best` | `best/[slug]` budget pages |
| `empty/empty-categories` | categories list |
| `empty/empty-blocked` | `settings/blocked` |
| `empty/empty-alerts` | price alerts |
| `empty/empty-activity` | activity |
| `empty/empty-tag` | `h/[tag]` |
| `page/page-see-it` | onboarding slide 2 |
| `page/page-create` | become-creator, creator setup |
| `page/page-analytics` | creator workspace analytics, admin analytics |
| `admin/admin-table` | every admin `DataTable` empty state |
| `admin/admin-moderation` | moderation queue |
| `admin/admin-uploads` | uploads, storage |

Deliberately not drawn: loading skeletons (stay as-is), inline form errors and
toasts (text, no art), PWA install prompt (carries the brand mark), auth forms
(brand mark), admin login/MFA (operate tool, text states).
