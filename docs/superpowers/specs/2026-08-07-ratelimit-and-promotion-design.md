# Design — Shared Rate Limiter + Two-Admin Promotion Approval

**Date:** 2026-08-07
**Status:** Approved (sections 1-3)
**Scope:** Closes the two code-level findings remaining from the 2026-08-07 pentest
(F-16 admin promotion; rate-limit store when scaling). F-12 (DNS) and F-18 (HIBP)
remain operational tasks outside the codebase.

## 1. Shared Rate Limiter (A1)

### Problem
`src/lib/rate-limit.ts` keeps counters in an in-memory `Map`. On a single Vercel
instance this is fine; when autoscaling, each instance has its own counters, so an
attacker gets N× the request budget.

### Design
Public API unchanged — zero call-site changes across routes and server actions:

```ts
type RateLimitResult = { ok: boolean; retryAfterMs?: number };
type RateLimitStore = {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
};
```

- **`MemoryStore`** — the current sliding-window Map logic, moved verbatim
  (including `MAX_BUCKETS` eviction). Sliding window.
- **`RedisRESTStore`** — fixed window via the Redis REST protocol, plain `fetch()`,
  no npm packages:
  - bucket key: `rl:{floor(now/windowMs)}:{key}`
  - pipeline `INCR key` + `TTL key` in one HTTP request (array-command pipeline,
    supported by Upstash REST and Vercel KV REST)
  - if `TTL == -1`, send `EXPIRE key seconds NX` once (Redis 7 NX — only sets
    expiry when none exists; supported by both providers)
  - if count > limit → `{ ok: false, retryAfterMs: bucketEnd - now }` computed
    locally from the bucket key — no extra round trip

### Store selection (module load)
`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` or
`KV_REST_API_URL` + `KV_REST_API_TOKEN` present → Redis; otherwise memory.
Deploys today with no env vars; Redis activates automatically once keys exist.

### Documented behavior difference
- Redis mode: **fixed window** (burst of ~2× at window edges is expected and
  acceptable for API rate limiting)
- Memory mode: **sliding window** (unchanged)

### Unchanged
All bucket constants (`LOGIN`, `SEARCH`, `ADMIN`, …), `rateLimitedResponse`,
`ipKey`, `ipKeyFromHeaders`, and every call site.

### Future extensibility
The `RateLimitStore` interface allows adding e.g. a sorted-set sliding-window
store later without touching routes.

## 2. Two-Admin Promotion Approval (B1)

### Problem
`apps/admin/src/app/api/users/route.ts` PATCH promotes any account to ADMIN in one
step with no second approval.

### Schema (single self-contained migration)
`AdminPromotionRequest`:

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | default `gen_random_uuid()` |
| `targetUserId` | text NOT NULL | FK constraint → User(id) |
| `requestedBy` | text NOT NULL | FK constraint → User(id) |
| `reason` | text NOT NULL | CHECK 3..500 chars |
| `status` | text NOT NULL | CHECK IN ('PENDING','APPROVED','REJECTED') |
| `decidedBy` | text NULL | FK constraint → User(id) |
| `decisionNote` | text NULL | rejection/decision note |
| `decidedAt` | timestamptz NULL | |
| `createdAt` | timestamptz NOT NULL | default now() |

All three FKs are real `FOREIGN KEY` constraints on `public."User"(id)` (matching the
existing `Video_creatorId_fkey` style), `ON DELETE RESTRICT` so audit history survives
user deletion.

- **Partial unique index:** `UNIQUE (targetUserId) WHERE status = 'PENDING'` —
  database-enforced duplicate-pending prevention
- **Index:** `(status, createdAt DESC)` — pending-list query
- **RLS:** enabled, zero policies (default deny) — consistent with
  `admin_elevation_token`; admin app accesses via service-role
- **Immutable history:** requests are never deleted; status transitions only
  PENDING → APPROVED/REJECTED (conditional UPDATE enforces this)
- **`decide_promotion_request` RPC** (SECURITY DEFINER, `SET search_path TO 'public'`,
  GRANT EXECUTE to `service_role` **only** — corrected from `authenticated, service_role`
  per implementation review: granting to `authenticated` would let any logged-in user
  approve a pending request by passing a fabricated `p_decided_by`, bypassing
  two-admin approval; the admin app calls the RPC exclusively with its service-role
  client, so `authenticated` is unnecessary): single transaction:
  1. Conditional lock: `UPDATE AdminPromotionRequest SET status=..., decidedBy=...,
     decidedAt=now(), decisionNote=... WHERE id=p_request_id AND status='PENDING'
     RETURNING *` — 0 rows → `{ conflict: true }` (409)
  2. Verify `requestedBy <> decidedBy` (403)
  3. Verify target exists, not already ADMIN, not SUSPENDED (400/404/409)
  4. `UPDATE User SET role='ADMIN', isAdmin=true WHERE id=targetUserId`
  5. Return result; PL/pgSQL block is one transaction — no partial states

  `p_decided_by` is kept as a parameter because service-role calls carry no JWT
  identity (`auth.uid()` is null); the admin API passes the session-validated admin
  ID (from `requireAdminOrResponse`) as an internal parameter. Safe because the
  function is service_role-only. (If `authenticated` access is ever needed, the RPC
  must derive the caller from the JWT instead and ignore any client-supplied ID.)

### Admin API routes (all behind `requireAdminOrResponse` + gate)
- `GET /api/promotions?status=PENDING|ALL` — joined with User for target/requestor
  display names
- `POST /api/promotions` `{ targetUserId, reason }` — validates: target exists,
  not already ADMIN, not SUSPENDED, not self, no duplicate PENDING (partial unique
  index backs this); audit `promotion.request`
- `POST /api/promotions/[id]/decide` `{ approve: boolean, decisionNote? }` —
  calls the RPC; maps `{conflict}` → 409, self-decision → 403; audit
  `promotion.approve` / `promotion.reject` with before/after role state

### Panel UI (existing design tokens)
- **Users page:** Promote button on non-admin rows → dialog with required reason
  (min 3 chars) → POST → toast "Promotion request sent for admin review"
- **New `/promotions` page** (nav link): pending list (target, requestor, reason,
  time) with Approve / Reject (disabled when current admin is the requestor);
  status filter tabs Pending / History

### Acting-admin identity
Session user (`auth.user.id`) from the admin app's Supabase session; every route
already gates on DB-backed `isAdmin`.

## 3. Edge-Case Matrix

| Case | Behavior |
|---|---|
| Target already ADMIN | POST 400 |
| Self-request | POST 400 |
| Duplicate PENDING for target | POST 400 (partial unique index) |
| Target SUSPENDED | POST 400; decide 409 (RPC check) |
| Decide on non-PENDING | 409 via `UPDATE … RETURNING` 0 rows |
| Requester decides own request | 403 (route + RPC) |
| Second admin double-approve race | exactly one transaction succeeds |
| Request deleted before approval | 404 |
| Approver loses admin before RPC | 403 (route-level `requireAdminOrResponse`) |

## 4. Testing

- **DB:** smoke-test `decide_promotion_request` as `authenticated` (SET ROLE):
  create paths, SUSPENDED target, already-decided → conflict, self-decision, race
  guard (two sequential calls, second gets conflict)
- **Authorization:** non-admin cannot create/list/decide (route-level 403s);
  non-admin cannot successfully call the RPC
- **Admin app:** typecheck + lint; build in temp copy if required
- **Main app:** typecheck + lint (rate limiter — zero call-site changes expected)
- **Report:** update `.gstack/security-reports/security-2026-08-07.md` F-16 entry
  with the full mitigation list so re-testing is straightforward

## 5. Out of Scope (operational)

- F-12: remove `2.57.91.91` A record in the domain provider
- F-18: enable leaked-password protection in Supabase dashboard
- Email/Slack notifications for promotion requests (future)
- More-than-two-admin approval schemes (schema supports evolution; no changes needed)
