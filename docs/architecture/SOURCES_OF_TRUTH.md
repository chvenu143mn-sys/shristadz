# Getnayi Sources of Truth

This document defines the authoritative source for each important business fact across the application.

---

## Identity & Access

### User Profile & Identity
| Fact | Authoritative Source | Read Paths | Write Paths | Constraints |
|------|---------------------|------------|-------------|-------------|
| User ID | `User.id` | Auth middleware, profile queries | Auth provider (Supabase) | UUID NOT NULL |
| Username | `User.username` | Profile queries | Profile update RPC | UNIQUE, NOT NULL |
| Email | `User.email` | Auth queries | Auth provider | UNIQUE, NOT NULL |
| Display Name | `User.name` | Profile queries | Profile update | max 50 chars |
| Bio | `User.bio` | Profile queries | Profile update | max 500 chars |
| Profile Image | `User.image` | Profile queries | Profile update | URL validation |

### Roles & Permissions
| Fact | Authoritative Source | Constraints |
|------|---------------------|-------------|
| User Role | `User.role` | CHECK: ('USER','CREATOR','BRAND','ADMIN') |
| Admin Role | `User.admin_role` | NULL or specific admin privilege string |
| is_admin | `User.isAdmin` | Boolean, service-role only write |

### Creator Eligibility
| Fact | Authoritative Source | Constraints |
|------|---------------------|-------------|
| Creator Capability | `hasCreatorCapability(userId)` | role IN {CREATOR, ADMIN} OR (BRAND AND EXISTS approved CreatorApplication) |
| Creator Application Status | `CreatorApplication.status` | 'PENDING' | 'REVIEW' | 'APPROVED' | 'REJECTED' |
| Onboarding Complete | `User.onboardingCompletedAt` | NOT NULL when complete |

### Account Status (Lifecycle)
| Fact | Authoritative Source | Allowed Transitions |
|------|---------------------|---------------------|
| Account Status | `User.accountStatus` | ACTIVE → DEACTIVATED → DELETION_PENDING → DELETED |
| Deletion Scheduled | `User.purgeAt` | NULL → timestamp (30 days out) |
| Deletion Pending | `User.deletedAt` | NULL → timestamp (when deletion requested) |

---

## Subscriptions & Plans

### Plan Selection
| Fact | Authoritative Source | Validation |
|------|---------------------|------------|
| Available Plans | Server-side catalog (`razorpayPlanCatalog()`) | Env vars define Razorpay plan IDs |
| Plan Names | `PlanId` type | 'FREE' | 'PRO' | 'GOLD' | 'ELITE' |
| Plan Amounts | Razorpay plan configuration | Never from client input |
| Billing Cycle | Client request → server validation | 'monthly' or 'annual' |

### Subscription Status
| Fact | Authoritative Source | Constraints |
|------|---------------------|-------------|
| Current Plan | `User.plan` | CHECK: valid plan ID |
| Plan Status | `User.planStatus` | CHECK: 'NONE' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED' | 'CHARGEBACK' |
| Renewal Date | `User.planRenewsAt` | Timestamp when ACTIVE |
| Provider Reference | `User.planRef` | Razorpay subscription ID, set only by apply_plan_event |

### Entitlements
| Plan | Video Limit | Deals Limit | Analytics |
|------|-------------|-------------|-----------|
| FREE | 20/month | 0 | No |
| PRO | 100/month | 10 | Yes |
| GOLD | 200/month | 50 | Yes |
| ELITE | 500/month | 200 | Yes |

**Entitlement Calculation**: `entitlementsFor(subscription)` - status must be ACTIVE

### Subscription Events (Audit Trail)
| Fact | Authoritative Source | Query Target |
|------|---------------------|--------------|
| Plan Activations | `PlanEvent` table | event IN ('ACTIVATED', 'RENEWED') |
| Cancellations | `PlanEvent` table | event = 'CANCELLED' |
| Refunds | `PlanEvent` table | event = 'REFUNDED' |

---

## Videos & Content

### Video Status Lifecycle
| Status | Allowed Transitions | Meaning |
|--------|---------------------|---------|
| PENDING | PUBLISHED, REMOVED | Awaiting moderation |
| PUBLISHED | REMOVED | Visible to users |
| REMOVED | (terminal) | Deleted/rejected by creator/admin |

**Authoritative Source**: `Video.status` and `Video.deletedAt`

### Upload Sessions
| Fact | Authoritative Source | Constraints |
|------|---------------------|-------------|
| Upload Session | `VideoUpload` table | guid (UUID format), userId, status |
| Session Status | `VideoUpload.status` | 'pending' | 'used' | 'expired' |
| Idempotency | `VideoUpload.idempotency_key` | UNIQUE WHERE NOT NULL |

### Quota Enforcement
| Fact | Authoritative Source | Mechanism |
|------|---------------------|-------------|
| Monthly Upload Count | `UsageCounter` (metric='video_upload') | Counter incremented in reserve_video_upload |
| Remaining Quota | INTEGRATED | Read from UsageCounter |

---

## Deals & Commerce

### Deal Status
| Status | Allowed Transitions | Gate Conditions |
|--------|---------------------|-----------------|
| DRAFT | PENDING_REVIEW, ARCHIVED | Creator only |
| PENDING_REVIEW | ACTIVE, DRAFT, ARCHIVED | Admin only |
| ACTIVE | EXPIRED, ARCHIVED | Self-expiry |
| EXPIRED | ACTIVE, ARCHIVED | Admin manually |
| ARCHIVED | (terminal) | Never changes |

### Deal Creation
| Fact | Authoritative Source | Authorization |
|------|---------------------|---------------|
| Deal Ownership | `Deal.brandId` | RLS: Deal_insert_own |
| Deal Status | `Deal.status` | Default 'DRAFT' |
| Category | `Deal.categoryId` | FK to Category |

---

## Notifications

### Notification Types
| Type | Generated By | Channel |
|------|-------------|---------|
| subscription | Plan events | push, email |
| comment | Comments | push |
| like | Likes | push |
| deal_tap | Product clicks | push |

### User Preferences
| Preference | Source | Default |
|------------|--------|---------|
| Email notifications | `user_notification_preferences` | true for critical |
| Push notifications | `user_notification_preferences` | configurable |
| Security alerts | `user_notification_preferences` | always true |

---

## Media & Assets

### Video Storage (Bunny.net)
| Asset | Location | Cleanup Trigger |
|-------|----------|-----------------|
| Video files | Bunny Stream (HLS) | delete_my_video() |
| Thumbnails | Bunny Storage | delete_my_video() |
| Captions | Bunny Storage | delete_my_video() |

### Cleanup Queue
| Table | Purpose | Resolution |
|-------|---------|------------|
| `media_cleanup_queue` | Deferred CDN deletion | worker processes queue |

---

## Admin Operations

### Admin Gate
| Component | Value | Expiration |
|-----------|-------|------------|
| `gn_admin_gate` cookie | HttpOnly JWT | 24 hours |
| `gn_admin_mfa` cookie | HMAC-signed | 30 days |

### Admin Actions
| Action | Source Table | Audit Table |
|--------|--------------|-------------|
| User promotion | `AdminPromotionRequest` | `admin_audit_log` |
| Creator approval | `CreatorApplication` | `admin_audit_log` |
| Deal moderation | `Deal` | `admin_audit_log` |

---

## Cron Jobs

### subscription-reconcile
| Purpose | Frequency | Failure Handling |
|---------|-----------|------------------|
| Expire lapsed subscriptions | Hourly | Logs unresolved webhooks |

### account-cleanup
| Purpose | Frequency | Failure Handling |
|---------|-----------|------------------|
| Purge deleted accounts | Hourly | Media cleanup queued for retry |

### bunny-cleanup (Edge Function)
| Purpose | Frequency | Failure Handling |
|---------|-----------|------------------|
| Delete orphaned media | Manual trigger | Max 5 attempts, marks failed |

---

## Cache & Client State

### Client-Side Caching
| Data | Cache Key | Invalidation |
|------|-----------|--------------|
| Feed | SWR cache | Realtime subscription |
| Profile | SWR cache | Profile update mutation |
| Deals | SWR cache | Deal status change |

### Local Storage
| Key | Purpose | Structure |
|-----|---------|-----------|
| `getnayi-consent:*` | Analytics consent | 'unknown' | 'granted' / 'declined' |
| `getnayi-pwa-installed` | PWA install state | boolean |

---

## Event Ordering & Guarantees

### Webhook Delivery Order
**NOT GUARANTEED**: Webhooks may arrive out of order.

**Mitigation**: 
- `apply_plan_event()` uses `planRenewsAt = greatest(now(), existingRenewsAt)`
- Subscription changes only accepted in valid state transition order
- Reconciliation cron handles out-of-order edge cases

### Notification Delivery
**BEST EFFORT**: Notifications may fail to deliver.

**Mitigation**:
- `push_delivery_queue` tracks attempts
- Exponential backoff on failures
- Dead-letter after max attempts

---

## Violation Handling

### Data Integrity Violations
When a constraint is violated:
1. Database rejects the operation
2. Error is logged to relevant table
3. User receives appropriate error message
4. Security event logged if applicable

### Recovery Procedures

| Violation Type | Recovery Action |
|----------------|-----------------|
| Orphaned video | bunny-cleanup worker |
| Stale pending subscription | reconcile_subscriptions cron OR checkout stale check |
| Unresolved webhook | Manual review via admin console |
| Failed payment | Customer notified, subscription expires |