# Rate Limit Management System — Implementation Plan

## AUDIT FINDINGS (current state)

### What exists today
1. **Enforcement pipeline** — 3 layers:
   - Edge proxy (`apps/admin/src/proxy.ts`): API_PROXY = 120 req/min per IP for ALL API routes
   - `requireAdminWithRateLimit(request)` in `session.ts`: looks up `routeKeyFromPath` → `ADMIN_RATE_LIMITS` → applies per-route limit OR falls through to no route-specific limit
   - `rateLimitGuard()`: 300 req/min per IP broad ceiling (in `requireAdminOrResponse`)

2. **Config** — `apps/admin/src/lib/rate-limit-config.ts` (admin-only, NOT under DEBT-003):
   - `ADMIN_RATE_LIMITS: Record<AdminRateLimitKey, RateLimitSpec>` — hardcoded constants
   - `routeKeyFromPath(pathname)` — maps route paths → keys
   - Only **56 route keys** defined, mapping to ~40 actual API route dirs

3. **Unmapped routes** (only get broad 300/min + edge 120/min, no route-specific ceiling):
   - `/api/cms` and `/api/cms/[id]` — content management (writes)
   - `/api/health/detailed` — health check
   - `/api/webhooks` — webhook event management (reads + writes)
   - `/api/promotions/[id]/decide` — destructive action
   - `/api/legal/versions/[id]` — legal document version management

4. **Admin UI** — Security page shows rate_limit_blocked events but NO route management
   NO Rate Limits configuration UI exists.

5. **No database storage** for rate limit policies — everything is hardcoded in TS.
   No runtime-editable config table exists.

6. **Counter backend** — Upstash Redis via REST (with memory fallback). The fallback is logged as CRITICAL in production.

### Key files
- `apps/admin/src/lib/rate-limit.ts` — constants + `RateLimitSpec` type + `ADMIN_READ`/`ADMIN_WRITE`/`ADMIN_API`
- `apps/admin/src/lib/rate-limit-config.ts` — route→limit mapping + `routeKeyFromPath()`
- `apps/admin/src/lib/rate-limit-store.ts` — MemoryStore + RedisRESTStore (byte-identical to `src/lib/rate-limit-store.ts`, DEBT-003 guarded)
- `apps/admin/src/lib/session.ts` — `requireAdminWithRateLimit()` + `rateLimitGuard()` + `requireAdminOrResponse()`
- `apps/admin/src/proxy.ts` — Edge proxy: gate/MFA/idle/API_PROXY limit
- `apps/admin/src/lib/security-log.ts` — security event logging (byte-identical to `src/lib/security-log.ts`)
- `apps/admin/src/lib/audit.ts` — `logAdminAction()` → `admin_audit_log` table
- `apps/admin/src/app/api/security-events/route.ts` — reads security_events
- `supabase/migrations/20260829102636_fix_app_setting_table.sql` — `app_setting` table (key/value), service-role only

## IMPLEMENTATION PLAN

### Phase 1: Database Schema
**New migration:** `202610290001_admin_rate_limit_policies.sql`
- New table `admin_rate_limit_policies` with columns:
  - `route_key` (text PK) — matches the `AdminRateLimitKey` type values
  - `method` (text) — HTTP method pattern (GET, POST, PATCH, DELETE, *)
  - `enabled` (boolean, default true) — admin can toggle off (falls back to default)
  - `limit_count` (int) — max requests per window
  - `window_seconds` (int) — sliding window duration
  - `scope` (text) — ip|user|admin|global|ip+user (multi-dimensional)
  - `category` (text) — read|write|expensive|auth|sensitive|destructive|webhook
  - `notes` (text) — admin explanation
  - `updated_by` (uuid FK to auth.users) — who last changed it
  - `updated_at` (timestamptz) — last modification time
- RLS: deny authenticated, allow service_role only (same as app_setting)
- Seed with all routes from ADMIN_RATE_LIMITS (so DB matches hardcoded defaults)
- Also seed the unmapped routes (cms, health/detailed, webhooks, promotions/[id]/decide, legal/versions/[id])

### Phase 2: Shared Config Module (DEBT-003 compliant)
**New file:** `src/lib/rate-limit-config.ts` AND `apps/admin/src/lib/rate-limit-config.ts` (byte-identical)
- `ADMIN_ROUTE_DEFINITIONS` — source-of-truth array of all known admin routes with their metadata
- `routeKeyFromPath()` — enhanced to handle all routes
- `DEFAULT_ROUTE_SPEC` — fallback when no DB policy exists and no hardcoded default
- `ADMIN_READ`/`ADMIN_WRITE` import from `rate-limit.ts` (already byte-identical)

### Phase 3: Runtime Policy Loader
**New file:** `apps/admin/src/lib/rate-limit-policy.ts` (admin-only)
- `loadPolicy(routeKey, method)` — reads from DB first, falls back to hardcoded defaults
- Bounded cache (30s TTL) with explicit invalidation on admin writes
- `invalidatePolicyCache()` — called after any admin policy change
- Safe fallback: if DB is down, use cached values or hardcoded defaults
- Logs cache misses + DB errors without leaking secrets

### Phase 4: Enforcement Update
**Modify:** `apps/admin/src/lib/session.ts`
- `requireAdminWithRateLimit` now calls `loadPolicy()` instead of `ADMIN_RATE_LIMITS[routeKey]`
- If DB policy exists and enabled → use it; if DB policy disabled → use hardcoded default; if no DB policy → use hardcoded default
- Add route key to the bucket key (already done: `rl:admin:{routeKey}:{ip}`)

### Phase 5: Admin Management API
**New route:** `apps/admin/src/app/api/admin-rate-limits/route.ts`
- GET: list all routes with their current policy state (DB or default)
- POST: create/update a policy — validates bounds, writes to DB, invalidates cache, logs audit
- PATCH/DELETE: fine-tune or remove overrides

**New route:** `apps/admin/src/app/api/admin-rate-limits/coverage/route.ts`
- GET: returns the coverage audit (all API routes, mapped/unmapped, policy source)
- Scans `src/app/api/` directory for route.ts files
- Cross-references with `ADMIN_ROUTE_DEFINITIONS`

### Phase 6: Admin UI Page
**New page:** `apps/admin/src/app/(panel)/security/rate-limits/page.tsx`
- Overview cards: total routes, protected, using custom policy, unprotected, recent blocks
- Route management table: method, route, category, auth, limit, window, scope, source, last-updated-by, actions
- Searchable + filterable
- Policy editor modal/dialog with presets (Read, Write, Auth, Expensive, Sensitive, Destructive, Webhook)
- Effective limits display (after combining global + category + route)

### Phase 7: Sidebar Nav
**Modify:** `apps/admin/src/components/admin/AdminSidebar.tsx`
- Add "Rate Limits" link under Security group

### Phase 8: Coverage Audit Test
**New test:** `apps/admin/src/lib/rate-limit-config.test.ts` (append to existing)
- Verifies every `*.ts` route file under `src/app/api/` is covered by `routeKeyFromPath`
- Verifies every route key in `ADMIN_RATE_LIMITS` maps to a real route

### Phase 9: Integration Tests
**New:** `apps/admin/src/app/api/admin-rate-limits/route.test.ts`
- Mocks `requireAdminWithRateLimit` + Supabase
- Tests list, create, update, delete policies
- Tests validation (bounds, required fields)
- Tests audit logging happens

### Phase 10: Documentation
- `docs/security/RATE_LIMITING.md`
- `docs/security/ADMIN_RATE_LIMIT_MANAGEMENT.md`

## DESIGN DECISIONS

1. **DB table for policies** — uses existing `app_setting` pattern (service-role only, RLS deny-all for authenticated). Reuses the established pattern rather than adding a new infra component.

2. **DEBT-003 compliance** — `rate-limit-config.ts` is admin-only (main app doesn't need admin route definitions), so it does NOT need to be byte-identical. Only modules that exist in BOTH trees are checked. The route definitions array stays admin-only.

3. **Fallback chain** — DB policy (if enabled) → hardcoded default → ADMIN_API catch-all → edge proxy backstop. Never fail-open.

4. **Cache strategy** — 30s TTL in-memory per Node instance, invalidated on write. Documented limitation: in-memory not shared across instances (same as existing rate-limit-store.ts — Upstash Redis only covers counters, not config cache).

5. **New-route safety** — the coverage test scans `src/app/api/**/route.ts` and fails if any route returns `undefined` from `routeKeyFromPath`. The `routeKeyFromPath` returns undefined for truly unknown paths, and `requireAdminWithRateLimit` treats undefined as "no route-specific limit, just the broad guard". With the DB policy loader, undefined routes will get the DEFAULT category fallback (ADMIN_READ / ADMIN_WRITE based on method).

## FILES TO CREATE/MODIFY

### New files
- `supabase/migrations/202610290001_admin_rate_limit_policies.sql` — migration
- `src/lib/rate-limit-config.ts` — shared route definitions (admin-side copy mirrors this)
- `apps/admin/src/lib/rate-limit-config.ts` — UPDATE existing (add route definitions)
- `apps/admin/src/lib/rate-limit-policy.ts` — NEW: DB-backed policy loader
- `apps/admin/src/app/api/admin-rate-limits/route.ts` — NEW: management API
- `apps/admin/src/app/api/admin-rate-limits/coverage/route.ts` — NEW: coverage audit API
- `apps/admin/src/app/(panel)/security/rate-limits/page.tsx` — NEW: admin UI
- `apps/admin/src/lib/rate-limit-config.test.ts` — UPDATE: add coverage test
- `apps/admin/src/app/api/admin-rate-limits/route.test.ts` — NEW: API tests
- `docs/security/RATE_LIMITING.md` — NEW
- `docs/security/ADMIN_RATE_LIMIT_MANAGEMENT.md` — NEW

### Modified files
- `apps/admin/src/lib/session.ts` — update `requireAdminWithRateLimit` to use DB-backed loader
- `apps/admin/src/components/admin/AdminSidebar.tsx` — add nav link
- `apps/admin/src/types/database.types.ts` — add `admin_rate_limit_policies` type
- `src/types/database.types.ts` — add same (DEBT-003 — must be byte-identical)

### Unmapped routes to handle
- Add route keys + mappings for: cms, cms-id, health-detailed, webhooks, promotions-id-decide, legal-versions-id
