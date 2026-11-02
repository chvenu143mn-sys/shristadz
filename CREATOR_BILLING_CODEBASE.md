# Creator & Billing Codebase Reference

This document aggregates all creator and billing-related code in the Getnayi codebase.

## Table of Contents
1. [Billing API Routes](#billing-api-routes)
2. [Billing Client Components](#billing-client-components)
3. [Billing Pages](#billing-pages)
4. [Creator Application System](#creator-application-system)
5. [Creator Workspace](#creator-workspace)
6. [Entitlements & Subscription Types](#entitlements--subscription-types)
7. [Subscription Logic](#subscription-logic)
8. [Razorpay Integration](#razorpay-integration)
9. [Pricing Configuration](#pricing-configuration)
10. [Database Migrations](#database-migrations)
11. [Admin Application Review](#admin-application-review)
12. [Tests](#tests)

---

## Billing API Routes

### `/api/billing/checkout` - Create Subscription
**File:** `src/app/api/billing/checkout/route.ts`

Creates a Razorpay subscription for the selected plan.

**Key Features:**
- Rate limiting (IP + user)
- Plan validation (server-side catalog lookup)
- Duplicate checkout prevention with pending subscription detection
- Idempotency key for safe retries
- Falls back to subscription link URLs when API credentials unavailable
- Handles abandoned subscriptions (>24h stale) by clearing pending state

**Environment Variables:**
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` - API credentials
- `RAZORPAY_PLAN_SILVER_MONTHLY`, `RAZORPAY_PLAN_SILVER_ANNUAL` - PRO plan IDs
- `RAZORPAY_PLAN_GOLD_MONTHLY`, `RAZORPAY_PLAN_GOLD_ANNUAL` - GOLD plan IDs
- `RAZORPAY_LINK_PRO`, `RAZORPAY_LINK_GOLD`, `RAZORPAY_LINK_ELITE` - Subscription link fallbacks
- `RAZORPAY_OFFER_SILVER_INTRO`, `RAZORPAY_OFFER_GOLD_INTRO` - First-cycle discounts

### `/api/billing/verify` - Confirm Checkout
**File:** `src/app/api/billing/verify/route.ts`

Confirms an in-app Razorpay checkout modal payment.

**Key Features:**
- HMAC-SHA256 signature verification
- Ownership verification via subscription notes, database, and provider ref
- Reactivates user's previous plan when upgrading
- Clears pending subscription state
- Rate limiting (BILLING_VERIFY config)

### `/api/billing/status` - Get Current Status
**File:** `src/app/api/billing/status/route.ts`

Fetches the authenticated user's subscription status.

**Returns:**
```typescript
{
  plan: PlanId;          // FREE, PRO, GOLD, ELITE
  status: PlanStatus;    // NONE, ACTIVE, PAST_DUE, CANCELLED, EXPIRED, REFUNDED, CHARGEBACK
  startedAt: string | null;
  renewsAt: string | null;
  providerRef: string | null;
  entitlements: {
    videoLimit: number;
    maxResolution: "720p" | "1080p";
    analytics: boolean;
    priorityModeration: boolean;
    verifiedBadge: boolean;
  };
  quota: { used: number; limit: number; remaining: number };
  pendingCheckout: { planId: string | null; since: string | null } | null;
  pendingPlanChange: { toPlan: string; since: string } | null;
}
```

### `/api/billing/cancel` - Cancel Subscription
**File:** `src/app/api/billing/cancel/route.ts`

Cancels a subscription via Razorpay API.

**Key Features:**
- Rate limiting (IP + user)
- Validates active subscription
- Verifies ownership via planRef
- Idempotent cancellation with idempotency key
- Supports cancel-at-period-end or immediate cancellation

### `/api/billing/plan-change` - Change Plan
**File:** `src/app/api/billing/plan-change/route.ts`

Changes a subscription's plan (upgrade/downgrade).

**Key Features:**
- Validates target plan in catalog
- Verifies active subscription
- Prevents same-plan changes
- Persists pending plan change intent
- Rate limiting

---

## Billing Client Components

### BillingClient
**File:** `src/app/(main)/settings/billing/BillingClient.tsx`

Main billing UI component handling:
- Plan display and selection
- Checkout flow with Razorpay inline checkout
- Subscription cancellation
- Plan changes
- Pending checkout/plan change states
- Dunning (payment failed) recovery
- FAQ display

### CreatorApplication
**File:** `src/features/settings/CreatorApplication.tsx`

Embedded creator application form in billing page when `intent=creator`.

**Features:**
- Plan selection phase
- Creator application form with validation
- Category selection (fetched from `/api/categories`)
- Application status handling (PENDING/REVIEW/APPROVED/REJECTED)
- Form fields: displayName, tagline, bio, categoryId, instagramHandle, youtubeHandle, websiteUrl, contentSampleUrl, contentSampleType

---

## Billing Pages

### Billing Page
**File:** `src/app/(main)/settings/billing/page.tsx`

Server component that:
- Fetches user subscription data
- Fetches pricing configuration
- Validates creator capability
- Renders BillingClient with all props

---

## Creator Application System

### Application API
**File:** `src/app/api/creator/application/route.ts`

**GET** - Fetch user's creator application
**POST** - Submit/update creator application

### Application Validation
**File:** `src/lib/applications.ts`

**Functions:**
- `validateCreatorDisplayName(raw: unknown)` - Validates display name (2-50 chars)
- `validateBrandApplication(raw: unknown)` - Validates brand application fields
- `mapSubmitError(message)` - Maps database errors to user-friendly messages

**Constants:**
- `CREATOR_APPLICATION_LIMITS` - displayName: [2, 50]
- `BRAND_APPLICATION_LIMITS` - brandName: [3, 80], website: [3, 200], pitch: [10, 240]

### Application Type Export
```typescript
export type BrandApplicationInput = {
  brandName: string;
  website: string;
  category: string;
  contactEmail: string;
  pitch: string;
};
```

---

## Creator Workspace

### Creator Workspace Page
**File:** `src/app/(main)/creator/workspace/page.tsx`

**File:** `src/app/(main)/creator/workspace/CreatorWorkspaceClient.tsx`

The creator workspace dashboard showing:
- Upload statistics
- Video management
- Analytics access

**Guard:** Redirects non-creators to billing page

---

## Entitlements & Subscription Types

### Types
**File:** `src/lib/entitlements/types.ts`

```typescript
export type PlanId = "FREE" | "PRO" | "GOLD" | "ELITE";
export type PlanStatus = "NONE" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "EXPIRED" | "REFUNDED" | "CHARGEBACK";

export type Entitlements = {
  videoLimit: number;     // FREE: 4, PRO: 20, GOLD: 60, ELITE: 100
  analytics: boolean;
  maxResolution: "720p" | "1080p";
  priorityModeration: boolean;
  verifiedBadge: boolean;
};

export type Subscription = {
  plan: PlanId;
  status: PlanStatus;
  startedAt: string | null;
  renewsAt: string | null;
  providerRef: string | null;  // Razorpay subscription ID
};
```

### Entitlement Functions
**File:** `src/lib/entitlements.ts`

- `getSubscription(userId)` - Get subscription from database
- `entitlementsFor(sub)` - Get entitlements for a subscription
- `getRemainingVideoQuota(userId, subscription?)` - Get upload usage for current month
- `reserveVideoUpload(userId, limit)` - Atomically reserve an upload slot
- `releaseVideoUpload(userId)` - Release a reserved slot
- `hasCreatorCapability(userId, roleHint?)` - Check if user can upload (CREATOR role or approved BRAND with application)
- `isApprovedCreator(userId)` - Legacy alias for hasCreatorCapability
- `gateVideoUpload(userId)` - Combined gate checking approval and quota

---

## Subscription Logic

### Subscriptions Module
**File:** `src/lib/subscriptions.ts`

**Key Functions:**
- `razorpayPlanCatalog()` - Server-side plan catalog from env vars
- `applyPlanEvent(input)` - Apply validated plan transition with audit logging
- `claimProviderEvent(source, providerEventId, payload)` - Idempotent webhook processing
- `findUserByPlanRef(providerRef)` - Reconcile subscription ID to user

**Types:**
```typescript
export type BillingCycle = "monthly" | "annual";

export type RazorpayPlanConfig = {
  plan: PlanId;
  amountPaise: number;
  introAmountPaise?: number;
  currency: string;
  cycle: BillingCycle;
};

export type PlanEventInput = {
  userId: string;
  event: "ACTIVATED" | "RENEWED" | "PAST_DUE" | "CANCELLED" | "EXPIRED" | "REFUNDED" | "CHARGEBACK" | "MANUAL_GRANT" | "MANUAL_REVOKE" | "PLAN_CHANGED";
  toPlan?: PlanId | null;
  toStatus?: PlanStatus | null;
  reason?: string | null;
  actor?: string | null;
  providerRef?: string | null;
  meta?: Record<string, unknown>;
};
```

### Razorpay Helper
**File:** `src/lib/razorpay.ts`

**Functions:**
- `getUserSubscriptionStatus(userId)` - Get full user subscription status
- `hasActiveOrPendingSubscription(userId)` - Check for active/pending subscription
- `isPendingSubscriptionUnpayable(subscriptionId)` - Check if pending sub can't be paid
- `clearPendingSubscription(userId)` - Clear pending subscription columns
- `cancelSubscriptionAtCycleEnd(subscriptionId)` - Best-effort cancellation at cycle end

---

## Pricing Configuration

### Pricing Types
**File:** `src/lib/pricing-types.ts`

```typescript
export type PlanOffer = {
  id: PlanId;
  name: string;
  price: string;       // Formatted currency
  wasPrice: string | null;
  cadence: string;     // "per month", "forever", "by invitation"
  features: string[];
  videoLimit: number;
  analytics: boolean;
  maxResolution: string;
  priorityModeration: boolean;
  verifiedBadge: boolean;
  savePercent: number | null;
  pricePaise: number | null;
  wasPricePaise: number | null;
  annualPricePaise: number | null;
  annualWasPricePaise: number | null;
  annualSavePercent: number | null;
  hasAnnual: boolean;
  summary?: string;
  badge?: string | null;
  extraFeatures?: string[];
  nameOverride?: string;
  visible?: boolean;
};

export type PricingConfig = {
  eyebrow: string;
  headline: string;
  subhead: string;
  ctaLabel: string;
  targetPlan: PlanId;
  ctaReassurance: string;
  defaultCycle: BillingCycle;
  annualNote: string;
  plans: PricingPlanOverride[];
  testimonials: Testimonial[];
  proofStats: ProofStat[];
};
```

### Plan Presentation
**File:** `src/lib/plan-presentation.ts`

**Constants:**
- `STANDARD_PRICE_PAISE` - { FREE: 0, PRO: 39900, GOLD: 79900, ELITE: null }
- `LAUNCH_PRICE_PAISE = 9900` - First-cycle intro price for PRO
- `INTRO_OFFERS` - { PRO: { firstPaise: 9900, thenPaise: 39900 }, GOLD: { firstPaise: 39900, thenPaise: 79900 } }

**Functions:**
- `rupees(paise)` - Format paise to Indian Rupees string
- `planDisplayName(plan)` - Get display name (Free, Creator Silver, Creator Gold, Elite)
- `featuresFor(entitlements)` - Generate feature bullets from entitlements
- `toPlanOffer(source)` - Convert plan offer source to display model

---

## Database Migrations

### Creator Application
**File:** `supabase/migrations/202609220001_creator_application.sql`

Creates `CreatorApplication` table with:
- Application fields: displayName, tagline, bio, categoryId, social handles
- Status management: PENDING, REVIEW, APPROVED, REJECTED
- SQL Functions:
  - `submit_creator_application()` - Idempotent submission
  - `approve_creator_application()` - Admin approval, sets role=CREATOR
  - `reject_creator_application()` - Admin rejection with reason
  - `get_my_creator_application()` - Get current user's application

### Brand Application
**File:** `supabase/migrations/202610060001_brand_application.sql`

Creates `BrandApplication` table with similar structure.

### Subscription Foundation
**File:** `supabase/migrations/202609160002_tier1_subscription_foundation.sql`

Adds to `User` table:
- `plan` - Current plan (FREE, PRO, GOLD, ELITE)
- `planStatus` - Subscription status
- `planStartedAt`, `planRenewsAt` - Billing dates
- `planRef` - Razorpay subscription ID
- `pendingSubscriptionId`, `pendingPlanId`, `pendingSinceAt` - Pending checkout state
- `pendingPlanChangeTo`, `pendingPlanChangeAt` - Pending plan change intent

Creates:
- `PlanEvent` table - Append-only audit trail
- `UsageCounter` table - Monthly upload quotas
- `reserve_video_upload()` - Atomic quota reservation
- `release_video_upload()` - Release reserved slot
- `apply_plan_event()` - Validated plan transitions

### Security Fixes (Tier 0)
**File:** `supabase/migrations/202609160001_tier0_security_fixes.sql`

Hardens:
- Creator earnings and analytics access
- View count inflation
- Subscription field protection

---

## Admin Application Review

### Applications API (Admin)
**File:** `apps/admin/src/app/api/applications/route.ts`

**GET** - List all applications with filters (kind, status)

### Application Review API
**File:** `apps/admin/src/app/api/applications/[kind]/[id]/route.ts`

**POST** - Approve or reject application

**Key Features:**
- Sends email notification to applicant
- Logs admin action for audit trail
- Updates user role on approval
- Creates/updates CreatorProfile from application data

### Admin UI
**File:** `apps/admin/src/app/(panel)/applications/page.tsx`

Admin panel for reviewing applications with:
- Search and filter capabilities
- Details sheet with applicant info
- Approve/Reject actions with feedback

---

## Tests

### E2E Creator Tests
**File:** `tests/e2e/creator-subscription.spec.ts`

Tests:
- Billing page rendering
- Checkout API responses
- Plan validation
- Status endpoint data
- Become creator redirect
- Rate limiting

### E2E Brand Application Tests
**File:** `tests/e2e/brand-application.spec.ts`

Tests:
- Application submission
- Role changes
- IDOR protection
- Admin approval flow

### Billing API Tests
**Files:**
- `src/app/api/billing/checkout/route.test.ts`
- `src/app/api/billing/verify/route.test.ts`

Test utilities:
- `seedCreatorApplication()` - Helper to seed test data
- `seedBrandApplication()` - Helper to seed test data

---

## Environment Variables Reference

### Billing Configuration
```bash
# Razorpay API
RAZORPAY_KEY_ID=your_key_id
RAZORPAY_KEY_SECRET=your_key_secret

# Plan IDs (created in Razorpay dashboard)
RAZORPAY_PLAN_SILVER_MONTHLY=plan_monthly_id
RAZORPAY_PLAN_SILVER_ANNUAL=plan_annual_id
RAZORPAY_PLAN_GOLD_MONTHLY=plan_monthly_id
RAZORPAY_PLAN_GOLD_ANNUAL=plan_annual_id

# Subscription Links (fallback)
RAZORPAY_LINK_PRO=https://subscription.link
RAZORPAY_LINK_GOLD=https://subscription.link

# Intro Offers
RAZORPAY_OFFER_SILVER_INTRO=offer_id
RAZORPAY_OFFER_GOLD_INTRO=offer_id

# Update Link (for dunning)
RAZORPAY_UPDATE_LINK=https://update.link

# Support
SUPPORT_EMAIL=support@getnayi.com
```

---

## Flow Diagram

```
User becomes creator:
1. User visits /become-creator → redirects to /settings/billing?intent=creator
2. BillingClient shows plan selection
3. User selects plan → clicks Start button
4. POST /api/billing/checkout creates Razorpay subscription
5. User completes payment via Razorpay modal
6. POST /api/billing/verify confirms payment (or webhook fires)
7. User redirected to /creator/workspace

Admin approval:
1. User submits creator application via POST /api/creator/application
2. Application appears in Admin panel (GET /api/applications)
3. Admin reviews → POST /api/applications/[kind]/[id] with APPROVE
4. RPC `approve_creator_application` sets role=CREATOR
5. Creator can now upload to /creator/workspace
```

---

## Key Security Concepts

1. **Plan Protection:** Subscription fields protected by trigger `protect_user_plan()`
2. **IDOR Prevention:** All application RPCs enforce `auth.uid()`