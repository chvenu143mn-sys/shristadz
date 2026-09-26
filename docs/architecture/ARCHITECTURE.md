# Getnayi Architecture

## Overview

Getnayi is a video-first social commerce platform built on Next.js 15.5 / React 19, Supabase (auth + Postgres + RPC), Bunny Stream (video upload, transcode, HLS delivery), and deployed on Vercel.

## Stack

- **Frontend**: Next.js 15.5 (App Router) + TypeScript + Tailwind CSS
- **Auth**: Supabase Auth (email/password + Google OAuth)
- **Database**: Supabase Postgres with server-side RPCs
- **Video**: Bunny.net Stream (upload, transcode, HLS delivery)
- **Hosting**: Vercel

## Application Structure

```
/                           — main app (getnayi.com)
├── src/app/(main)/         — public app routes (feed, search, profile, upload)
├── src/app/(auth)/         — auth routes (login, signup, onboarding)
├── src/app/api/            — REST API routes (user-session Supabase client)
├── src/components/         — shared React components
├── src/features/           — feature modules (feed, products, settings, etc.)
├── src/lib/                — supabase clients, session, constants, api helpers
└── src/design-system/      — design tokens (colors, spacing, typography, zIndex)

apps/admin/                 — standalone admin app (admin.getnayi.com)
├── src/app/(panel)/        — admin pages (dashboard, videos, users, moderation)
├── src/app/api/            — admin REST API routes (service-role Supabase client)
└── src/lib/                — admin-specific utilities
```

## Billing Subsystem

### Overview

Getnayi's billing system uses Razorpay Subscriptions for recurring creator subscriptions. The database is the single source of truth for entitlement state.

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Main App (:3000)                            │
│                                                                     │
│  /settings/billing?intent=creator  ──►  /api/billing/checkout     │
│           │                                   │                      │
│           │ (props: plan, status, quota)     │ (server-side:         │
│           │                                 │  idempotency key,     │
│           │                                 │  notes.userId,        │
│           │                                 │  server-side plan)    │
│           ▼                                 ▼                      │
│  ┌──────────────────────┐      POST /v1/subscriptions (Razorpay)   │
│  │   BillingClient      │             │                           │
│  │  (Client Component)  │             │                           │
│  └──────────────────────┘             │                           │
│        │                              │                           │
│        │ (redirect)                   │                           │
│        ▼                              ▼                           │
│  Razorpay Hosted Page ──User pays──► Webhook                        │
│           │                           │                             │
│           │                           │ /api/webhooks/razorpay    │
│           │                           │  • HMAC verify              │
│           │                           │  • Idempotency                │
│           │                           │  • Apply plan event           │
│           │                           ▼                            │
│           │                         apply_plan_event()             │
│           │                    (User.planRef updated)             │
│           │                           │                            │
│           │                           ▼                            │
│           │                      GET /api/billing/status          │
│           │                           │                            │
│           │                      ←── 200 OK ←——                  │
│           │                           │                            │
│           │                  (UI updates to Active)                │
│           │                           │                            │
│           ▼                           ▼                            │
│  Razorpay redirects back ──►  /settings/billing (polls status)    │
└─────────────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Checkout initiation**: User clicks "Upgrade" → `BillingClient` calls `POST /api/billing/checkout` with `{ planId, cycle }` → Server resolves Razorpay plan_id from `razorpayPlanCatalog()` → Creates subscription via Razorpay API → Stores `pendingSubscriptionId` on User row → Returns `checkoutUrl` → Client redirects to Razorpay hosted page
2. **Payment**: User pays on Razorpay's hosted page → Razorpay redirects back to `/settings/billing`
3. **Webhook delivery**: Razorpay sends webhook to `/api/webhooks/razorpay` → HMAC verified → Event type validated → Amount/currency checked against catalog → `applyPlanEvent()` transitions User plan → `pendingSubscriptionId` cleared
4. **Status polling**: Client polls `GET /api/billing/status` → Server reads from database → Returns authoritative status → UI updates

### Key Tables

| Table | Purpose |
|---|---|
| `User` | Core user table with `plan`, `planStatus`, `planRef`, `pendingSubscriptionId`, `pendingPlanId`, `pendingSinceAt` |
| `PlanEvent` | Append-only audit trail of all plan transitions |
| `webhook_events` | Deduplication for incoming webhooks (unique index on `event_id`) |

### Key Functions

| Function | Location | Purpose |
|---|---|---|
| `razorpayPlanCatalog()` | `src/lib/subscriptions.ts` | Server-side allowlist of purchasable plans |
| `resolveRazorpayPlan()` | `src/lib/razorpay.ts` | Resolves planId + cycle to Razorpay plan config |
| `applyPlanEvent()` | SQL function | Validated, audited state transition |
| `getUserSubscriptionStatus()` | `src/lib/razorpay.ts` | Reads User row directly for authorization |
| `clearPendingSubscription()` | `src/lib/razorpay.ts` | Clears pending columns after activation |

### API Endpoints

| Endpoint | Method | Purpose | Rate Limit |
|---|---|---|---|
| `/api/billing/checkout` | POST | Initiate subscription checkout | 3/min per IP + 3/min per user |
| `/api/billing/cancel` | POST | Cancel subscription | 5/hour per user |
| `/api/billing/status` | GET | Get current subscription status | 10/min per IP |
| `/api/billing/plan-change` | POST | Change subscription plan | 3/hour per user |
| `/api/webhooks/razorpay` | POST | Razorpay webhook handler | Not rate-limited (HMAC + idempotency) |

### Security Model

- **Client sends only planId** (enum "PRO" | "ELITE"), never amount or price
- **Server resolves plan** from `razorpayPlanCatalog()` — never trusts client
- **Webhook validates amount** against configured catalog
- **Identity binding**: `find_user_by_plan_ref(subscriptionId)` — planRef is set ONLY by `applyPlanEvent()` on webhook confirmation
- **Pending columns**: Prevent duplicate checkouts; cleared on any applied webhook event for that subscription, when checkout reconciles an already-unpayable subscription, or after 24h stale
- **Entitlements checked server-side**: Every API route calls `getSubscription(user.id)` — browser state never grants access

### Testing

- Unit tests: `tests/unit/billing/` (13 webhook tests, 10 entitlement tests, 11 scope-fix tests)
- E2E tests: `tests/e2e/creator-subscription.spec.ts` (checkout, status, rate limiting, auth)
- Visual regression: `test:visual` must pass after CSS/component changes

### Environment Variables

| Variable | Scope | Purpose |
|---|---|---|
| `RAZORPAY_KEY_ID` | Server | Razorpay API key (test/live) |
| `RAZORPAY_KEY_SECRET` | Server | Razorpay API secret (test/live) |
| `RAZORPAY_WEBHOOK_SECRET` | Server | Webhook signature secret |
| `RAZORPAY_PLAN_PRO_MONTHLY` | Server | Razorpay plan_id for PRO monthly |
| `RAZORPAY_PLAN_PRO_ANNUAL` | Server | Razorpay plan_id for PRO annual |
| `RAZORPAY_PLAN_ELITE_MONTHLY` | Server | Razorpay plan_id for ELITE monthly |
| `RAZORPAY_PLAN_ELITE_ANNUAL` | Server | Razorpay plan_id for ELITE annual |
| `RAZORPAY_LINK_PRO` | Server | Subscription Link fallback for PRO |
| `RAZORPAY_LINK_ELITE` | Server | Subscription Link fallback for ELITE |
