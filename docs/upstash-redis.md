# Upstash Redis — Setup Guide

The app's rate limiter already supports Upstash Redis out of the box.
`src/lib/rate-limit-store.ts` picks `RedisRESTStore` automatically when the
Upstash REST env vars are present; otherwise it falls back to the in-memory
`MemoryStore`. No code changes are required — this guide is pure configuration.

## Why

The in-memory store works per serverless instance. Vercel runs many instances
in parallel, so a user could bypass per-instance limits by landing on different
instances. Redis gives one shared counter across ALL instances — the "industry
standard" hard limits mentioned in the security pass.

## Step 1 — Create the Upstash database

1. Go to https://console.upstash.com → **Create Database**
2. Name: `shristy` · Region: **Washington DC (iad1)** — closest to Vercel's
   default region · Type: Global (or Regional — Regional is fine)
3. On the database page, open the **REST API** tab. You need two values:
   - `UPSTASH_REDIS_REST_URL` (e.g. `https://xxxx.upstash.io`)
   - `UPSTASH_REDIS_REST_TOKEN` (long random string)
4. The free tier (~10k commands/day) is plenty for this app's rate limiting.

## Step 2 — Set the env vars

**Vercel (both projects):**

- Project `shristadz` (main app, root dir `/`)
- Project `shristadz-ti2y` (admin app, root dir `apps/admin`)

For each: Vercel Dashboard → Project → **Settings → Environment Variables**:

```
UPSTASH_REDIS_REST_URL   = https://<your-db>.upstash.io
UPSTASH_REDIS_REST_TOKEN = <token>
```

Add them to **Production** (and Preview/Development if you want).

**Local dev** — append to `.env.local` (main app) and `apps/admin/.env.local`:

```
UPSTASH_REDIS_REST_URL=https://<your-db>.upstash.io
UPSTASH_REDIS_REST_TOKEN=<token>
```

## Step 3 — Redeploy

Push a commit (or click **Redeploy** on the latest deployment in the Vercel
dashboard). At module load, `createRateLimitStore()` reads the env vars and
instantiates `RedisRESTStore` — every rate-limited route switches over:

upload, like, save, follow, comment, report, login, signup, search, admin.

## Step 4 — Verify

1. Open the Upstash console → **Redis CLI** (or the Data browser).
2. Visit any rate-limited endpoint a few times (e.g. `GET /api/search?q=x`).
3. You should see keys like `rl:1723....:search:ip:1.2.3.4` appearing —
   format is `rl:{bucketStart}:{route}:{scope}:{key}`.

## How it works (no code needed)

`RedisRESTStore` is a fixed-window counter over the Redis REST API using
plain `fetch()` — no npm packages:

- `INCR rl:{bucketStart}:{key}` — increment the current window's counter
- `TTL` + `EXPIRE ... NX` — set the bucket to expire at window end
- If `count > limit` → `429` with `Retry-After` (same response as before)

Fallback: if the env vars are ever missing, the app silently uses
`MemoryStore` — the public `rateLimit()` API never changes.

## Optional — Redis data cache for GET responses

Public GET routes already cache at the CDN layer via
`sharedCacheHeaders()` (`src/lib/http.ts`) — `Cache-Control: public, s-maxage,
stale-while-revalidate` — which Vercel serves from the edge. That covers
feed/search/categories/trending etc. with zero Redis usage.

Add a Redis data cache only if you need server-side DB-result caching (e.g.
cache `SELECT` results for 60s to cut Supabase load). If you do, follow the
existing pattern: add `get/set` methods to `RedisRESTStore` using the same
`fetch(`${url}/pipeline`)` REST calls, and a small `redisJson(key, ttl, fn)`
helper. Do not cache personalized responses (feed with cookie variance,
saved/liked state) — those already use `varyCookie: true` for a reason.

## Cost & limits

- Free tier: 10,000 commands/day (rate limiting uses ~2-4 per request that
  hits a limit bucket... realistically: 1 INCR + 1 TTL per rate-limited call)
- Every rate-limited API call = 2 commands. At ~4M monthly API calls you'd
  outgrow free tier — irrelevant at launch scale.
