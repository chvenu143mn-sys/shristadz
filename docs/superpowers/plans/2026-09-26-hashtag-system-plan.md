# Implementation Plan — Hashtag System

## Tasks (ordered)

1. **Migration**: `supabase/migrations/202609250004_hashtag_system_full.sql`
   - `get_trending_hashtags` RPC + indexes
   - `get_hashtag_detail` RPC + indexes

2. **Trending API**: `src/app/api/hashtags/trending/route.ts`
   - 60s Redis anon cache, SEARCH + SEARCH_HOUR rate limits
   - Page-based pagination (page + limit params)

3. **Detail API**: `src/app/api/hashtags/[tag]/detail/route.ts`
   - 120s Redis anon cache, SEARCH rate limits
   - Returns detail + related + topCreators

4. **Explore page**: `src/app/(main)/hashtags/page.tsx`
   - Server-rendered shell → `HashtagExploreNext` client
   - Imports `trending.css`

5. **Explore component**: `src/features/hashtags/HashtagExploreNext.tsx`
   - Search bar (debounced, single-flight)
   - Trending grid
   - Recent searches (localStorage)
   - Loading/empty/error states

6. **Explore styles**: `src/features/hashtags/hashtags-explore.css`
   - `.hn-` prefixed tokens from design system

7. **Hashtag landing page**: Rewrite `src/app/(main)/h/[tag]/page.tsx`
   - Server renders header (tag, videoCount, viewCount)
   - Top/Recent tabs (server-rendered, cursor pagination)
   - Related hashtags rail
   - Video grid (reuse existing grid)

8. **Client utils**: `src/lib/hashtags.ts`
   - Add `suggestHashtags(query, localTrending)` with 8 unit tests

9. **Caption autocomplete**: `src/features/upload/UploadNext/parts/CaptionSection.tsx`
   - Show dropdown after `#` + char
   - Click to insert

10. **Fix HashtagText**: `src/components/HashtagText.tsx`
    - Replace hardcoded `#1D9BF0` with `var(--brand)`

11. **Tests**: `src/lib/hashtags.test.ts`
    - 8 cases for `suggestHashtags`

12. **Verification**:
    - `npm run typecheck`
    - `npm run lint`
    - `npm run verify:css`
    - `npm run verify:illustrations`
    - `npm run verify:tokens`
    - `vitest run src/lib/hashtags.test.ts`

## Notes
- Trending grid: 2-col mobile → 3-col tablet → 4-col desktop (max 960px shell)
- Video grid: reuse `sr-grid` / `sr-card` classes from search.css (already imported in `/h/[tag]`)
- All RPC calls use `withTimeout(8s)` + try/catch graceful degradation
- `getNayi:hashtags-trending` Redis key pattern: `trending:hashtags:v1:${page}`
