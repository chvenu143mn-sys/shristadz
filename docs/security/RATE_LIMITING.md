# Rate Limiting Architecture

## Overview

Getnayi implements a comprehensive, database-backed rate limiting system for both the main application and the admin panel. Rate limits can be configured through the Admin Panel without requiring code changes or application redeployment.

## System Architecture

### Components

1. **Rate Limit Store** (`rate-limit-store.ts`)
   - Shared counter backend using Upstash Redis (when configured)
   - Falls back to in-process in-memory Map when Redis is unavailable
   - Two window algorithms (verified 2026-10-30): **fixed window** on Redis — keys are `rl:{bucketStart}:{bucket}` aligned to the minute — and **sliding window** in the in-memory fallback
   - Provides atomic consume operations that cannot be bypassed by race conditions

2. **Policy Registry** (`rate-limit-config.ts`)
   - Centralized definition of all admin API routes and their default limits
   - 65 route keys defined in `ADMIN_RATE_LIMITS`
   - Route patterns normalized for consistent identification
   - Category classification: read, write, expensive, auth, sensitive, destructive, webhook

3. **Policy Loader** (`rate-limit-policy.ts`)
   - Database-backed policy configuration via `admin_rate_limit_policies` table
   - 30-second cache with automatic refresh
   - Resolution order: DB override (enabled) → DB override (disabled) → hardcoded default → null
   - Admin UI displays effective policies and allows modification

4. **Enforcement** (`session.ts` in admin, `middleware.ts` in main)
   - Admin API: `requireAdminWithRateLimit()` enforces per-route limits
   - Proxy/Edge: `rateLimitGuard()` applies global 300/min ceiling
   - IP extraction via trusted headers (x-real-ip, x-vercel-forwarded-for)

## Database Schema

### `admin_rate_limit_policies` Table

```sql
-- Migration: 202610290001
-- Columns:
-- route_key: text (matches AdminRateLimitKey)
-- method: text ('GET', 'POST', 'PATCH', 'DELETE', '*')
-- enabled: boolean (true = use these values, false = fall back to default)
-- limit_count: integer
-- window_seconds: integer
-- scope: text ('ip' | 'user' | 'admin' | 'global')
-- category: text (metadata, not enforced)
-- notes: text (optional explanation)
-- updated_by: text (admin user ID)
-- updated_at: timestamp
-- PRIMARY KEY: (route_key, method)
```

### Seed Data

All 65 route keys are seeded with `enabled: false`. Those rows are inert: the Admin UI reports them as `Default` (`hasOverride: false`) and enforcement uses the hardcoded limits.

## Scope Semantics

The scope determines how rate-limit buckets are keyed:

### `ip` Scope
- **Key format**: `rl:admin:{routeKey}:{trustedClientIP}`
- Shared by all authenticated users from the same IP address
- Default scope for most admin routes
- Prevents abuse from a single network location

### `user` Scope
- **Key format**: `rl:admin:{routeKey}:{userId}`
- Per-authenticated-user limit
- Bypasses rate limit for other users
- Admin-only routes cannot use `user` scope (no admin user distinction in main app)

### `admin` Scope
- **Key format**: `rl:admin:{routeKey}:{adminId}`
- Same as `user` but semantically distinct
- Used when the policy specifically targets admin users

### `global` Scope
- **Key format**: `rl:admin:{routeKey}`
- Shared across all callers (any IP, any user)
- Useful for preventing any single user from overwhelming a route
- Not an aggregate limit across all routes

## Trusted Client IP Extraction

IP addresses are extracted using a trust chain (highest priority first):

1. `x-real-ip` - Set by Vercel edge (client-supplied values are stripped)
2. `x-vercel-forwarded-for` - Vercel's own forwarded chain (leftmost = client)
3. `x-forwarded-for` (rightmost hop) - Trusted proxy convention

Invalid IPs fall through to "unknown" bucket (fail-closed for rate limiting).

## Route Coverage

### Admin Application Routes (65 total)

All routes covered by `ADMIN_RATE_LIMITS` in `rate-limit-config.ts`:

| Route Key | Pattern | Method | Default Limit | Category |
|-----------|---------|--------|---------------|----------|
| users | /api/users | * | 20/min | write |
| videos | /api/videos | * | 60/min | read |
| deals | /api/deals | * | 60/min | read |
| ... | ... | ... | ... | ... |

Full list in `ROUTE_DEFINITIONS` array at the end of `rate-limit-config.ts`.

### Main Application Routes

The main application has hardcoded rate limits for:
- Login: 5/min (60/min hourly cap)
- Signup: 3/hour (5/day max)
- Comments: 20/min
- Likes: 60/min
- Uploads: 5/hour
- Search: 30/min (300/hour)
- Billing operations: 3-5/min

## Policy Conflict Resolution

```
┌─────────────────────────────────────────────────────────────┐
│ Resolution Order for Rate Limit Policies                      │
├─────────────────────────────────────────────────────────────┤
│ 1. DB policy with enabled=true → Use its values             │
│ 2. DB policy with enabled=false → Fall back to default      │
│ 3. No DB policy → Use hardcoded default                     │
│ 4. No default either → No rate limit (returns null)         │
└─────────────────────────────────────────────────────────────┘
```

When `enabled=false` in the DB, the row is inert: `listAllPolicies()` reports the effective default values with `hasOverride: false` (the panel shows `Default`), and enforcement uses the hardcoded default with scope `ip`.

## Cache Behavior

- Policy cache TTL: 30 seconds
- Cache is invalidated on:
  - Policy upsert (admin UI save)
  - Policy deletion (admin UI remove)
  - Wildcard policy changes affect all method-specific lookups

## Enforcement Flow

```
Request → Proxy (120/min edge) → rateLimitGuard (300/min global) 
       → requireAdminWithRateLimit → resolvePolicy → rateLimitStore.consume
       → Route Handler
```

Multiple layers provide defense-in-depth:
1. Edge proxy: 120/min per IP
2. API guard: 300/min per IP (admin panel)
3. Route-specific: Per-action limits from DB or defaults

## Administrative Controls

### Admin Panel Rate Limit Management

Located at `/admin/api/admin-rate-limits` - full CRUD operations:

- **List**: GET `/api/admin-rate-limits` - Lists all 65 routes with effective policies
- **Get**: GET `/api/admin-rate-limits/{routeKey}:{method}` - Single policy
- **Update**: POST `/api/admin-rate-limits/{routeKey}:{method}` - Create/update override
- **Delete**: DELETE `/api/admin-rate-limits/{routeKey}:{method}` - Remove override

### Safe Value Bounds

```typescript
MAX_LIMIT = 100,000       // Maximum requests per window
MAX_WINDOW = 86,400       // 24 hours maximum window
MIN_LIMIT = 1             // At least 1 request allowed
MIN_WINDOW = 1            // Minimum 1 second window
```

### Policy Disable Behavior

Setting `enabled: false` removes the override and reverts to the hardcoded default. This is safe - the endpoint still has protection from:
1. Edge proxy (120/min)
2. API guard (300/min)
3. Route-specific default

## Database Counter Store (Upstash Redis)

When `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured:

- Counters are shared across all Vercel serverless instances
- Rate limits hold across cold starts
- Atomic Redis operations prevent race conditions
- In-memory fallback when Redis is unavailable (limits per-instance)
- **Window shape (observed live 2026-10-30)**: the Redis store is a **fixed
  window** bucketed per minute (`rl:{bucketStart}:{bucket}`, `rate-limit-store.ts:100`).
  `Retry-After` is therefore aligned to the minute boundary (observed values
  29s and 7s during E2E), not to the first request of the burst.

## Security Considerations

1. **No Silent Disable**: Impossible to disable all rate limiting via policy override
2. **IP Spoofing Prevention**: Trusted headers validated, client-supplied values rejected
3. **RLS Protection**: Policy read/write restricted to `service_role` only
4. **Audit Logging**: All policy changes logged via `logAdminAction`
5. **Scope Validation**: Only `ip`, `user`, `admin`, `global` scopes accepted

## Known Limitations

1. **In-memory fallback**: Without Redis, limits are per-instance (not global)
2. **Fixed window on Redis**: bursts spanning a minute boundary can admit up to
   2× the configured limit within a short span (e.g. 20 allowed at :59.9s +
   20 at :00.1s). The in-memory fallback is sliding, so behavior differs by
   backend. Acceptable for admin-API protection; revisit if a strict-sliding
   or token-bucket semantic becomes required.
3. **Auth runs before the route-specific limit**: `requireAdminWithRateLimit`
   (`session.ts:108`) authenticates first, so unauthenticated requests get
   401/403/307 and never consume route-specific buckets. Unauthenticated flood
   protection is still layered: proxy `API_PROXY` 120/min per IP and
   `rateLimitGuard` 300/min per IP both run before/alongside auth. Verified
   behavior, not an accidental gap — but it means route-policy limits apply
   only to authenticated admins.
4. **Cache lag for out-of-band DB writes**: policy changes through the admin
   API invalidate the in-process cache immediately (E2E-proven: enforcement
   changed on the very next request). Rows written directly via the SQL editor
   take effect within the 30s cache TTL per instance.
5. **Multi-instance propagation not exercised locally**: the E2E ran against a
   single local dev server. Cross-instance propagation rests on the shared
   Upstash counters (verified reachable, `PING` → `PONG`) plus the 30s policy
   TTL per instance — re-run `scripts/verify-rl-e2e.mjs` against staging to
   observe it on real Vercel instances.
6. **Admin-only**: Main application uses a different, non-configurable system
7. **Query string stripped**: Route keys derived from path, not including query params

## End-to-End Verification (2026-10-30)

`scripts/verify-rl-e2e.mjs` exercises the REAL running admin app — no
simulations, no unit-test mocks. It unlocks the gate with `ADMIN_ACCESS_KEY`,
mints a real admin session via a service-role magiclink OTP (no password
change), then drives policy changes through the actual admin API while
hammering `/api/users` and counting 429s.

**Setup used**: local admin dev server (`next dev -p 3001`, Next.js 16.3.1),
live Supabase (`admin_rate_limit_policies` = 65 rows), live Upstash Redis.

**Result: 19 / 19 checks passed** (re-run twice, deterministic both times).

| Step | What was proven | Observed |
|------|-----------------|----------|
| Auth probe | Session + gate reach admin API | `GET /api/admin-rate-limits` → 200, **65 policies listed** |
| Baseline | Hardcoded default enforced with no override | 25 requests → **20 OK, 5×429** (ADMIN_WRITE 20/min) |
| Override | DB policy changes live enforcement **without redeploy** | `POST /api/admin-rate-limits` 3/min global → next requests **3 OK, 5×429**, `Retry-After: 29` |
| Cache | API write invalidates policy cache **immediately** | no 32s TTL wait needed — enforcement flipped on the next request |
| Tighten | Tightening a live policy tightens enforcement | `POST` 1/min → **1 OK, 4×429** |
| DB + audit | Write landed correctly and was audited | row `limit_count=1, enabled=true, scope=global, updated_by=<admin id>`; `admin_audit_log` row with `action=rate-limit.policy.upsert`, `admin_id` matches session user |
| Restore | Removing the override restores the default | `DELETE` → override gone → disabled seed row restored → table back to **65 rows** → **5/5 OK** (default 20/min active again) |

Auth ordering observed: unauthenticated requests are redirected (307) before
the route policy is consulted — see Known Limitations #3.

### Repro

```bash
# 1. admin dev server
cd apps/admin && npm run dev        # :3001
# 2. from repo root
node scripts/verify-rl-e2e.mjs      # exits 0 iff all 19 checks pass
```

Helper scripts: `scripts/check-rl-table.mjs` (inspect seed state),
`scripts/fix-rl-seed.mjs` (re-assert the 65 seed rows idempotently).

## Testing

Run the rate-limit tests (admin suite must run from `apps/admin`):
```bash
cd apps/admin
npx vitest run                      # full admin suite (211 tests)
npx vitest run src/lib/rate-limit-scope.test.ts    # scope semantics (20)
npx vitest run src/lib/rate-limit-policy.test.ts   # policy resolution
npx vitest run src/lib/rate-limit-config.test.ts   # route coverage audit
```

Gates: `npm run verify:lib-fork` (both lib trees byte-identical),
`npm run verify:crons`, `npm run verify:css`.

## Related Files

- `apps/admin/src/lib/rate-limit.ts` - Core rate limiting primitives
- `apps/admin/src/lib/rate-limit-policy.ts` - DB policy loading
- `apps/admin/src/lib/rate-limit-config.ts` - Route definitions
- `apps/admin/src/lib/session.ts` - Enforcement in auth flow
- `apps/admin/src/proxy.ts` - Edge-level rate limiting
- `supabase/migrations/202610290001_admin_rate_limit_policies.sql` - Schema
- `scripts/verify-rl-e2e.mjs` - Live end-to-end verification (19 checks)
- `scripts/check-rl-table.mjs` / `scripts/fix-rl-seed.mjs` - DB inspection / seed repair
- `docs/qa-full-app/RATE.md` - Previous rate limiting documentation

## Change History

- 2026-10-29: Initial database-backed policy table with 65 seed rows
- 2026-10-30: Verified scope behavior, policy resolution, and endpoint coverage
- 2026-10-30: Live E2E verification 19/19 against real admin app (policy override → 429 → tighten → restore, audit row + seed parity confirmed); corrected window semantics to fixed-window-on-Redis