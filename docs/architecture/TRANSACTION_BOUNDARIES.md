# Getnayi Transaction Boundaries

This document defines the atomic transaction boundaries across the system.

---

## Atomic Transaction Definitions

### Type 1: Database-Only Transactions

These operations execute entirely within PostgreSQL and are atomic by default.

#### 1.1 Subscription Event Application (`apply_plan_event()`)
**Location**: `supabase/migrations/202609160003_tier2_plan_transitions.sql`

**Atomic Operations Included**:
- SELECT User row FOR UPDATE (locks row)
- Validate transition via `plan_status_next()`
- UPDATE User table (plan, planStatus, planStartedAt, planRenewsAt, planRef)
- INSERT into PlanEvent audit table

**Boundary**: Single transaction, all operations succeed or all roll back.

**Idempotency**: Protected by state validation - cannot write invalid state.

#### 1.2 Video Upload Reservation (`reserve_video_upload()`)
**Location**: `supabase/migrations/202609160002_tier1_subscription_foundation.sql`

**Atomic Operations Included**:
- SELECT from UsageCounter for current month
- UPDATE UsageCounter (increment `used`)
- Return success/failure

**Boundary**: Single transaction with row lock - prevents race conditions.

#### 1.3 Video Publication (`publish_video()`)
**Location**: `supabase/migrations/202608200001_commerce_verdict_disclosure.sql`

**Atomic Operations Included**:
- UPDATE VideoUpload status to 'used'
- INSERT Video row
- INSERT ProductLink (conditionally)
- UPDATE User videoCount

**Boundary**: Single transaction.

#### 1.4 Video Deletion (`delete_my_video()`)
**Location**: `supabase/migrations/20260831040000_account_lifecycle_consolidated.sql`

**Atomic Operations Included**:
- UPDATE Video SET status='REMOVED', deletedAt=now()
- RETURNING id

**Boundary**: Single transaction, but cleanup queue entry is separate.

#### 1.5 Upload Session Creation (`create_upload_session()`)
**Location**: `supabase/migrations/20260905100500_gf21_upload_idempotency.sql`

**Atomic Operations Included**:
- DELETE old pending sessions (24h expiry)
- COUNT today's uploads
- INSERT new VideoUpload row (with idempotency_key)

**Boundary**: Single transaction.

#### 1.6 Provider Event Claim (`claimProviderEvent()`)
**Location**: `src/lib/subscriptions.ts`

**Atomic Operations Included**:
- INSERT into webhook_events with resolved=true
- SELECT id (returns true if inserted)

**Boundary**: Single INSERT with UNIQUE constraint guarantees atomicity.

---

## Multi-Statement Transactions

### 2.1 Payment Webhook Processing

**Location**: `src/app/api/webhooks/razorpay/route.ts`

**Operations in Sequence**:
1. HMAC signature verification (external verification)
2. `claimProviderEvent()` - atomic
3. `transitionFor()` - pure function
4. User resolution via `findUserByPlanRef()` or `findUserByPendingSubscriptionId()`
5. `apply_plan_event()` - atomic transaction
6. **UPDATE User** (clear pending columns) - separate statement
7. **UPDATE User** (clear pending plan change) - separate statement
8. `notifySubscriptionEvent()` - external service call
9. `settleProviderEvent()` - atomic

**Issue Identified**: Steps 5-7 are separate database operations.

**Recommended Fix**: Wrap steps 5-7 in a single transaction or add error handling for pending clear failures.

**Current Behavior**: If step 6 or 7 fails after step 5 succeeds:
- Subscription is active (correct)
- Pending columns remain (incorrect, blocks checkout)

### 2.2 Creator Application Submission

**Location**: `src/app/api/creator/application/route.ts`

**Operations**:
1. Validate input
2. INSERT CreatorApplication row
3. Send notification (external)

**Boundary**: INSERT is atomic. Notification is best-effort.

---

## Non-Atomic Operations (Acceptable Patterns)

### 3.1 Bunny CDN Cleanup
**Location**: `supabase/functions/bunny-cleanup/index.ts`

**Operations**:
1. SELECT pending cleanup items
2. For each: DELETE from Bunny CDN (external)
3. UPDATE Video (set bunny_deleted=true)
4. DELETE from VideoUpload

**Rationale**: External deletion cannot be rolled back. Queue ensures retry on failure.

### 3.2 Audit Logging
**Location**: `src/lib/security-log.ts`

**Operations**:
1. Call RPC `security_event_log()`
2. Send webhook (external)

**Rationale**: Audit logging must never fail the primary operation. Fire-and-forget.

---

## Transaction Requirements by Entity

### Subscription Entity

| Operation | Transaction Required? | Reason |
|-----------|----------------------|--------|
| Plan change via webhook | YES | Must update plan and create audit row |
| Subscription cancellation | YES | Via webhook through apply_plan_event |
| Pending state management | PARTIAL | Apply event is atomic, but pending clear is separate |

### Video Entity

| Operation | Transaction Required? | Reason |
|-----------|----------------------|--------|
| Video upload start | YES | Quota check and session creation |
| Video publish | YES | Video + ProductLink + User counter must be atomic |
| Video deletion | PARTIAL | Video deletion is atomic, cleanup queue separate |
| Video like | YES | Counter must be atomic (or unique constraint) |
| Video save | YES | Counter or constraint enforced |

### User Entity

| Operation | Transaction Required? | Reason |
|-----------|----------------------|--------|
| Profile update | YES | Standard UPDATE |
| Account deletion request | YES | Status + audit + restore snapshot |
| Plan transition | YES | Via apply_plan_event() |
| Subscription status clear | YES | Via webhook handler (see Section 2.1) |

### Deal Entity

| Operation | Transaction Required? | Reason |
|-----------|----------------------|--------|
| Deal creation | YES (MISSING) | Multiple mutations in publish_video |
| Deal status change | YES | Status + audit |
| Deal tap counting | PARTIAL | See recommendations |

---

## Concurrency Control Mechanisms

### Row-Level Locks
Used in:
- `apply_plan_event()` - `FOR UPDATE` on User row
- `reserve_video_upload()` - implicit through transaction
- `release_video_upload()` - implicit through transaction

### Unique Constraints
Used in:
- `webhook_events(source, provider_event_id)` - webhook deduplication
- `VideoUpload.idempotency_key` - upload session dedup
- `media_cleanup_queue(kind, ref)` - cleanup deduplication

### Advisory Locks
Used in:
- `toggle_advisory_locks()` function (migration `20260905101516`)

---

## Recommendations for Strengthening Transactions

### R1: Webhook Pending State Clearing

**Current**: Two separate UPDATE statements after `apply_plan_event()`

**Recommended**: Combine into single RPC or use error handling with retry

```sql
-- Proposed combined operation
CREATE OR REPLACE FUNCTION apply_subscription_event_with_cleanup(
  ...
) RETURNS jsonb AS $$
BEGIN
  -- Apply the plan event (atomic)
  perform apply_plan_event(...);
  
  -- Clear pending in same transaction
  update "User" set ... where ...;
  
  -- Clear plan change if applicable
  update "User" set ... where ...;
  
  return ...;
END;
$$ LANGUAGE plpgsql;
```

### R2: Deal Creation Transaction

**Current**: No single transaction boundary

**Recommended**: Create `create_deal()` RPC with full transaction:

```sql
CREATE OR REPLACE FUNCTION create_deal(
  p_title text,
  p_url text,
  ...
) RETURNS jsonb AS $$
BEGIN
  -- All operations in single transaction
  insert into Deal ...;
  insert into DealCategory ...(SELECT ...);
  return jsonb_build_object('id', currval('deal_id_seq'));
END;
$$ LANGUAGE plpgsql;
```

### R3: Notification Transactional Outbox

**Current**: Notifications created in separate calls

**Recommended**: For critical notifications, use outbox pattern:

```sql
-- Add to transaction
insert into notification_outbox (user_id, type, payload, channel)
values (...);
```

Worker processes outbox asynchronously, ensuring notification matches business event.

---

## Transaction Isolation Levels

### Current Usage
- Application uses **Read Committed** (PostgreSQL default)
- Row-level locks provide necessary consistency

### Considerations
- **Serializable** would prevent all anomalies but reduces throughput
- **Read Committed + explicit locks** provides good balance for Getnayi's read-heavy, write-moderate workload

---

## Error Handling & Rollback

### Database Errors
- All RPC functions use `SECURITY DEFINER` - errors propagate to caller
- No explicit ROLLBACK in application code - relies on transaction boundaries

### External Service Errors
- Payment API failures throw and propagate
- Bunny CDN cleanup errors logged, queued for retry
- Notification failures best-effort only

### Recommended Improvements
1. Add explicit error handling for pending column clearing
2. Implement retry logic for transient external failures
3. Add circuit breakers for critical external dependencies