# Empty states

Phase 9/16. Inventory of every empty surface, and whether it offers a next action.

## Verified in the browser

| Route | Copy | CTA |
|---|---|---|
| `/saved` | *No saved videos* / *Tap Bookmark on any video — it will appear here.* | **none** |
| `/activity` | *No activity yet* / *When creators and shoppers interact with you, it will show up here.* | **none** |
| `/alerts` | *No alerts yet* / *Tap "Price drop alert" on a product page…* | *Browse Discover* → `/discover` |
| `/search/results?q=…` (Creators/Brands) | *No results for "…"* / *Try searching for products, creators, or hashtags on Getnayi.* | *Clear search* / *Discover* |
| `/upload` (no media) | *Add a video to continue.* as `role="alert"` | — |

## Full inventory (source + runtime)

| Surface | Copy | CTA |
|---|---|---|
| `FeedStates` | *No videos yet* / *Follow some creators…* or *Be the first to upload a product video.* | *Find creators* → `/discover`, *Upload a video* → `/upload` |
| `ProfileGrid` | *No reviews yet* / *No liked videos* / *Nothing saved* | `/upload`, `/discover` |
| `HashtagExplore` | *No hashtags yet* / *Be the first to tag a video with a hashtag.* | **none** |
| `HashtagExplore` (search) | *No hashtags found* | *Clear search* |
| `TrendingNext` | *Nothing trending yet* / *Videos with the most likes land here first.* | **none** |
| `CategoriesClient` | *No categories yet* | **none** |
| `BrandClient` / `CreatorClient` / `ProfileClient` | *No videos yet* / *Check back soon.* | **none** |
| `h/[tag]` | *No videos yet* / *No videos have been tagged #x. Be the first to post!* | *Create a video* → `/upload` |
| `best/[slug]` | *No results yet for x under y* | *Explore discover* → `/discover` |
| followers / following | *No followers yet* / *Not following anyone yet* / *No results* | **none** |
| comments (page + sheet) | *No comments yet* / *Be the first to share your thoughts.* | **none** |
| `MediaSettings` | *No videos yet* / *Videos you upload will show up here.* | *Upload a video* |
| `settings/legal`, `/legal` | *No published policies yet.* / *No legal documents are available right now.* | **none** |
| upload `CategorySection`, `CreatorSetup` | *No categories available right now. Try again later.* | **none** |
| `SearchNext` | *No results for "x"* | **none** |
| `BlockedUsersClient` | *No results for "x"* / *Try a different name or username* | **none** |
| `ProductQA` | *No questions yet — ask the first one!* | implicit (ask input is adjacent) |

## Findings

1. **14 of 25 empty states have no CTA.** The shared `components/states/EmptyState.tsx`
   supports an optional CTA but is **never used** — only its own unit test imports
   it. Every surface hand-rolls monochrome-icon + title + body, which is why CTA
   coverage is inconsistent.
2. **Two empty states are unreachable**: `ActivityClient` and `AlertsClient` both
   render a *"Sign in…"* branch, but `(main)/layout.tsx` already redirects anonymous
   users — dead defensive code.
3. **The Creators/Brands empty state masks a real defect**: it renders
   *No results for "…"*, which reads as "no match", when the underlying query can
   never match anything (see `FEATURE_GAP.md`). The user is told to try a different
   search for a query that was never the problem.

## Recommendation

Adopt `EmptyState` as the single implementation and give every state a next action
(`Saved`, `Activity`, `Trending`, `Categories`, `Hashtags`, `Followers`, `Following`,
`Comments`, profiles). This is a consistency fix, not a redesign.
