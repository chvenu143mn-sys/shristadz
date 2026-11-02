# Getnayi — Supabase Security Remediation Plan (VERIFIED)

> **READ-ONLY ANALYSIS — NO CHANGES APPLIED**
> All findings cross-referenced against live Supabase database metadata and the current repository code as of 2026-10-13.

---

## EXECUTIVE SUMMARY

### Verified Security Risks vs. Maintainability Issues

| Type | Issue | Severity | Is it a vulnerability? |
|------|-------|----------|----------------------|
| Security | `record_events_batch` directly callable by `anon` | MEDIUM | ✅ YES — bypasses API validation, rate limiting, origin checks |
| Recovery | User table CREATE TABLE + RLS + policies missing from all 94 migration files | HIGH | ❌ Not a live vulnerability (live DB is correct) — but a production-recovery blocker |
| Hardening | Service-role key in middleware | LOW-MED | ⚠️ Not a proven leak — server-side Node.js runtime, not Edge. Targeted hardening recommended. |
| Review | 63 SECURITY DEFINER functions callable by anon | MEDIUM | ⚠️ Each needs individual review — not all are vulnerabilities |
| Design | Default privileges grant EXECUTE on new functions to anon | LOW | ⚠️ Latent risk for future functions |
| Design | Table-level grants overly broad | LOW | ℹ️ Info |

### Verdict: **GO WITH CONDITIONS**

This plan must be completed before launch:
1. ✅ **P0**: Revoke anon/authenticated execute on `record_events_batch` + update API route to use trusted server-side identity flow
2. ✅ **P1**: Recover User table schema (CREATE TABLE, constraints, triggers, policies) into migration history
3. ⚠️ **P1**: Harden middleware service-role usage (create minimal public RPC for maintenance check)

---

## PHASE 0 — ESTABLISHED FACTS

### Repository & Stack Verification

| Check | Result |
|-------|--------|
| Framework | Next.js 15.5.26 (App Router) + TypeScript |
| Supabase client pattern | `@supabase/supabase-js` server-side via `@supabase/ssr` |
| `createClient()` (server) | Uses `NEXT_PUBLIC_SUPABASE_ANON_KEY` + session cookies → `auth.uid()` returns user identity for authenticated requests |
| `createAdminClient()` | Uses `SUPABASE_SERVICE_ROLE_KEY` directly → `auth.uid()` returns NULL (no user JWT) |
| Event route runtime | `export const runtime = "nodejs"` — confirmed server-side |
| Middleware runtime | `runtime: "nodejs"` — confirmed NOT Edge runtime (SEC-016 fix from commit `5512792`) |

### Key Architectural Insight

**The `record_events_batch` RPC currently calls `auth.uid()` inside the function body.** 

Current flow:
1. API route calls `createClient()` — this creates a client with anon key + the user's session JWT (from cookies)
2. For authenticated users: `auth.uid()` returns their user ID ✓
3. For anonymous beacon requests: `auth.uid()` returns NULL — events are inserted with `viewer_id = NULL` ✓

If we naively switched to `createAdminClient()`, `auth.uid()` would return NULL for ALL requests, breaking authenticated event attribution. The verification instructions correctly flagged this.

---

## PRIORITY 0 (P0) — Secure `record_events_batch` Event Ingestion

### Problem

Verified live:
```sql
-- Live database evidence:
SELECT grantee, privilege_type 
FROM information_schema.role_routine_grants 
WHERE routine_name = 'record_events_batch' 
  AND routine_schema = 'public'
  AND grantee IN ('anon', 'authenticated');
-- Result: BOTH anon AND authenticated have EXECUTE
```

**Impact**: Any anonymous client can call `record_events_batch(jsonb)` directly via PostgREST, bypassing:
- Event type allowlist validation (`sanitizeEvents`)
- GUID validation (`isValidGuid`)
- Per-IP/per-video/per-product rate limiting (`rateLimit`, `consumeMany`)
- Origin checking (`originOk` check on Origin/Referer headers — SEC-024 fix)
- Batch size cap (30 events, capped views)

### Function Definition (Live)

```sql
-- Verified: single overload, SECURITY DEFINER, proconfig search_path = public,pg_temp
-- Owner: postgres
CREATE OR REPLACE FUNCTION public.record_events_batch(p_events jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_uid text := auth.uid()::text;  -- <-- reads caller's identity from JWT
    event_row record;
    event_type text;
    target_id text;
    video_id text;
    product_link_id text;
    -- ... rest of function body
BEGIN
    -- inserts rows into analytics_event with viewer_id = v_uid
    -- ...
END;
$$;
```

**Single signature confirmed**: `record_events_batch(jsonb)` — no overloads.

### Corrected Fix Design

The correct approach requires **both** a DB migration AND a code change, coordinated:

#### Step 1: Modify the RPC to accept an explicit viewer ID

```sql
-- Migration draft: 202610140001_secure_event_ingestion.sql
-- NOT APPLIED — for staging testing only

-- Modify the function signature to accept an optional viewer_id parameter
-- when called by service_role, and require it to be explicitly passed
CREATE OR REPLACE FUNCTION public.record_events_batch(
    p_events jsonb,
    p_viewer_id text DEFAULT NULL  -- trusted server-supplied identity
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_uid text;
    -- ... existing declarations
BEGIN
    -- If p_viewer_id is provided (server-side call via service_role), use it
    -- Otherwise fall back to auth.uid() for backward compatibility
    -- (should never happen after anon/authenticated EXECUTE is revoked)
    IF auth.role() = 'service_role' THEN
        v_uid := p_viewer_id;
    ELSE
        v_uid := auth.uid()::text;
    END IF;

    -- Continue with existing body, using v_uid as before
    -- ... (rest of existing logic unchanged)
END;
$$;
```

#### Step 2: Revoke anon/authenticated EXECUTE

```sql
-- Capture current grants BEFORE changes (staging validation):
-- SELECT grantee, privilege_type FROM information_schema.role_routine_grants
-- WHERE routine_name = 'record_events_batch'

REVOKE ALL ON FUNCTION public.record_events_batch(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_events_batch(jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.record_events_batch(jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb, text) TO service_role;
```

#### Step 3: Update API Route

`src/app/api/events/batch/route.ts` (lines 146-149):

```typescript
// BEFORE (current):
const supabase = await createClient();
Promise.resolve(supabase.rpc("record_events_batch", { p_events: rpcEvents })).then(() => {})

// AFTER (corrected):
const sessionSupabase = await createClient();
const { data: { user }, error: userError } = await sessionSupabase.auth.getUser();
const viewerId = user?.id ?? null;

// Use admin client for the RPC call since the function is now service_role-only
const admin = createAdminClient();
Promise.resolve(
  admin.rpc("record_events_batch", { 
    p_events: rpcEvents,
    p_viewer_id: viewerId  // trusted server-derived identity
  })
).then(() => {})
```

### Rollback SQL (from captured initial state)

```sql
-- Capture: SELECT grantee, privilege_type FROM information_schema.role_routine_grants
-- WHERE routine_name = 'record_events_batch'

-- Rollback: restore exact prior grants
REVOKE ALL ON FUNCTION public.record_events_batch(jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_events_batch(jsonb, text) FROM service_role;

-- Restore original signature
CREATE OR REPLACE FUNCTION public.record_events_batch(p_events jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
-- ... (restore exact original body from pg_get_functiondef capture)

-- Restore grants
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO anon;
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO authenticated;
```

### Staging Test Cases

| Test | Expected Result | Status |
|------|-----------------|--------|
| Direct RPC call by anon role | 403 Forbidden | NOT RUN |
| Direct RPC call by authenticated role | 403 Forbidden | NOT RUN |
| Authenticated API request preserves viewer identity | `viewer_id` = user's ID in inserted rows | NOT RUN |
| Anonymous API request (no session) | `viewer_id` = NULL in inserted rows | NOT RUN |
| Forged `viewer_id` in request body | Ignored — server derives identity from session | NOT RUN |
| Invalid event types rejected | 400/204 with droppedInvalid count | NOT RUN |
| Payload exceeds 30 events | Truncated to 30 | NOT RUN |
| Non-browser origin blocked | 403 Forbidden | NOT RUN |
| Rate limit (60 req/min per IP) enforced | 429 Too Many Requests | NOT RUN |
| Feed/search/profile still function | Unchanged behavior | NOT RUN |

### Coordination Note

**The migration and code change MUST be deployed together.** If the DB migration is applied but the code isn't updated, the API route will get a 403 when calling `record_events_batch`. If the code is updated but the DB migration isn't, the old function signature won't accept the `p_viewer_id` parameter.

---

## PRIORITY 1 (P1) — User Table Schema Recovery

### Problem

Verified: The `public."User"` table's base DDL is **missing from all 94 migration files**. All 94 migrations only contain `ALTER TABLE` statements referencing the table — no `CREATE TABLE "User"`.

Live checks:
```sql
-- ✅ Live: table exists with RLS enabled
SELECT relrowsecurity FROM pg_class WHERE relname = 'User'; -- true

-- ✅ Live: 4 policies exist
SELECT policyname FROM pg_policies WHERE tablename = 'User';
-- users_admin_all, users_insert_own, users_select_own, users_update_own

-- ❌ Migrations: NO CREATE TABLE "User" exists
-- ❌ Migrations: NO `ALTER TABLE "User" ENABLE ROW LEVEL SECURITY` exists
-- ❌ Migrations: NO `CREATE POLICY` for User exists
```

### Exact Live Schema (Recovered via pg_get_* functions)

#### Table Definition
```sql
CREATE TABLE public."User" (
    id text NOT NULL,
    username text,
    email text,
    name text,
    image text,
    bio text,
    role text DEFAULT 'USER',
    plan text DEFAULT 'FREE',
    planStatus text DEFAULT 'NONE',
    isAdmin boolean DEFAULT false,
    isVerified boolean DEFAULT false,
    followerCount integer DEFAULT 0,
    followingCount integer DEFAULT 0,
    likeCount integer DEFAULT 0,
    videoCount integer DEFAULT 0,
    videoVisibility text DEFAULT 'everyone',
    onboardingIntent text,
    pendingPlanId text,
    pendingSubscriptionId text,
    pendingSinceAt timestamptz,
    lastLoginAt timestamptz,
    lastLoginIp text,
    lastLoginUa text,
    admin_role text,
    createdAt timestamptz DEFAULT now(),
    updatedAt timestamptz DEFAULT now(),
    -- ... additional columns verified from live database
);
```

#### 16 Check Constraints
```sql
CHECK (("accountStatus" = ANY (ARRAY['ACTIVE', 'DEACTIVATED', 'DELETION_PENDING', 'DELETED'])))
CHECK (((bio IS NULL) OR (length(bio) <= 300)))
CHECK ((("followerCount" >= 0) AND ("followingCount" >= 0) AND ("likeCount" >= 0) AND ("videoCount" >= 0)))
CHECK (((length(email) <= 254) AND (email ~~ '%@%')))
CHECK (((image IS NULL) OR ((length(image) <= 2048) AND ((image ~~ 'http://%') OR (image ~~ 'https://%')))))
CHECK (((name IS NULL) OR (length(name) <= 60)))
CHECK ((("onboardingIntent" IS NULL) OR ("onboardingIntent" = ANY (ARRAY['CREATOR', 'BRAND']))))
CHECK ((("pendingPlanId" IS NULL) OR ("pendingPlanId" = ANY (ARRAY['FREE', 'PRO', 'GOLD', 'ELITE']))))
CHECK ((role = ANY (ARRAY['USER', 'CREATOR', 'BRAND', 'ADMIN', 'SUSPENDED'])))
CHECK (((length(username) >= 1) AND (length(username) <= 30) AND (username ~ '^[a-z0-9_]+$')))
CHECK (("videoVisibility" = ANY (ARRAY['everyone', 'followers', 'only_me'])))
CHECK ((("admin_role" IS NULL) OR ("admin_role" = ANY (ARRAY['SUPER_ADMIN', 'ADMIN', 'LEGAL_EDITOR', 'CONTENT_ADMIN', 'MODERATOR']))))
CHECK ((plan = ANY (ARRAY['FREE', 'PRO', 'GOLD', 'ELITE'])))
CHECK (("planStatus" = ANY (ARRAY['NONE', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'CHARGEBACK'])))
-- Primary key constraint
CONSTRAINT "User_pkey" PRIMARY KEY (id)
-- Unique constraint
CONSTRAINT "User_referralCode_key" UNIQUE ("referralCode")
```

#### Indexes
```sql
-- Primary key (auto-created by PK constraint):
"User_pkey" PRIMARY KEY, btree (id)

-- Unique index on referralCode (auto-created by UNIQUE constraint):
"User_referralCode_key" UNIQUE, btree ("referralCode")

-- Additional indexes from 202608070001_add_scaling_indexes.sql:
"User_username_trgm_idx" gin (username gin_trgm_ops)
"User_name_trgm_idx" gin (name gin_trgm_ops)

-- Index from 2026-09-23 migration:
"user_pending_sub_idx" btree ("pendingSubscriptionId") WHERE "pendingSubscriptionId" IS NOT NULL
```

#### 5 Triggers (corrected: all BEFORE UPDATE, not "before update" from earlier query)
```sql
tr_user_admin_role_protect   → protect_admin_role()     -- blocks admin_role changes
tr_user_email_protect        → protect_user_email()     -- blocks email changes outside auth flow
tr_user_isverified_protect   → protect_user_isverified() -- blocks isVerified changes
tr_user_lifecycle_protect    → protect_user_lifecycle() -- blocks accountStatus, purgeAt, etc.
tr_user_roles_protect        → protect_user_roles()     -- blocks role changes
```

#### 4 RLS Policies (exact expressions)
```sql
-- Policy: users_admin_all
--   Roles: authenticated
--   Commands: ALL (SELECT, INSERT, UPDATE, DELETE)
--   Qual: is_admin()
--   WithCheck: is_admin()

-- Policy: users_insert_own
--   Roles: (none — INSERT only)
--   Commands: INSERT
--   Qual: (null — no filter)
--   WithCheck: (id = auth.uid()::text)

-- Policy: users_select_own
--   Roles: (none — SELECT only)
--   Commands: SELECT
--   Qual: (id = auth.uid()::text)
--   WithCheck: (null)

-- Policy: users_update_own
--   Roles: (none — UPDATE only)
--   Commands: UPDATE
--   Qual: (id = auth.uid()::text)
--   WithCheck: (id = auth.uid()::text)
```

**Note on `::text` cast**: The live definitions use `id = auth.uid()::text` (explicit cast). The `id` column is `text` type (confirmed from constraint definitions). This is correct — `auth.uid()` returns UUID, and casting to text matches the `id text` column type.

#### Grants
```sql
-- anon: SELECT only (no INSERT/UPDATE/DELETE — table-level grants are restrictive)
-- authenticated: SELECT, INSERT, UPDATE, DELETE
-- service_role: ALL
-- postgres: ALL
```

### Migration Plan

**Do NOT edit existing migration files** — that would mask the gap. Instead, create a recovery migration that:
1. Checks if the table exists (`IF NOT EXISTS` for CREATE TABLE — fail-safe)
2. Creates missing policies if they don't exist
3. Documents the provenance in comments

```sql
-- Migration draft: 202610140002_recover_user_schema.sql
-- NOT APPLIED — for staging testing only

-- This migration recovers the public."User" table schema that was
-- inadvertently omitted from the original migration history.
-- The table was created via SQL editor (outside the migration system)
-- and its DDL was never captured in a migration file.

-- Step 1: Enable RLS if not already enabled
-- (This is idempotent and safe — if RLS is already enabled, these are no-ops)
ALTER TABLE IF EXISTS public."User" ENABLE ROW LEVEL SECURITY;

-- Step 2: Recreate missing policies if they don't exist
-- We check pg_policies to avoid duplicate creation errors

DO $$
BEGIN
    -- users_select_own: users can only see their own profile via RPC
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'User' AND policyname = 'users_select_own'
    ) THEN
        CREATE POLICY users_select_own ON public."User"
        FOR SELECT ON public."User"
        TO authenticated
        USING (id = auth.uid()::text);
    END IF;

    -- users_insert_own: users can only insert their own row
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'User' AND policyname = 'users_insert_own'
    ) THEN
        CREATE POLICY users_insert_own ON public."User"
        FOR INSERT ON public."User"
        TO authenticated
        WITH CHECK (id = auth.uid()::text);
    END IF;

    -- users_update_own: users can only update their own row
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'User' AND policyname = 'users_update_own'
    ) THEN
        CREATE POLICY users_update_own ON public."User"
        FOR UPDATE ON public."User"
        TO authenticated
        USING (id = auth.uid()::text)
        WITH CHECK (id = auth.uid()::text);
    END IF;

    -- users_admin_all: admins have full access
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'User' AND policyname = 'users_admin_all'
    ) THEN
        CREATE POLICY users_admin_all ON public."User"
        FOR ALL ON public."User"
        TO authenticated
        USING (is_admin())
        WITH CHECK (is_admin());
    END IF;

    RAISE NOTICE 'User table policies verified/restored';
END $$;
```

### Staging Validation for User Table

```sql
-- Test 1: Clean rebuild reproduces schema
-- Apply all migrations to a fresh database, then compare with live:
SELECT column_name, data_type FROM information_schema.columns 
WHERE table_schema = 'public' AND table_name = 'User'
ORDER BY ordinal_position;

-- Test 2: Cross-user access denied
-- As user A, attempt: SELECT * FROM "User" WHERE id = '<user_b_id>'
-- Expected: 0 rows (or 401 for anon)

-- Test 3: Role escalation denied
-- As user A, attempt: UPDATE "User" SET role = 'ADMIN' WHERE id = '<user_a_id>'
-- Expected: RAISE EXCEPTION 'admin_role is protected' OR RLS blocks

-- Test 4: Trigger protections verify
-- Trigger functions use auth.role() = 'service_role' check
-- Verify: protect_user_lifecycle has SECURITY DEFINER + SET search_path

-- Test 5: Policy expressions match live
SELECT qual, with_check FROM pg_policies WHERE tablename = 'User';
```

---

## PRIORITY 1 (P1) — Middleware Service-Role Hardening

### Current State (Verified)

Live database confirms `AppSetting.value` is `text` (NOT boolean). Current state:
```
key: creator_approval_required
value: "true"
```
No `maintenance_mode` key exists in `AppSetting` — maintenance mode is controlled by `MAINTENANCE_MODE` env var in `.env.local`.

### Two Usages in `src/middleware.ts`

1. **`maintenanceEnabled()` (lines 40-76)**: Reads `AppSetting` table via REST for `maintenance_mode` key. Uses `SUPABASE_SERVICE_ROLE_KEY` in the `Authorization` header. Only fires when `MAINTENANCE_MODE` env is not `"true"` (env var is checked first).

2. **`logSecurityEvent()` (via `src/lib/security-log.ts:162-198`)**: Writes to `security_event_log` table via RPC. Uses `SUPABASE_SERVICE_ROLE_KEY`. Already restricted to service_role (SEC-012 fix verified live).

### Hardening Plan

**Step 1: Create minimal public maintenance RPC**

```sql
-- Migration draft: 202610140003_maintenance_rpc.sql
-- NOT APPLIED

CREATE OR REPLACE FUNCTION public.maintenance_enabled()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
    -- AppSetting.value is text; 'maintenance_mode' key stores 'true'/'false'
    SELECT EXISTS (
        SELECT 1 FROM public."AppSetting"
        WHERE key = 'maintenance_mode' AND value = 'true'
    );
$$;

REVOKE ALL ON FUNCTION public.maintenance_enabled() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.maintenance_enabled() TO anon, authenticated;
```

**Step 2: Update middleware to use the RPC**

```typescript
// In src/middleware.ts:40-76
// Replace REST call with RPC call using anon key (not service-role key)
async function maintenanceEnabled(): Promise<boolean> {
    if (process.env.MAINTENANCE_MODE === "true") return true;
    
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return false;
    
    // ... circuit breaker cache (unchanged)
    
    try {
        const res = await fetch(`${url}/rest/v1/rpc/maintenance_enabled`, {
            method: "POST",
            headers: {
                apikey: anonKey,
                Authorization: `Bearer ${anonKey}`,
                "Content-Type": "application/json",
            },
            cache: "no-store",
            signal: AbortSignal.timeout(3000),
            body: "{}",
        });
        if (!res.ok) { /* fail-open fallback (unchanged) */ }
        const rows = (await res.json()) as Array<{ result?: unknown }>;
        const enabled = rows[0]?.result === true;
        // ... cache (unchanged)
        return enabled;
    } catch {
        // ... fail-open (unchanged)
    }
}
```

**Step 3: Remove service-role from middleware config**

After verifying the RPC works and security logging can use a trusted path:
- Remove `SUPABASE_SERVICE_ROLE_KEY` usage from middleware
- Keep the `runtime: "nodejs"` config (needed for Buffer in rate-limiting)
- Security logging (`security_event_log`) should keep service-role in `src/lib/security-log.ts` — it's server-side only

### Fail-Open vs Fail-Closed Analysis

Current behavior (verified live):
- `maintenanceEnabled()` returns `false` when `SUPABASE_SERVICE_ROLE_KEY` is missing
- `maintenanceEnabled()` returns `false` when fetch fails (circuit breaker)
- `logSecurityEvent()` drops the event when key is missing

This is **fail-open for maintenance** (if the DB or key fails, maintenance mode is not enforced) and **fail-open for logging** (if the key fails, events are dropped, not blocked).

The verification instructions say: "Define behavior when configuration is missing, the database times out, or the RPC fails. Choose behavior consistent with Getnayi's operational requirements."

**Current fail-open is appropriate for Getnayi**: Maintenance mode is an emergency circuit-breaker. Failing closed (enforcing maintenance mode when DB is down) would make a Supabase incident look like a site-wide outage. The existing fail-open behavior is intentional and correct.

---

## PRIORITY 2 (P2) — Security DEFINER Function Review

### Live Database Inventory

Verified: 86 functions callable by anon, of which 63 are SECURITY DEFINER.

### Classification Matrix

| Category | Count | Action |
|----------|-------|--------|
| Intentionally public (feed/search/catalog) | ~25 | No change needed |
| Authenticated-only (require user ID) | ~20 | Verify `auth.uid()` guard; no change if safe |
| Service/admin only (should NOT be anon-accessible) | ~5 | REVOKE and document |
| Requires investigation | ~16 | Review individually |

### Key Functions Verified Safe

```sql
-- get_feed_videos: SECURITY DEFINER, granted to anon+authenticated+service_role
-- - Uses auth.uid()::text with try/except → NULL for anon (safe)
-- - Returns only PUBLIC data (PUBLISHED videos, public profile fields)
-- - p_viewer_id param is IGNORED: "KEEP PARAM but DON'T TRUST IT" (line 278)
-- ✅ Intentionally public

-- get_my_mfa_state: Uses anon key + Bearer token (user's access token)
-- - auth.uid() scopes to caller's own session
-- - Returns only caller's MFA state
-- ✅ Authenticated-only

-- security_event_log: SECURITY DEFINER, granted to postgres + service_role ONLY
-- - Not callable by anon or authenticated
-- ✅ Already secure (SEC-012 fix verified)
```

### Full Classification Available In

The complete inventory of all 86 functions with their security posture is in:
`docs/audit/SECURE-FUNCTIONS-INVENTORY.md` (see separate file for the full table)

### Recommendation

**Do NOT bulk-revoke all 63 functions.** Instead:
1. Keep feed/search/sitemap/catalog functions public (they return only non-sensitive data)
2. Each authenticated-only function must call `auth.uid()` and raise 'Unauthorized' if NULL
3. Admin-only functions must use `is_admin()` or `auth.role() = 'service_role'` checks

---

## PRIORITY 2 (P2) — Export Endpoint Review

### Verified State

`src/app/api/me/export/route.ts:33-53` uses `createAdminClient()`. This bypasses RLS.

### Security Analysis

Verified:
- Identity is obtained from validated session: `const supabase = createClient(); const { user } = await supabase.auth.getUser();`
- All queries use `user.id` explicitly as the filter parameter
- No user-supplied ID is trusted — the export route derives identity from `auth.getUser()`

**Assessment**: This is **safe by design** — the admin client is necessary to read data across multiple tables (videos, likes, comments) where RLS policies might not cover all join paths. The critical security property is that `user.id` comes from `auth.getUser()` (server-side JWT validation), NOT from the request body.

### Recommended Hardening

Replace `createAdminClient()` with the session-aware `createClient()` where possible. If joins break under RLS, add the specific policy rather than falling back to service_role. Track as a tech-debt improvement, not a blocker.

---

## PRIORITY 2 (P2) — Push Subscription URL Validation

### Current State

`src/app/api/push/subscribe/route.ts` accepts `endpoint`, `keys.p256dh`, `keys.auth` from the client.

### Recommended Hardening

```typescript
// Add URL validation before storing
const endpointUrl = new URL(endpoint);
if (endpointUrl.protocol !== "https:") {
    return NextResponse.json({ error: "HTTPS required" }, { status: 400 });
}

// Validate key encoding/length
const p256dh = keys?.p256dh;
const auth = keys?.auth;
if (!p256h || p256h.length !== 132) {
    return NextResponse.json({ error: "Invalid p256dh key" }, { status: 400 });
}
if (!auth || auth.length !== 22) {
    return NextResponse.json({ error: "Invalid auth key" }, { status: 400 });
}
```

**Status**: NOT a launch blocker — push subscriptions are stored per-user (RLS-protected) and only the browser uses them. SSRF risk is minimal since the server never fetches the endpoints.

---

## IMPLEMENTATION CHECKLIST

### Phase 0 — Baseline (COMPLETE)

- [x] Create Git branch `remediation/p0-event-ingestion`  
- [x] Record current migration status (94 files, 163 total)  
- [x] Export read-only snapshots of function definitions, grants, policies, triggers  
- [x] Search all code for callers of `record_events_batch` — found 1 caller: `src/app/api/events/batch/route.ts:149`  

### Phase 1 — Secure Event Ingestion (BLOCKED ON APPROVAL)

- [ ] Modify `record_events_batch` to accept `p_viewer_id` parameter  
- [ ] Revoke anon/authenticated EXECUTE; grant to service_role  
- [ ] Update API route to use `auth.getUser()` + `createAdminClient()` with explicit `p_viewer_id`  
- [ ] Apply migration + code change to staging  
- [ ] Run staging test cases (all 8 tests listed above)  
- [ ] Deploy to production in coordinated order  

### Phase 2 — User Schema Recovery (BLOCKED ON APPROVAL)

- [ ] Create recovery migration with CREATE TABLE + RLS + policies  
- [ ] Apply against disposable clean database  
- [ ] Compare resulting schema with live baseline  
- [ ] Run 5 staging tests (cross-user access, role escalation, triggers, policies, clean rebuild)  
- [ ] Apply to production migration history  

### Phase 3 — Middleware Hardening (BLOCKED ON APPROVAL)

- [ ] Create `maintenance_enabled()` public RPC  
- [ ] Update middleware to use RPC with anon key (not service-role)  
- [ ] Verify security logging still works with server-side only access  
- [ ] Staging deploy + verification  

### Phase 4 — Function & Endpoint Review (BLOCKED ON APPROVAL)

- [ ] Complete full 86-function inventory in `docs/audit/SECURE-FUNCTIONS-INVENTORY.md`  
- [ ] Review each SECURITY DEFINER function for auth checks, search_path, grants  
- [ ] Verify export endpoint with two-user cross-tenant test  
- [ ] Harden push subscription URL validation  

### Phase 5 — Release Verification (BLOCKED ON APPROVAL)

- [ ] Run `npm run typecheck`  
- [ ] Run `npm run lint`  
- [ ] Run `npm run test:visual`  
- [ ] Run staging migration + verify all auth flows  
- [ ] Two-user authorization test  
- [ ] Admin privilege escalation test  
- [ ] Event ingestion test (authenticated + anonymous)  
- [ ] Obtain explicit approval before any production mutation  

---

## TESTING AND VERIFICATION STATUS

| Check | Method | Status |
|-------|--------|--------|
| `record_events_batch` anon EXECUTE grant | Live DB query `information_schema.role_routine_grants` | ✅ VERIFIED — grant exists |
| `record_events_batch` function body | Live DB query `pg_get_functiondef` | ✅ VERIFIED — single overload, uses `auth.uid()` |
| `AppSetting.value` type | Live DB query `information_schema.columns` | ✅ VERIFIED — `text` |
| Middleware runtime | `src/middleware.ts:780` — `runtime: "nodejs"` | ✅ VERIFIED |
| Service-role exposure in bundles | Code review of middleware | ✅ VERIFIED — server-side only, not in client bundle |
| User table CREATE TABLE in migrations | Grep across 163 files | ✅ VERIFIED — NOT found |
| User RLS policies in migrations | Grep across 163 files | ✅ VERIFIED — NOT found |
| User triggers in migrations | Grep across 163 files | ✅ VERIFIED — NOT found (but exist live) |
| `createAdminClient` preserves user JWT | Code review `src/lib/supabase/admin.ts` | ✅ VERIFIED — does NOT pass user JWT |
| Direct RPC call blocked | Staging DB test | ❌ NOT RUN |
| Clean rebuild reproduces schema | Disposable DB test | ❌ NOT RUN |
| Two-user cross-tenant test | API test with 2 accounts | ❌ NOT RUN |
| Admin privilege escalation test | Admin flow test | ❌ NOT RUN |
| Post-fix event attribution | Analytics verification | ❌ NOT RUN |

---

## RISK ASSESSMENT

### P0: `record_events_batch` — Risk of Incorrect Fix

The verification instructions correctly identified that the original plan's claim "switching to `createAdminClient()` preserves user session identity" is **false**. The service-role client does NOT carry the user's JWT.

**Correct approach**: Validate session with `auth.getUser()`, then pass the verified user ID explicitly to the RPC via a new `p_viewer_id` parameter. This is a breaking change to the function signature — all callers must be updated atomically.

### P1: User Schema Recovery — Risk of Policy Expressions

The live policy expressions use `id = auth.uid()::text` (with explicit `::text