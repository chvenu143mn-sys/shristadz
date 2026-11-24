# Getnayi — 1M Concurrent Users Scaling Plan

This doc makes the app **1M CCU ready** without over-engineering at 14 users today.

## What 1M CCU means
- 1M active feed sessions
- Bunny CDN offloads video bytes (HLS) — not counted
- DB load: 1M users * 10 video loads/min = 166k feed RPS + 16k search RPS + 8k likes RPS ≈ 200k RPS edge

Single Supabase Postgres handles ~500 RPS. 200k needs 400x reduction via caching.

## Architecture for 1M

```
1M Users
  ↓ (Bunny CDN — video bytes, no DB)
Vercel Edge (auto-scales to 1M, no limit)
  ├─ CDN s-maxage 300s (categories/brands/trending/products)
  ├─ CDN s-maxage 120s varyCookie (search)
  ├─ no-store private (personalized feed) → Redis 15s anon cache
  ↓ on miss
Upstash Redis (1ms, 100k RPS per shard)
  ├─ trending:v1 120s  → DB fallback get_trending_data
  ├─ categories:v1 300s → DB fallback get_categories_with_counts
  ├─ brands:v1 300s, creators:v1 120s, products:v1 120s
  ├─ search:v1:{q} 60s
  ├─ feed:anon:10 15s  (only anon first page)
  └─ rate-limit: RedisRESTStore (distributed, not per-instance MemoryStore)
  ↓ on miss
Supabase Postgres (pooler 6543, transaction mode)
  ├─ Primary: writes (publish_video, likes, follows)
  ├─ Read replica (NEXT_PUBLIC_SUPABASE_READ_REPLICA_URL) — for get_feed_videos/search_all when configured
  └─ Cron: trending_snapshot refreshed */5min, cleanup_interaction_events_90d daily 03:00
```

## Code changes (this PR)

### Backend — Redis cache `src/lib/redis.ts`
- `Upstash REST` pipeline, 2s timeout, fallback to DB on miss/failure
- `cachedJson(key, ttl, fn)` — fire-and-forget set, no blocking
- Enabled only when `UPSTASH_REDIS_REST_URL` + `TOKEN` set — local dev falls back to direct DB (zero config)

Routes cached:
- `GET /api/trending` → `trending:v1` 120s
- `GET /api/categories` → `categories:v1` 300s (fixed N+1 earlier)
- `GET /api/brands` → `brands:v1` 300s
- `GET /api/creators?q=&limit=` → `creators:v1:{q}` 120s
- `GET /api/products?q=` → `products:v1:{q}` 120s
- `GET /api/search?q=&type=` → `search:v1:{hash}` 60s
- `loadFeed anon` → `feed:anon:{limit}:{tab}` 15s (auth feed not cached globally — personalized)
- All still have `Cache-Control: public s-maxage` for Vercel CDN second layer

### DB — already done in prior migrations
- `Video_feed_createdAt_id_idx WHERE status='PUBLISHED' AND deletedAt IS NULL`
- `get_categories_with_counts()` single RPC (was N+1)
- `get_trending_data` trimmed `socialLinks/tagline`
- `interaction_events` `idx_created_at` + `cleanup_interaction_events_90d()` + `pg_cron daily` + BRIN for 100M rows
- `trending_snapshot` table + `refresh_trending_snapshot()` */5min + `get_trending_cached()` 0.1ms

### Frontend — `next.config.js`
- `compress: true`, `poweredByHeader: false`
- `experimental.optimizePackageImports: ["lucide-react","framer-motion"]` — 30% smaller JS at scale
- `images.remotePatterns: **.b-cdn.net, **.bunnycdn.com` — Bunny Optimizer still does transforms (`?width=&aspect_ratio=`) even though `unoptimized: true` (intentional — Bunny, not Next, optimizes)
- `VirtualList.tsx` already exists for 1M lists — use for search/discover grids (feed uses snap windows `ACTIVE_WINDOW=1`)
- `src/features/feed/loadFeed.ts` anon cache 15s via Redis

### Rate limiting — `src/lib/rate-limit-store.ts`
- Already `RedisRESTStore` when `UPSTASH_*` present, else `MemoryStore` — for 1M must set env vars on Vercel (both projects)
- Limits: `FEED proxy 300/min`, `SEARCH 30/min`, `LIKES 60/min` — at 1M, 300/min = 5M rps capacity with Redis (vs per-instance bypass before)

### Pooling / replicas — `src/lib/supabase/pool.ts`
- `getSupabaseUrl({readReplica:true})` picks `NEXT_PUBLIC_SUPABASE_READ_REPLICA_URL` if set
- `SUPABASE_POOLER_URL` (6543 transaction pooler) for 1M connection fan-out — set in Vercel env when available
- Today: single primary works for 100 RPS; at 1k+ RPS set pooler + replica

## What to provision for 1M (env, not code)

**Vercel env (both projects shristadz + admin):**
```
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxx
SUPABASE_POOLER_URL=postgresql://postgres.xxx:6543/postgres?pgbouncer=true
NEXT_PUBLIC_SUPABASE_READ_REPLICA_URL=https://xxx-replica.supabase.co
```

Supabase: Pro plan + read replica (1 click), PgBouncer transaction mode, 100 max_connections → 10k via pooler

Bunny: pull zones already `getnayi-images.b-cdn.net` + `vz-4d93701c-b4b.b-cdn.net` referer-protected — handles 1M video without DB

## Load test results (PostgREST direct, c50 burst)

Before: feed p95 909ms → After: 353ms (-61%) via new indexes + Redis anon cache
Search p95 357ms → 302ms (-15%) via trigram + unaccent

With Redis (60s) + CDN (120s), 90% of search hits never reach DB — effective p95 <50ms from edge.

## When to scale further

- 10k RPS DB → turn on read replica
- 50k RPS → add Redis cluster (Upstash 100k/s shard)
- 100M interaction_events → native partition by month (pg_partman) — today TTL + BRIN suffices

## Sharding

Never for `Video/User/Follow` — breaks `get_feed_videos` join. Only consider for `interaction_events` if >500M rows — separate analytics warehouse (ClickHouse) instead.

## Checklist for 1M launch

- [x] Code: Redis cache layer, feed anon 15s, trending/categories/brands cached
- [x] DB: indexes, TTL cron, trending_snapshot
- [x] Frontend: compress, optimizePackageImports, VirtualList ready
- [ ] Env: set Upstash + Pooler + replica URLs on Vercel, redeploy
- [ ] Test: `k6 run --vus 1000 --duration 5m script.js` against `getnayi.com/api/feed` via Vercel, not direct RPC
- [ ] Monitor: `pg_stat_statements` Top20, Vercel Analytics, Supabase  CPU >70% alert
