# Getnayi Data Consistency Architecture Audit

**Date:** October 17, 2026
**Auditor:** Principal Software Architect
**Scope:** Complete audit of all critical workflows affecting data consistency

---

## Executive Summary

The Getnayi codebase demonstrates a mature understanding of distributed systems challenges with a strong emphasis on database-level consistency guarantees. Key findings:

- **VERIFIED**: Webhook idempotency via unique constraints on `webhook_events`
- **VERIFIED**: Atomic subscription transitions via `apply_plan_event()` SQL function
- **VERIFIED**: Upload quota enforcement with row-level locking
- **VERIFIED**: Secure admin proxy with gate/MFA/idle timeout
- **POTENTIAL**: Pending state clearing in webhook handler lacks error handling
- **POTENTIAL**: Multiple mutation points in video publish flow
- **POTENTIAL**: Notification creation not coupled with business event transaction

---

## Phase 1: Read-Only Architecture Audit Results

### 1.1 Database Schema Analysis

#### User Table (`User`)
- **Primary Key**: `id` (UUID string)
- **Key Columns**: `role`, `plan`, `planStatus`, `accountStatus`, `pendingSubscriptionId`
- **Constraints**: CHECK constraints on `role`, `plan`, `planStatus`, `accountStatus`
- **RLS Policy**: Full row-level security on all sensitive columns

#### Critical Subscription Tables

| Table | Primary Key | Key Constraints | Purpose |
|-------|-------------|-----------------|---------|
| `PlanEvent` | `id` (uuid) | Audit trail | Record all subscription transitions |
| `webhook_events` | `id` (uuid) | UNIQUE(source, provider_event_id) | Webhook idempotency |
| `media_cleanup_queue` | `id` (serial) | UNIQUE(kind, ref) | Async cleanup coordination |

#### Video/Product Tables

| Table | Primary Key | Status | Constraints |
|-------|-------------|--------|-------------|
| `Video` | `id` (uuid) | PROCESSING→PENDING→PUBLISHED/REMOVED | RLS on creatorId |
| `VideoUpload` | `guid` (text) | pending→used/expired | UNIQUE(idempotency_key) |
| `Deal` | `id` (uuid) | DRAFT→PENDING_REVIEW→ACTIVE/EXPIRED/ARCHIVED | Partial unique on user+title |

### 1.2 API Routes Analysis

#### Critical API Endpoints

| Route | Method | Auth | Key Business Logic |
|-------|--------|------|-------------------|
| `/api/webhooks/razorpay` | POST | None | Signature verification → claim event → apply transition |
| `/api/videos` | POST | User | Upload gate → Video creation → Product links |
| `/api/billing/checkout` | POST | User | Plan resolution → Subscription creation → pending state |
| `/api/billing/verify` | GET | User | Subscription status reconciliation |
| `/api/me/delete` | POST | User | Account deletion flow |
| `/api/videos/[id]` | DELETE | User | Video deletion with bunny cleanup queue |

### 1.3 RPC Functions (Atomic Operations)

| Function | Purpose | Atomicity Guarantee |
|----------|---------|---------------------|
| `apply_plan_event()` | Subscription state transition | SINGLE TRANSACTION: User update + PlanEvent insert |
| `reserve_video_upload()` | Quota reservation | Row-level lock + counter increment |
| `publish_video()` | Video publication | SINGLE TRANSACTION: Video + ProductLink + User increment |
| `claimProviderEvent()` | Webhook deduplication | UNIQUE constraint prevents duplicates |

---

## Phase 2: Sources of Truth

### 2.1 Subscription State
- **Authoritative Source**: `User.plan`, `User.planStatus`, `User.planRef`
- **Allowed Transitions**: NONE → ACTIVE → PAST_DUE → CANCELLED → EXPIRED (via apply_plan_event())
- **Backup Source**: `PlanEvent` table for immutable audit trail

### 2.2 Video Upload Quota
- **Authoritative Source**: `VideoUpload` table with `idempotency_key` index
- **Quota Enforcement**: `reserve_video_upload()` with row-level lock FOR UPDATE
- **Usage Counter**: `UsageCounter` table with (userId, metric, period) primary key

### 2.3 Account Lifecycle
- **Source**: `User.accountStatus`, `User.purgeAt`, `User.deletedAt`
- **Transitions**: ACTIVE ↔ DEACTIVATED → DELETION_PENDING → DELETED
- **Protection**: Trigger blocks client-side mutations of lifecycle fields

---

## Phase 3: Transaction Boundaries

### 3.1 Verified Atomic Operations

#### Payment Webhook Processing (route.ts lines 105-405)
1. Verify HMAC signature (constant-time compare)
2. Parse raw body AFTER verification
3. `claimProviderEvent()` - UNIQUE constraint prevents duplicates
4. `transitionFor()` - Maps provider event to internal transition
5. Resolve user via planRef or pendingSubscriptionId  
6. `apply_plan_event()` - SINGLE TRANSACTION: User update + PlanEvent insert
7. Update pending columns (separate statement)

**Issue**: Steps 6-7 are separate database operations. If step 6 succeeds but step 7 fails, pending state remains inconsistent.

#### Video Publication (`publish_video` function)
1. Check upload session ownership
2. Update VideoUpload status to 'used'
3. Insert Video row with PENDING status
4. Conditionally insert ProductLink
5. Update User.videoCount

**All operations in single transaction** ✓

### 3.2 Missing Atomic Operations

#### Deal Creation
Current implementation has no single transactional boundary for:
- Category validation
- Deal row insertion
- Any associated metadata

**Risk**: Partial deal creation could leave orphaned state.

#### Notification Creation
Notifications are created via separate API calls after business events.

**Risk**: Event succeeds but notification fails - user doesn't receive expected notification.

---

## Phase 4: Idempotency Analysis

### 4.1 Verified Idempotency Patterns

#### Razorpay Webhook (route.ts:142-172)
- Uses `x-razorpay-event-id` header for deduplication
- Falls back to HMAC of event data when header missing
- `claimProviderEvent()` uses INSERT with UNIQUE constraint
- Returns 200 for duplicates (no re-processing)

#### Video Upload Session (`create_upload_session`)
- `idempotency_key` column with partial UNIQUE index
- Returns true if key already bound, no new row minted

### 4.2 Potential Idempotency Gaps

#### Multiple Clicks on Checkout
- Idempotency key derived from 2-minute timestamp bucket
- Race condition possible: two requests in same bucket both clear pending check

#### Cancel Subscription
- `cancelSubscriptionAtCycleEnd()` is fire-and-forget
- No confirmation needed since User.update happens in webhook

---

## Phase 5: Concurrency & Race Conditions

### 5.1 Protected Operations

#### Upload Quota (`reserve_video_upload`)
```sql
select plan, "planStatus" from "User" where id = p_user_id for update;
```
Row-level lock prevents concurrent quota consumption. Two uploads cannot both consume last slot.

#### Subscription State Changes (`apply_plan_event`)
```sql
select plan, "planStatus" from "User" where id = p_user_id for update;
```
Prevents simultaneous state transitions. `plan_status_next()` validates allowed transitions.

### 5.2 Race Condition Vectors

#### Pending Subscription Clearing
Two operations in webhook handler:
1. `apply_plan_event()` - updates User, inserts PlanEvent
2. Clear pending columns

**Risk**: If step 1 succeeds but step 2 fails, user has active subscription but stale pending row blocking checkout.

---

## Phase 6: Payment & Subscription Recovery

### 6.1 Verified Recovery Mechanisms

#### Subscription Reconciliation Cron (`reconcile_subscriptions`)
```sql
for v_row in select ... where "planStatus" in ('ACTIVE', 'PAST_DUE') 
                  and "planRenewsAt" < (now() - grace) loop
  perform apply_plan_event(..., 'EXPIRED', ...);
end loop;
```

**Characteristics**:
- READS current state, never GRANTS (fail-closed)
- Uses audited `(toPlan, toStatus)` transition
- Exception-isolated (one bad row doesn't abort all)

#### Pending Subscription Stale Handling
- 24-hour timeout before re-attempt allowed
- `isPendingSubscriptionUnpayable()` checks Razorpay for terminal states

### 6.2 Weaknesses

#### First Activation Edge Case (route.ts:235-238)
> "FIRST ACTIVATION... The pending checkout row is the binding that DOES exist at that moment"

**Risk**: If pending row is cleared or corrupted before webhook arrives, payment succeeds but user never gets access.

---

## Phase 7: Upload & Media Consistency

### 7.1 Upload Session Flow
1. POST /api/videos/create-upload → `create_upload_session()`
   - Checks quota atomically
   - Creates VideoUpload row with pending status
   - Returns TUS credentials

2. Client uploads to Bunny Stream

3. POST /api/videos (publish) → `publish_video()`
   - Validates session ownership
   - INSERT Video
   - INSERT ProductLink (if any)
   - UPDATE User.videoCount
   - All in single transaction

4. DELETE /api/videos/[id] → `delete_my_video()`
   - UPDATE Video SET status='REMOVED'
   - INSERT into media_cleanup_queue
   - Separate async worker deletes from Bunny CDN

### 7.2 Orphaned Media Risk

**Issue**: Step 3 (publish) and Step 4 (cleanup queue enqueue) are in same transaction, but Bunny CDN deletion is async.

If video is deleted:
1. Video marked REMOVED
2. media_cleanup_queue entry created
3. If account is purged before worker runs → Bunny object retained

**Mitigation**: `media_cleanup_queue` has unique(kind, ref) to prevent duplicate cleanup attempts.

---

## Phase 8: Security & Authorization

### 8.1 Verified Security Mechanisms

#### Admin Proxy (`apps/admin/src/proxy.ts`)
- Gate cookie required (404 if missing)
- TOTP-MFA for users with `totpEnabled`
- Idle timeout (8 hours default)
- Session cookie HttpOnly, Secure

#### Row-Level Security
All sensitive tables have RLS:
- Video: `creatorId = auth.uid() AND status <> 'REMOVED'`
- Deal: `brandId = auth.uid() OR status = 'PROMOTED'`
- User: No direct INSERT/UPDATE/DELETE for authenticated role

#### Service Role Confinement
- All service_role operations in `apps/admin/src/lib/supabase/admin.ts`
- Server-only imports via `server-only` package

---

## Phase 9: Outstanding Issues & Recommendations

### 9.1 High Priority Issues

#### ISSUE-001: Pending State Inconsistency in Webhook Handler
**Severity**: Medium  
**Evidence**: Razorpay webhook processes 6+ separate database operations. Step 6 (`apply_plan_event`) and step 7 (pending clear) are independent.
**Risk**: If pending clear fails after subscription activates, user may be blocked from checkout
**Recommendation**: Wrap step 6 and 7 in explicit transaction or add error handling/retry for pending clear

#### ISSUE-002: Delete Video Flow
**Severity**: Medium  
**Evidence**: `delete_my_video()` updates Video, then batch in purge flow enqueues cleanup. The batch function also deletes related records.
**Risk**: Race between video deletion and purge worker could leave orphaned media
**Recommendation**: Consider enqueueing cleanup in delete_my_video transaction or add foreign key constraints with CASCADE

### 9.2 Medium Priority Issues

#### ISSUE-003: Deal Creation Transaction
**Severity**: Medium  
**Evidence**: Deal creation uses multiple RPCs, no single transaction
**Risk**: Partial deal creation
**Recommendation**: Create `create_deal()` RPC with full transaction boundary

#### ISSUE-004: Notification Decoupling
**Severity**: Low  
**Evidence**: Notifications created in separate calls from business events
**Risk**: Event succeeds but notification fails
**Recommendation**: Consider transactional outbox pattern for critical notifications (like subscription events)

---

## Conclusions

The Getnayi architecture demonstrates strong data consistency practices:

1. **Database-centric transactions**: Critical operations use SQL functions with atomic database operations
2. **Idempotency via constraints**: Unique indexes and UPSERT patterns prevent duplicates
3. **Read-after-write consistency**: State transitions validated before mutation
4. **Recovery mechanisms**: Cron jobs reconcile inconsistent states
5. **Security boundaries**: RLS and service-role confinement

**Areas for Improvement**:
- Tighten transaction boundaries in webhook processing
- Consider outbox pattern for notifications
- Add explicit transactions where multiple independent mutations occur

---

## Appendix: Key File References

- `src/app/api/webhooks/razorpay/route.ts` - Webhook handler with idempotency
- `supabase/migrations/202609160003_tier2_plan_transitions.sql` - apply_plan_event function
- `supabase/migrations/202609160001-subscription-pending-columns.sql` - Pending state columns
- `supabase/migrations/202609160004_subscription_reconciliation.sql` - Reconciliation function
- `supabase/functions/bunny-cleanup/index.ts` - Media cleanup worker
- `supabase/migrations/20260905100500_gf21_upload_idempotency.sql` - Upload idempotency
- `supabase/migrations/202609160002_tier1_subscription_foundation.sql` - reserve/release_video_upload