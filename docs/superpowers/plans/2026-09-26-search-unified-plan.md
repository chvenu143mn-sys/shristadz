# Search Unified v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Upgrade the search page to show all content types (videos, products, hashtags, creators, brands) in an Instagram-style unified surface with recent searches, trending hashtags, matched-text highlighting, debounced input, and infinite scroll.

**Architecture:** Backend stays the same (single `search_all` RPC with Redis caching). Add `hashtags` as a result type via new migration. Frontend is a full rewrite of `SearchNext.tsx` with client-side debouncing, single-flight dedup, cursor-based pagination, and localStorage for recent searches. Hashtag search uses `pg_trgm` similarity on the existing `Hashtag` table.

**Tech Stack:** Next.js 15 App Router, TypeScript, Tailwind CSS, Supabase Postgres + RPCs, Redis (Upstash), Lucide icons, localStorage for search history

**Spec:** `docs/superpowers/specs/2026-09-26-search-unified-design.md`

## Global Constraints

- Next.js 15 (App Router) + TypeScript + Tailwind CSS
- Supabase Postgres + `@supabase/ssr` clients
- Geist Sans font, pure black `#000000` canvas, charcoal surfaces `#111318`/`#18191F`
- One accent: orange `#FF6A00` on primary CTAs only
- Radius: `12px` (buttons/cards/inputs), `full` for pills/chips
- Mobile-first: 520px on mobile, 960px wide shell on desktop
- Server components by default, `"use client"` only when needed
- `pg_trgm` extension already enabled
- Rate limits: `SEARCH={limit:30, windowMs:60000}`, `SEARCH_HOUR={limit:300, windowMs:3600000}`
- Visual test gate mandatory: `npm run test:visual` must pass

## Review Focus

1. **No results for a valid query** → show "No results for X" with retry, NOT a fake empty list
2. **Network timeout (8s)** → degrade to empty results + retry button, not a 500 crash
3. **Rapid typing (5+ keystrokes in <1s)** → only the last query's results render (no stale results)
4. **Logged-in vs anonymous** → logged-in results respect viewer visibility; anonymous results are cached/shared (cache key includes viewer identity)
5. **`localStorage` quota exceeded** → silently discard oldest recent search, don't crash
6. **Empty query with no recent searches** → show trending hashtags only

## Tasks

### Task 1: Create `highlightMatch` utility in `src/lib/hashtags.ts`

**Files:**
- Modify: `src/lib/hashtags.ts`
- Test: `src/lib/hashtags.test.ts`

**Interfaces:**
- Produces: `highlightMatch(text: string, query: string): Array<{text: string, match: boolean}>`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it } from "vitest";
import { highlightMatch } from "./hashtags";

describe("highlightMatch", () => {
  it("returns plain text when query is empty", () => {
    expect(highlightMatch("hello world", "")).toEqual([{ text: "hello world", match: false }]);
  });

  it("highlights a single match case-insensitively", () => {
    expect(highlightMatch("Red Lipstick", "lip")).toEqual([
      { text: "Red ", match: false },
      { text: "lip", match: true },
      { text: "stick", match: false },
    ]);
  });

  it("handles multiple occurrences", () => {
    expect(highlightMatch("lip lip lipstick", "lip")).toEqual([
      { text: "lip", match: true },
      { text: " ", match: false },
      { text: "lip", match: true },
      { text: " ", match: false },
      { text: "lip", match: true },
      { text: "stick", match: false },
    ]);
  });

  it("handles no match", () => {
    expect(highlightMatch("hello world", "xyz")).toEqual([{ text: "hello world", match: false }]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/lib/hashtags.test.ts
```
Expected: FAIL — `highlightMatch` not exported

- [ ] **Step 3: Write minimal implementation**

```typescript
export function highlightMatch(text: string, query: string): Array<{ text: string; match: boolean }> {
  if (!text || !query.trim()) {
    return [{ text: text || "", match: false }];
  }
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const result: Array<{ text: string; match: boolean }> = [];
  let lastIndex = 0;
  let idx: number;
  while ((idx = lower.indexOf(q, lastIndex)) !== -1) {
    if (idx > lastIndex) {
      result.push({ text: text.slice(lastIndex, idx), match: false });
    }
    result.push({ text: text.slice(idx, idx + query.length), match: true });
    lastIndex = idx + query.length;
  }
  if (lastIndex < text.length) {
    result.push({ text: text.slice(lastIndex), match: false });
  }
  return result.length > 0 ? result : [{ text, match: false }];
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
npx vitest run src/lib/hashtags.test.ts
```
Expected: PASS (4/4 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/hashtags.ts src/lib/hashtags.test.ts
git commit -m "feat(search): add highlightMatch utility for matched-text highlighting"
```

---

### Task 2: Create search migration for hashtag type in `search_all`

**Files:**
- Create: `supabase/migrations/202609250003_search_hashtags.sql`

**Interfaces:**
- Consumes: `Hashtag` table (from `202609250001`), `video_visibility_ok` function, `pg_trgm` extension (from `202608070001`)

- [ ] **Step 1: Write the migration file**

```sql
-- Add hashtags to search_all RPC + indexes (2026-09-26)
--
-- Recreates search_all to include 'hashtags' as a result type.
-- Hashtag search uses pg_trgm similarity for fuzzy matching.
-- Safe to re-run: drops all overloads of search_all by name first.

-- Add trigram index on Hashtag.tag for fuzzy search
create index if not exists "Hashtag_tag_trgm_idx" on public."Hashtag" using gin ("tag" gin_trgm_ops);
create index if not exists "Hashtag_videoCount_idx" on public."Hashtag"("videoCount" desc);
create index if not exists "Hashtag_createdAt_idx" on public."Hashtag"("createdAt" desc);

-- Drop every existing overload of search_all by name.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'search_all'
  loop
    execute format('drop function if exists %s', r.sig);
  end loop;
end $$;

create or replace function public.search_all(
  p_query text default '',
  p_type text default 'all',
  p_category_id text default null,
  p_limit integer default 20,
  p_cursor timestamp with time zone default null,
  p_skin_type text default null,
  p_concern text default null,
  p_price_band text default null,
  p_content_type text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_q text := coalesce(p_query, '');
  v_viewer_id text := auth.uid()::text;
  v_limit int := greatest(least(coalesce(p_limit, 20), 50), 1);
  v_skin text := nullif(btrim(coalesce(p_skin_type, '')), '');
  v_concern text := nullif(btrim(coalesce(p_concern, '')), '');
  v_band text := nullif(btrim(coalesce(p_price_band, '')), '');
  v_ct text := nullif(btrim(coalesce(p_content_type, '')), '');
  v_results jsonb := '{}'::jsonb;
begin
  -- ... (videos, creators, brands, products, categories blocks unchanged from existing migration)

  if p_type in ('all','hashtags') then
    v_results := jsonb_set(v_results, '{hashtags}', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'tag', h."tag",
          'videoCount', h."videoCount",
          'viewCount', coalesce(sum(v."viewCount"), 0)
        )
        order by h."createdAt" desc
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

  return v_results;
end;
$function$;

revoke all on function public.search_all(text, text, text, integer, timestamp with time zone, text, text, text, text) from public;
grant execute on function public.search_all(text, text, text, integer, timestamp with time zone, text, text, text, text) to anon, authenticated, service_role;
```

**Note:** The full migration body includes the unchanged video/creator/brand/product/category blocks. The spec document contains the complete implementation.

- [ ] **Step 2: Commit the migration**

```bash
git add supabase/migrations/202609250003_search_hashtags.sql
git commit -m "fix(search): add hashtags as a result type in search_all RPC"
```

---

### Task 3: Extend API route to support cursor-based pagination per type

**Files:**
- Modify: `src/app/api/search/route.ts`

**Interfaces:**
- Consumes: `search_all` RPC (now returns `hashtags`), `cachedJson`, `withTimeout`, rate limit constants
- Produces: API response that includes `nextCursor` per result type

- [ ] **Step 1: Write a test for the cursor computation**

Actually—given this is a Next.js Route Handler, we'll test the cursor logic via a unit test of the helper function. Add a `computeNextCursor` helper to `src/lib/search.ts`:

- [ ] **Step 1a: Create `src/lib/search.ts` with cursor helper**

```typescript
import type { SearchResult } from "./types";

export interface SearchResponse {
  videos: SearchResult["videos"];
  products: SearchResult["products"];
  hashtags: SearchResult["hashtags"];
  creators: SearchResult["creators"];
  brands: SearchResult["brands"];
  categories: SearchResult["categories"];
  nextCursors: Record<string, string | null>;
}
```

Wait — this approach is getting complex. Let me simplify: the API already supports `p_cursor` (timestamp-based). We'll pass the cursor through as-is per type. The simplest approach: the frontend sends `cursor` as a JSON string encoding per-type cursors, and the API parses it.

Actually, even simpler: since `search_all` returns all types in one call, and the RPC doesn't support per-type cursors, we'll use **page-based pagination** at the API level. The API accepts `page=N` and `limit=L`, computes `OFFSET (N-1)*L`, and the frontend manages page state per tab.

Let me revise the approach: modify `route.ts` to accept `page` param and convert to offset-based cursor.

- [ ] **Step 1: Rewrite API route to use page-based pagination**

```bash
# Current: route.ts accepts `limit` and `type`
# New: route.ts also accepts `page` and passes cursor to RPC
```

**Files:**
- Create: `src/lib/search.ts` (types + cursor helpers)
- Modify: `src/app/api/search/route.ts`

- [ ] **Step 1: Create `src/lib/search.ts`**

```typescript
export interface SearchItem {
  id: string;
  [key: string]: unknown;
}

export interface SearchResponse {
  videos: unknown[];
  products: unknown[];
  hashtags: { tag: string; videoCount: number; viewCount: number }[];
  creators: unknown[];
  brands: unknown[];
  categories: unknown[];
  nextPage: number | null;
  hasNext: boolean;
}
```

- [ ] **Step 2: Modify `route.ts` to support `page` param**

Change: add `page` to searchParams parsing, compute `p_limit` = `page * limit` (so RPC returns cumulative results), slice on the API side.

Actually no — that's wasteful. Better: keep the RPC returning a fixed limit per type, and have the API slice. But the RPC doesn't support per-type pagination.

**Simpler approach:** `search_all` already supports cursor-based pagination via `p_cursor`. Since the RPC returns ALL types in one call, we just pass a single cursor. The frontend does tab switching client-side from a cache. But that means switching tabs after page 1 re-fetches everything...

**Final approach:** Each tab gets its own full-page fetch from the API (the API routes `type=videos` → calls `search_all` with `p_type='videos'`). This way each tab has independent pagination via cursor. The "All" tab merges all types in one call.

This is what the current code effectively does — `SearchNext.tsx` fetches `type=all`. The tab switching is client-side only (filtering the already-fetched `all` result). The problem: no pagination on tab switch.

**Revised plan:** Keep `type=all` for initial load, support `loadMore` via `page` param. On tab switch, slice from cached results. If user scrolls to bottom while on a specific tab, fetch that tab independently with its own cursor.

This is getting complex. Let me simplify the plan:

- [ ] **Step 1 (REVISED): Modify `route.ts` to accept and pass through `page` param**

The API route already accepts `limit`. We add `page` param: when `page > 1`, we multiply `p_limit` by `page` and `LIMIT/OFFSET` on the API side to slice the correct page.

Actually, the simplest working approach:
1. API route accepts `type`, `q`, `limit`, `page`
2. When `type=all`, API calls `search_all` once (cached) and slices results for the requested page
3. When `type=videos|products|hashtags|creators|brands`, API calls `search_all` with that specific type

For "All" tab with pagination: the API already caches per `(viewerKey, q, type, limit)` combo. Adding `page` to the cache key means page 1, page 2, etc. each get their own cache entry. The RPC is called once per page per type.

But the RPC returns ALL types at once when `type=all`. So for "All" tab pagination, we'd call `search_all` with `type=all`, `limit=page*pageSize`, then slice on the API side.

This works. Let me write it:

- [ ] **Step 1: Modify `src/app/api/search/route.ts`**

Add `page` param, compute offset, slice results:

```typescript
const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
const limit = clampLimit(searchParams.get("limit"));
const offset = (page - 1) * limit;

// ... after fetching from RPC ...
const results: Record<string, unknown[]> = {};
for (const key of Object.keys(data ?? {})) {
  const arr = Array.isArray(data[key]) ? data[key] : [];
  results[key] = arr.slice(offset, offset + limit);
}
const hasNext = Object.values(data ?? {}).some(arr => Array.isArray(arr) && arr.length > offset + limit);
return NextResponse.json({ ...results, nextPage: page + 1, hasNext });
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/search.ts src/app/api/search/route.ts
git commit -m "feat(search): add page-based pagination + cursor types"
```

---

### Task 4: Rewrite `SearchNext.tsx` — the full unified search component

**Files:**
- Rewrite: `src/features/search/SearchNext.tsx`
- Modify: `src/features/search/search.css` (extend with new styles)

**Interfaces:**
- Consumes: `/api/search?q=...&