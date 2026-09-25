# Hashtag System — Production-Grade Design Spec

## Overview
Full hashtag discovery + landing experience for Getnayi, Instagram-style.
Covers: trending explore page, hashtag landing page, caption autocomplete,
and related/similar tags. Production-grade — backend-friendly via RPC
isolation, pg_trgm filtering, 60-120s Redis caching for anon, rate limiting.

## Architecture

### New RPCs
1. `get_trending_hashtags(p_limit, p_offset, p_query?)` — `security definer`
   - Returns hashtags with videoCount, viewCount, creatorCount
   - Sorted by engagement score: `videoCount * (avg viewCount + 1)`
   - pg_trgm `similarity > 0.2` or `ilike '%query%'` when p_query provided
   - Visibility-filtered via `video_visibility_ok`
2. `get_hashtag_detail(p_tag)` — `security definer`
   - Returns tag info, videoCount, viewCount, top creator for tag
   - Related hashtags: `similarity(h.tag, p_tag) > 0.2` ORDER BY similarity DESC
   - Both visibility-filtered

### New API Routes
1. `GET /api/hashtags/trending` — page-based pagination, 60s Redis anon cache, `SEARCH` rate limits
2. `GET /api/hashtags/[tag]/detail` — 120s Redis anon cache, per-tag cache key

### Pages
1. `GET /hashtags` — `HashtagExploreNext` client component
   - Search bar (debounced 300ms, single-flight, like SearchNext)
   - Trending grid (3-col on mobile, 4-col on desktop)
   - Recent searches (localStorage, max 8)
   - Sectioned: Trending | Your recent hashtags
2. `GET /h/[tag]` — enhanced server-rendered landing page
   - Header: tag name, videoCount, viewCount
   - Tabs: Top Posts | Recent Posts (infinite scroll)
   - Related hashtags rail
   - Existing video grid preserved (cursor pagination already built)

### Client Enhancements
1. `src/lib/hashtags.ts` — add `suggestHashtags(query, localTrending)`
   - Returns tags starting with or containing typed text
   - Sorted by localTrending priority then alphabetical
   - Max 8 suggestions
2. `src/features/upload/UploadNext/parts/CaptionSection.tsx` — wire `#` autocomplete
   - Show suggestions after `#` + 1 char typed
   - Click to insert tag into caption + hashtags array

## Constraints
- No N+1 queries — all aggregation in RPC
- Visibility filtering on every query (`video_visibility_ok`)
- Cache anon queries 60-120s; logged-in = no-store
- Respect `BUNNY_WEBHOOK_ALLOWED_IPS` pattern (IP-based rate limiting)
- DESIGN.md tokens only: `--bg`, `--brand`, `--like` (#FE2C55), `--verified` (#D7D9DE)
- One accent: `--brand` (#E8491D / vermillion) on primary CTA only
- Geist Sans font (fallback: system stack)
- No glassmorphism on solid backgrounds
- Verified badge: neutral grey, no blue

## Testing
- Unit tests for `suggestHashtags` (8 cases)
- `verify:css`, `verify:illustrations`, `verify:tokens`, `typecheck`, `lint` gate
- Visual tests intentionally skipped (live DB dependency, consistent with `/search/results`)

## Migration Safety
- `202609250004_hashtag_system_full.sql` — drops all overloads of new RPCs by name first
- Idempotent: `create or replace function`, `create index if not exists`
