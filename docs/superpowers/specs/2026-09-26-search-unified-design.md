# Design Spec: Unified Search v2 — Instagram-Style Multi-Type Search

## Context

**Reading this as:** Instagram-style unified search for a mobile-first social commerce app (beauty shoppers, Gen-Z).

The search page at `/search/results` currently shows 5 tabs (All, Videos, Creators, Brands, Products) via `SearchNext.tsx`. It is missing **hashtags** — the single most important content-type for discovery on platform-native video apps. The DB already has a `Hashtag` table with `videoCount`, and a `videos_by_hashtag` RPC, but `search_all` doesn't query hashtags.

Additionally, the UX lacks: recent searches, trending hashtags, matched-text highlighting, infinite scroll (cursor-based), input debouncing, and single-flight request dedup.

## Goals

1. **Add hashtags as a 5th search result type** — leveraging existing `Hashtag` table + `pg_trgm` extension
2. **Instagram-style search surface** — fixed search bar with recent searches + trending hashtags
3. **Matched-text highlighting** in result titles/labels
4. **Client-side performance** — 300ms debounce, single-flight dedup, cursor-based infinite scroll
5. **No backend strain** — existing Redis cache (120s TTL for anon) + timeout guard (8s) remains intact

## Non-Goals

- Real-time search-as-you-type (300ms debounce is the floor)
- Search ranking beyond `ilike` + `pg_trgm` similarity (no ML ranking in Phase 1)
- Cross-tab aggregation (each tab is independently paginated)

## Architecture

### Backend: `search_all` RPC Upgrade

**New migration:** `202609250003_search_hashtags.sql`

The existing `search_all` RPC will be recreated with `hashtags` added as a result type alongside `videos`, `creators`, `brands`, `products`, `categories`. Hashtag search uses `pg_trgm` similarity for fuzzy matching:

```sql
-- Hashtag query in search_all
if p_type in ('all','hashtags') then
  v_results := jsonb_set(v_results, '{hashtags}', (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'tag', h."tag",
        'videoCount', h."videoCount",
        'viewCount', coalesce(sum(v."viewCount"), 0)
      )
      order by similarity(h."tag", v_q) desc nulls last, h."videoCount" desc
    ), '[]'::jsonb)
    from public."Hashtag" h
    join public."VideoHashtag" vh on vh."hashtagId" = h."id"
    join public."Video" v on v."id" = vh."videoId"
    where v."status" = 'PUBLISHED'
      and v."deletedAt" is null
      and public.video_visibility_ok(v, v_viewer_id)
      and (v_q = '' or h."tag" ilike '%' || v_q || '%' or similarity(h."tag", v_q) > 0.2)
    group by h."id", h."tag", h."videoCount"
    limit v_limit
  ));
end if;
```

**Index additions:**
```sql
create index if not exists "Hashtag_tag_trgm_idx" on public."Hashtag" using gin ("tag" gin_trgm_ops);
create index if not exists "Hashtag_videoCount_idx" on public."Hashtag"("videoCount" desc);
```

### API Route (`/api/search`)

No structural change needed — already calls `search_all` and returns `Record<string, unknown[]>`. The response will now include a `hashtags` array when `type=all` or `type=hashtags`. Cache keys already include the `type` param, so each tab gets independent caching.

### Frontend: `SearchNext.tsx` Rewrite

**Reading this as:** a mobile-first search surface, Instagram-style, with a dark glass aesthetic.

#### Component Structure

```
SearchRoot (page-level, wraps SearchNext)
└─ SearchNext (client component)
   ├─ SearchShell (layout: max 960px on desktop)
   │  ├─ SearchHeader (sticky top: back btn + search input)
   │  ├─ SearchTabs (inline-scroll chip tabs: All, Videos, Products, Hashtags, Creators, Brands)
   │  ├─ SearchContext (empty state OR results)
   │  │  ├─ SearchRecent (when query empty: recent searches + trending)
   │  │  └─ SearchResults (when query set: per-tab sections)
   │  │     ├─ SearchSectionVideos
   │  │     ├─ SearchSectionProducts
   │  │     ├─ SearchSectionHashtags
   │  │     ├─ SearchSectionCreators
   │  │     └─ SearchSectionBrands
   │  └─ SearchMoreSentinel (infinite scroll trigger)
   │  └─ SearchError (retry)
   │  └─ SearchEmpty (no results)
   └─ SearchLoadingSkeleton (shimmer during fetch)
```

#### Key UX Patterns

1. **Debounced input (300ms):** `useDebounce` hook delays the fetch until the user pauses typing.
2. **Single-flight dedup:** Concurrent identical queries share one network request via a `Map<string, Promise>`.
3. **Cursor-based infinite scroll:** Each result type has its own cursor. "Load more" loads all types simultaneously.
4. **Recent searches:** Stored in `localStorage` under `getnayi:search-history`. Max 8 entries. Click to re-run search.
5. **Trending hashtags:** From `trendingSearches` constant (6 seeded terms). Clicking navigates to `/search/results?q=...&tab=hashtags`.
6. **Matched-text highlighting:** `highlightMatch(text, query)` splits text into matched/unmatched spans with the `sr-highlight` CSS class.
7. **Tab persistence:** Active tab stored in URL query param (`tab=videos`) so users can share/bookmark.

#### Result Card Designs

- **Hashtag card:** `#tag` in bold, `N videos` subtitle → navigates to `/h/tag`
- **Video card:** 4:3 thumbnail with creator overlay → navigates to `/feed?v=id`
- **Product card:** 1:1 image, title (2-line clamp), price → opens product link
- **Creator/Brand row:** Avatar + name + handle → navigates to `/creator/id`

#### API Communication

The frontend sends a **single** request:
```
GET /api/search?q=<query>&type=all&limit=24
```

Response shape:
```json
{
  "videos": [...],
  "products": [...],
  "hashtags": [{"tag": "...", "videoCount": 42, "viewCount": 1024}],
  "creators": [...],
  "brands": [...],
  "categories": [...]
}
```

For cursor-based pagination, the API returns `nextCursor` per type. But since `search_all` currently returns a flat result with a shared `limit`, we'll use a **page-count** approach: each "load more" increments a `page` param sent to the API, which the API translates into `p_cursor` internally via `LIMIT ... OFFSET`.

Actually — `search_all` already supports `p_cursor` (timestamp-based). We'll extend the API route to accept `page` and compute the offset cursor client-side, passing it back through the RPC's cursor param.

#### Empty/Error States

- **Empty query:** Show recent searches + trending hashtags in a scrollable chip layout
- **Empty results:** "No results for 'query'" with a retry button
- **Error:** "Something went wrong — try again" with retry (preserving scroll position)
- **Tab empty:** If specific tab has no results, show "No [tab] results — try 'all'"

## CSS

All styles under `src/features/search/search.css` with the `sr-*` prefix. Design tokens via CSS variables mapped to the site's `--color-*` tokens (charcoal surfaces, white ink, orange accent).

### New element styles:
- `.sr-highlight` — orange `#FF6A00` background on matched text
- `.sr-recent-chip` — rounded pill, transparent bg, recent searches with X to remove
- `.sr-trending-chip` — rounded pill, orange border, trending hashtags
- `.sr-hashtag-card` — 1:1 card with `#tag` in center

## Files to Create/Modify

| File | Action | Description |
|------|--------|-------------|
| `supabase/migrations/202609250003_search_hashtags.sql` | CREATE | New migration adding hashtags to search_all + indexes |
| `src/features/search/SearchNext.tsx` | REWRITE | Full rewrite for unified multi-type + UX upgrades |
| `src/features/search/search.css` | EXTEND | New styles for highlight, recent, trending, hashtag cards |
| `src/lib/hashtags.ts` | EXTEND | Add `highlightMatch()` helper |
| `src/app/api/search/route.ts` | MINOR | Support `page` param → cursor passthrough |
| `src/components/ui/HashtagCard.tsx` | CREATE | Reusable hashtag result card (optional, depends on scope) |

## Caching Strategy

- **Anonymous:** Redis 120s TTL + 600s stale-while-revalidate (already in place)
- **Logged-in:** No-store (viewer-dependent visibility, already in place)
- **Client:** React state holds current results; on tab switch we don't refetch unless the query changed
- **Debounce + single-flight** prevents thundering herd on rapid input

## Rate Limiting

- Existing: `SEARCH={limit:30, windowMs:60000}`, `SEARCH_HOUR={limit:300, windowMs:3600000}`
- No changes needed — debounce + single-flight naturally reduces request volume

## Risk Assessment

1. **Hashtag table may be empty** — the `search_all` RPC handles empty results gracefully (returns `'[]'::jsonb`), so no backend errors.
2. **`similarity()` from pg_trgm may be slow on large datasets** — mitigated by: (a) the `Hashtag_tag_trgm_idx` GIN index, (b) 8s timeout in the API layer via `withTimeout`, (c) Redis caching.
3. **Client memory for storing results** — each type is capped at 24 items per page, so memory is bounded.

## Testing

- `src/features/search/Search.test.tsx` — unit tests for `useDebounce` hook + `highlightMatch`
- Visual tests: new screenshots for search results page with all 5 tabs + empty state
- The existing auth-pages visual tests should be unaffected