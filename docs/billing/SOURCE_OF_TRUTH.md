# Billing Source of Truth

This document defines the single authoritative source for every billing-related fact,
eliminating duplication and drift. It is the reference for code review: if a claim
about a billing fact cannot be traced to one of these rows, it is a bug.

## The One Rule

> **Each fact has exactly one source of truth. Any other copy will drift.**

## Fact Inventory

| # | Fact | Source of Truth | Enforced By | Client Receives |
|---|---|---|---|---|
| 1 | **user_id** (who is paying) | `auth.users.id` (Supabase) | Session check on every API | Session cookie |
| 2 | **plan** the payment grants | `razorpayPlanCatalog()` — keyed by `RAZORPAY_PLAN_*` env | `configForPlan()` in webhook handler | `planId: "PRO"` (enum, not amount) |
| 3 | **amount** for a plan | `razorpayPlanCatalog()` — `amountPaise` (+ `introAmountPaise` first-cycle price) | Two-value allowlist check in webhook against catalog | Display only (`rupees(9900)`) |
| 4 | **currency** for a plan | `razorpayPlanCatalog()` — `currency` field | Currency check in webhook | `INR` (derived from catalog) |
| 5 | **Razorpay plan_id** (dashboard) | Env: `RAZORPAY_PLAN_PRO_MONTHLY` | Catalog builder reads env | Never sent to client |
| 6 | **Razorpay subscription_id** (`sub_XXX`) | `User."planRef"` (DB column) | `find_user_by_plan_ref()` RPC | Read from DB per-request |
| 7 | **subscription status** | `User."planStatus"` (DB column) | `apply_plan_event()` SQL function | Fetched server-side per request |
| 8 | **plan started at** | `User."planStartedAt"` (DB column) | `apply_plan_event()` | ISO string |
| 9 | **plan renews at** | `User."planRenewsAt"` (DB column) | `apply_plan_event()`, only moves forward | ISO string |
| 10 | **entitlements** (limits) | `src/lib/entitlements.ts` → `PLAN_ENTITLEMENTS` | `entitlementsFor(sub)` checks status | Computed from plan+status |
| 11 | **video quota used** | `UsageCounter` row for (`userId`, `period`, `video_upload`) | `reserve_video_upload()` SQL function | `{ used, limit, remaining }` |
| 12 | **upload gate enabled** | `AppSetting` row `creator_approval_required` | `creatorApprovalRequired()` | Boolean |
| 13 | **creator role** | `User.role` (DB column) | `isApprovedCreator()` RPC | Read from DB |
| 14 | **webhook dedupe** | `webhook_events` (`source`, `provider_event_id`) | `claimProviderEvent()` — unique index | No |
| 15 | **billing config (marketing)** | `AppSetting` row `pricing_config` | `getPricingConfig()` | `PricingConfig` props |
| 16 | **plan transition history** | `PlanEvent` (append-only table) | `apply_plan_event()` | Summary only |
| 17 | **current pricing link** | Env: `RAZORPAY_LINK_PRO` / `RAZORPAY_LINK_ELITE` | `page.tsx` reads env, not client | URL string |

## What the Browser Can Never Decide

These facts are **never** accepted from client input:

```
plan · planStatus · subscriptionId · amount · currency · quota · 
role · admin · planStartedAt · planRenewsAt · billingPeriod
```

The browser may *display* all of these — but only after fetching them from a
server endpoint that derives them from the sources above.

## Identity Binding (Critical)

The Razorpay webhook payload contains `subscription.notes.userId`. This is the
getnayi user id we put there at checkout time. However:

> **`notes.userId` is a fallback, never the primary binding.**

The primary resolution path is:

1. `subscription.id` (the `sub_XXX` id) → `find_user_by_plan_ref(subId)`
2. If that fails → `subscription.notes.userId` (fallback, logged)
3. If neither → `unresolved: true`, no activation

This means an attacker who can forge a webhook (impossible due to HMAC, but
defense-in-depth) cannot attach a subscription to another user's account by
tampering with `notes`.

## Plan Resolution (Critical)

The plan is derived from `subscription.plan_id` via `configForPlan()`:

```ts
// IN subscription.ts — server-only
function configForPlan(razorpayPlanId: string): RazorpayPlanConfig | null {
  return razorpayPlanCatalog()[razorpayPlanId] ?? null;
}

// IN webhook handler
const config = configForPlan(subscription.plan_id);
if (!config) return { kind: "reject", reason: `unconfigured plan ${planId}` };
```

This means:
- The client never sends a plan id or amount
- The server looks up the plan from the Razorpay dashboard config
- An unknown plan id is **rejected and recorded** — never activated

## Amount Validation (Critical)

When a `payment` object is present in the webhook payload, its `amount` and
`currency` are checked against the catalog:

```ts
const acceptedAmounts = [config.amountPaise, config.introAmountPaise].filter(
  (v): v is number => typeof v === "number"
);
if (amount === null || !acceptedAmounts.includes(amount) || currency !== config.currency) {
  // record + log, refuse to activate
  return { ok: true, rejected: "amount_mismatch" };
}
```

`acceptedAmounts` holds the standard price and, when configured, the introductory
first-cycle price. Both are read from the catalog.

This catches:
- Tampered payment amounts
- Currency mismatches
- Partial payments against a different plan

## Plan Ref Storage

`planRef` is set to the Razorpay `subscription.id` **only inside
`apply_plan_event()`**, triggered by the `subscription.activated` webhook
event (or an admin grant). It is never set on the client.

This means:
- A user cannot fake a `planRef` by tampering with the DOM
- The subscription id cannot be spoofed via the return URL
- The only way `planRef` is written is through a verified state transition