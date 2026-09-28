# Subscriptions v2 — implementation plan

Date: 2026-09-27
Spec (approved): `docs/superpowers/specs/2026-09-27-subscriptions-v2-design.md` (commits `20fb06d`, `d9381e9`, `60df1fc`)
Scope: main app + admin app + 1 hand-authored DB migration + `.env*` files. No commits of implementation code without explicit instruction (spec §11).

## Architecture (from spec — do not redesign)

- Razorpay catalog recreated: Silver (internal `PRO`, ₹399/mo, ₹3,990/yr), new `GOLD` (₹799/mo, ₹7,990/yr), `ELITE` invite-only (no Razorpay object, never self-serve).
- Intro offers (dashboard objects, already created): Silver first month ₹99 (`offer_TguzjS57EGXLhi`), Gold first month ₹399 (`offer_TgvEQ0YnK1YqBe`) — attached server-side on **monthly** checkout only; the annual price already embeds 2 months free and a discounted annual charge would fail amount validation.
- Checkout: in-app Razorpay Standard Checkout modal (checkout.js) with hosted-page fallback; new `POST /api/billing/verify` (HMAC over `payment_id|subscription_id` with `RAZORPAY_KEY_SECRET` + server re-fetch + audited `applyPlanEvent`). Webhook stays the primary path for renewals/failures and for activation when the browser never returns; both funnel through `apply_plan_event` (idempotent by design).
- Entitlement ladder: FREE 4 / Silver 20 / Gold 60 / Elite 100.

## Verified facts (already researched — do not re-derive)

- DB constraint names on `"User"` (read from `pg_constraint` today): **`user_plan_check`** (lowercase — created unquoted) and **`User_pendingPlanId_check`** (mixed case — auto-named). Definitions currently: `plan = ANY (ARRAY['FREE','PRO','ELITE'])` and `"pendingPlanId" IS NULL OR "pendingPlanId" = ANY (ARRAY['FREE','PRO','ELITE'])`.
- No stored `AppSetting` row for `pricing_config` (`pricing_row: []`) → new code defaults apply cleanly; no admin reset needed (spec Risk C closed).
- Plan counts baseline: **29 FREE, 0 PRO, 0 ELITE** (no paid subscribers anywhere → spec Risk A closed; no legacy plan aliases needed, and `RAZORPAY_KEY_ID` in Production is TEST mode per user).
- Webhook (test mode) verified: `https://getnayi.com/api/webhooks/razorpay`, Enabled, exactly the 8 spec events, secret untouched (webhook id `TgePfmzwIllZF9`). Live-mode webhook missing → post-deploy item, out of this plan.
- Already in `.env.local`: `RAZORPAY_PLAN_SILVER_MONTHLY=plan_TguZyc8i5f7rtL`, `RAZORPAY_PLAN_SILVER_ANNUAL=plan_TguZzDlFM0JBvX`, `RAZORPAY_PLAN_GOLD_MONTHLY=plan_TguZzlRTFCjt2X`, `RAZORPAY_PLAN_GOLD_ANNUAL=plan_Tgua0GAwRHFaIQ`, `RAZORPAY_OFFER_SILVER_INTRO=offer_TguzjS57EGXLhi`, `RAZORPAY_OFFER_GOLD_INTRO=offer_TgvEQ0YnK1YqBe`. Stale `RAZORPAY_PLAN_PRO_MONTHLY` + `RAZORPAY_OFFER_PRO_INTRO` still present → remove in Task 13.
- Visual suite (`visual/auth-pages.visual.spec.ts`) covers only `/login` and `/signup` → billing-page content changes cannot diff baselines. `test:visual:update` is forbidden; expected result is zero updated snapshots.
- `apply_plan_event` (migration `202609160003`): ACTIVE→ACTIVE re-application is allowed (no transition error) but **re-arms `planRenewsAt` +30 days** → verify route must skip `applyPlanEvent` when the webhook already bound this subscription (`findUserByPlanRef` hit).
- Test runner is vitest (`npm run test` = `vitest run`). Webhook route test mocks `configForPlan` → unaffected by catalog env rename (confirm by running it).
- `getCurrentUser()` returns `{ email: string, name: string | null, username: string, ... }` → modal prefill source.

## File structure

| File | Change |
|---|---|
| `supabase/migrations/2026-09-27-0001-subscriptions-v2-gold-plan.sql` | NEW — widen both CHECKs with `GOLD` |
| `src/lib/entitlements/types.ts` | `PlanId` + GOLD, entitlements GOLD=60, ELITE 1000→100, `isPlanId` |
| `src/lib/entitlements.test.ts` | GOLD/Elite-100 assertions (TDD first) |
| `src/lib/plan-presentation.ts` | names, `STANDARD_PRICE_PAISE` +GOLD, `INTRO_OFFERS`, `LAUNCH_PRICE_PAISE` doc |
| `src/lib/plan-presentation.test.ts` | NEW — names/prices/intro/annual math |
| `src/lib/subscriptions.ts` | catalog: 4 new env entries, drop ELITE/old names, import `INTRO_OFFERS`, drop `LAUNCH_PRICE_PAISE` re-export |
| `src/lib/pricing-config.ts` | 4-card defaults, Creator Silver copy, yearly defaults, drop `LAUNCH_PRICE_PAISE` import |
| `src/lib/rate-limit.ts` | add `BILLING_VERIFY` |
| `src/app/api/billing/checkout/route.ts` | `getPlanOfferId(planId, cycle)` monthly-only + new env names, GOLD link fallback, response `keyId` |
| `src/app/api/billing/verify/route.ts` | NEW — modal verification |
| `src/app/api/billing/plan-change/route.ts` | comment only (`"PRO" | "ELITE"` → include GOLD) |
| `src/app/(main)/settings/billing/page.tsx` | `PLAN_ORDER` +GOLD, `purchasable`/`introHints`/`prefill` props, links only for dunning |
| `src/app/(main)/settings/billing/BillingClient.tsx` | props swap, `PLAN_RANK`/`TIER_FOR`, sellable-flags, intro hints, Elite mailto, modal checkout, copy renames, CreatorApplication plan-aware |
| `src/app/(main)/creator/workspace/CreatorWorkspaceClient.tsx` | copy: "Creator Pro plan" → "Creator Silver plan" |
| `src/app/api/creator/videos/[id]/analytics/route.ts` (+ its test, if it asserts the string) | error copy rename |
| `apps/admin/src/app/(panel)/pricing/page.tsx` | local `PlanId` +GOLD, option labels, `EMPTY.ctaLabel` |
| `apps/admin/src/app/(panel)/users/page.tsx` | plan array +GOLD |
| `apps/admin/src/app/api/users/route.ts` | `PLANS` set +GOLD |
| `.env.example` | rewritten Razorpay block (new names, GOLD, optional links) |
| `.env.local` (gitignored) | remove `RAZORPAY_PLAN_PRO_MONTHLY`, `RAZORPAY_OFFER_PRO_INTRO` |

Every `Record<PlanId, …>` site that typecheck will force: `types.ts:28`, `plan-presentation.ts:17/34/40`, `billing/page.tsx:19`, `BillingClient.tsx:50/63` — all handled below.

## Global constraints

- **No implementation commits** without explicit user instruction (spec §11). Run gates; report; ask.
- **Never** `test:visual:update`. Expected: `test:visual` passes with zero updated snapshots.
- No new CSS, no new class names beyond reusing existing `st-priceTierHint` / `st-priceTierCta` / `st-priceTierNote` — billing content changes are text-only inside existing classes.
- No raw hex, no new illustrations; tokens only (accent `#FF6A00` appears only via the existing theme var in the modal `theme.color`, which the spec fixes at `#FF6A00`).
- Server catalog is the only source of prices; never trust client amounts.
- No secrets in tracked files; `.env.local` stays gitignored.
- Before writing any UI code, state the Design Read one-liner (AGENTS.md rule).
- Razorpay dashboard mutations: none in this plan (all objects exist). Test mode must stay ON if the dashboard is opened; ask user before any login screen.
- Full gate at the end: `typecheck` + `lint` + `verify:css` + `verify:illustrations` + `verify:tokens` + `test` + `test:visual` + temp-copy `build` + `apps/admin` typecheck/lint.

---

## Task 1 — DB migration (first: everything else typechecks against GOLD)

Create `supabase/migrations/2026-09-27-0001-subscriptions-v2-gold-plan.sql`:

```sql
-- Subscriptions v2: allow plan id 'GOLD' (Creator Gold).
-- Constraint names verified from pg_constraint on 2026-09-27:
--   user_plan_check          (migration 202609160002 added it unquoted -> folded lowercase)
--   User_pendingPlanId_check (auto-named from case-preserved identifiers, 2026-09-23)
-- Existing rows are all 'FREE', so widening is non-destructive.

alter table public."User" drop constraint if exists user_plan_check;
alter table public."User" add constraint user_plan_check
  check (plan = any (array['FREE','PRO','GOLD','ELITE']));

alter table public."User" drop constraint if exists "User_pendingPlanId_check";
alter table public."User" add constraint "User_pendingPlanId_check"
  check ("pendingPlanId" is null
         or "pendingPlanId" = any (array['FREE','PRO','GOLD','ELITE']));

-- Rollback:
--   drop constraint user_plan_check / "User_pendingPlanId_check" and re-add
--   with the old 3-value arrays.
```

Apply via MCP `supabase.apply_migration` (name `subscriptions_v2_add_gold_plan`) — hand-authored SQL only, never schema-sync tooling.

Verify (MCP `execute_sql`):

```sql
select conname, pg_get_constraintdef(oid) as def
from pg_constraint
where conrelid = '"User"'::regclass and contype = 'c'
  and conname in ('user_plan_check', 'User_pendingPlanId_check');
```

Expected: both present, both arrays contain `'GOLD'`.

## Task 2 — Entitlements (TDD)

1. Edit `src/lib/entitlements.test.ts` FIRST — it must fail:
   - in `plan configuration`: add `expect(planEntitlements("GOLD").videoLimit).toBe(60);` and `expect(planEntitlements("ELITE").videoLimit).toBe(100);`
   - in `accepts only real plan ids`: add `expect(isPlanId("GOLD")).toBe(true);`
2. Run `npx vitest run src/lib/entitlements.test.ts` → confirm the new assertions fail.
3. Implement in `src/lib/entitlements/types.ts`:
   - `export type PlanId = "FREE" | "PRO" | "GOLD" | "ELITE";`
   - `PlanEntitlements` gains (feature parity with PRO, 60 uploads):
     ```ts
     GOLD: {
       videoLimit: 60,
       analytics: true,
       maxResolution: "1080p",
       priorityModeration: true,
       verifiedBadge: true,
     },
     ```
   - `ELITE.videoLimit: 1000` → `100` (rest unchanged).
   - `isPlanId`: `return value === "FREE" || value === "PRO" || value === "GOLD" || value === "ELITE";`
4. Run `npx vitest run src/lib/entitlements.test.ts` → green.

## Task 3 — plan-presentation (TDD)

1. Create `src/lib/plan-presentation.test.ts` FIRST (fails to import nothing yet — assertions fail):

   ```ts
   import { describe, it, expect } from "vitest";
   import {
     INTRO_OFFERS, LAUNCH_PRICE_PAISE, STANDARD_PRICE_PAISE,
     annualPerMonth, annualSavingPercent, planDisplayName, rupees,
   } from "./plan-presentation";

   describe("plan presentation (subscriptions v2)", () => {
     it("uses the Silver/Gold display names", () => {
       expect(planDisplayName("PRO")).toBe("Creator Silver");
       expect(planDisplayName("GOLD")).toBe("Creator Gold");
       expect(planDisplayName("ELITE")).toBe("Elite");
     });

     it("carries the standard monthly prices in paise", () => {
       expect(STANDARD_PRICE_PAISE.FREE).toBe(0);
       expect(STANDARD_PRICE_PAISE.PRO).toBe(39900);
       expect(STANDARD_PRICE_PAISE.GOLD).toBe(79900);
       expect(STANDARD_PRICE_PAISE.ELITE).toBeNull();
     });

     it("exposes honest first-cycle intro data", () => {
       expect(LAUNCH_PRICE_PAISE).toBe(9900);
       expect(INTRO_OFFERS.PRO).toEqual({ firstPaise: 9900, thenPaise: 39900 });
       expect(INTRO_OFFERS.GOLD).toEqual({ firstPaise: 39900, thenPaise: 79900 });
       expect(INTRO_OFFERS.ELITE).toBeUndefined();
     });

     it("derives the two-months-free annual math", () => {
       expect(annualSavingPercent(39900, 399000)).toBe(17);
       expect(annualSavingPercent(79900, 799000)).toBe(17);
       expect(annualSavingPercent(39900, 478800)).toBeNull(); // full price never claims a saving
       expect(annualPerMonth(399000)).toBe(35000);
       expect(rupees(39900)).toBe("₹399");
       expect(rupees(799000)).toBe("₹7,990");
     });
   });
   ```

2. Run it → fails (INTRO_OFFERS missing, names wrong).
3. Implement in `src/lib/plan-presentation.ts`:
   - `STANDARD_PRICE_PAISE` = `{ FREE: 0, PRO: 39900, GOLD: 79900, ELITE: null }`.
   - `PLAN_NAMES` = `{ FREE: "Free", PRO: "Creator Silver", GOLD: "Creator Gold", ELITE: "Elite" }`.
   - `PLAN_CADENCE` = add `GOLD: "per month"`.
   - Keep `LAUNCH_PRICE_PAISE = 9900`; update its doc comment to: "Silver first-cycle intro price (offer-gated). The catalog validates the discounted first charge against it; presentation never displays it as the plan price."
   - Add:
     ```ts
     /**
      * Honest intro-offer data: what the FIRST cycle costs and what it renews
      * at. The server only passes a hint down when the matching offer env var
      * is set; the catalog validates charges against the same first amounts.
      */
     export const INTRO_OFFERS: Partial<Record<PlanId, { firstPaise: number; thenPaise: number }>> = {
       PRO: { firstPaise: LAUNCH_PRICE_PAISE, thenPaise: 39900 },
       GOLD: { firstPaise: 39900, thenPaise: 79900 },
     };
     ```
   - `toPlanOffer`/`featuresFor` untouched (they are entitlement-derived; GOLD flows automatically).
4. Run both new + existing test file → green.

## Task 4 — server catalog (`src/lib/subscriptions.ts`)

- Replace the import/re-export of `LAUNCH_PRICE_PAISE` with `import { INTRO_OFFERS } from "@/lib/plan-presentation";` (remove the `export { LAUNCH_PRICE_PAISE };` line — its only consumer was `pricing-config.ts`, changed in Task 5).
- Replace `razorpayPlanCatalog()` body:

  ```ts
  export function razorpayPlanCatalog(): Record<string, RazorpayPlanConfig> {
    const catalog: Record<string, RazorpayPlanConfig> = {};

    const silver = process.env.RAZORPAY_PLAN_SILVER_MONTHLY;
    if (silver)
      catalog[silver] = {
        plan: "PRO",
        amountPaise: 39900,
        introAmountPaise: INTRO_OFFERS.PRO?.firstPaise,
        currency: "INR",
        cycle: "monthly",
      };

    const silverAnnual = process.env.RAZORPAY_PLAN_SILVER_ANNUAL;
    if (silverAnnual)
      catalog[silverAnnual] = { plan: "PRO", amountPaise: 399000, currency: "INR", cycle: "annual" };

    const gold = process.env.RAZORPAY_PLAN_GOLD_MONTHLY;
    if (gold)
      catalog[gold] = {
        plan: "GOLD",
        amountPaise: 79900,
        introAmountPaise: INTRO_OFFERS.GOLD?.firstPaise,
        currency: "INR",
        cycle: "monthly",
      };

    const goldAnnual = process.env.RAZORPAY_PLAN_GOLD_ANNUAL;
    if (goldAnnual)
      catalog[goldAnnual] = { plan: "GOLD", amountPaise: 799000, currency: "INR", cycle: "annual" };

    return catalog;
  }
  ```

  Notes: old `RAZORPAY_PLAN_PRO_*`/`RAZORPAY_PLAN_ELITE_*` entries are deleted (Risk A closed — verified zero paid rows and test-mode keys). `introAmountPaise: undefined` is fine (`?` in the type; webhook filters non-numbers). Annual has NO intro amount (fixes the old 39900-paise annual bug: webhook would have rejected a real ₹3,990 debit).
- Run `npx vitest run src/app/api/webhooks/razorpay/route.test.ts src/lib/entitlements.test.ts src/lib/plan-presentation.test.ts` → green (webhook test mocks `configForPlan`).

## Task 5 — pricing defaults (`src/lib/pricing-config.ts`)

- Drop `import { LAUNCH_PRICE_PAISE } from "@/lib/subscriptions";` (line 3).
- `DEFAULT_PRICING_CONFIG`:
  - `subhead`: `"Creator Silver gives you 20 uploads a month, the analytics that show which videos actually drive store clicks, and priority review — at the launch price."`
  - `ctaLabel: "Start Creator Silver"`
  - `targetPlan: "PRO"` (unchanged), `ctaReassurance`, `defaultCycle`, `annualNote` unchanged.
  - `plans` becomes four entries:
    ```ts
    { id: "FREE", name: "Free", pricePaise: 0, wasPricePaise: null, cadence: "forever",
      summary: "For finding out whether people buy through your videos.", badge: null, visible: true },
    { id: "PRO", name: "Creator Silver", pricePaise: 39900, wasPricePaise: null,
      annualPricePaise: 399000, annualWasPricePaise: 478800, cadence: "per month",
      summary: "For creators who publish on a schedule and watch what converts.",
      badge: "Recommended", visible: true },
    { id: "GOLD", name: "Creator Gold", pricePaise: 79900, wasPricePaise: null,
      annualPricePaise: 799000, annualWasPricePaise: 958800, cadence: "per month",
      summary: "For creators who publish daily and decide from the numbers.",
      badge: null, visible: true },
    { id: "ELITE", name: "Elite", pricePaise: null, wasPricePaise: null, cadence: "by invitation",
      summary: "For established creators working directly with brands.",
      badge: null, visible: true },
    ```
  - Displayed monthly price is now the honest ₹399/₹799 base (was ₹99 `LAUNCH_PRICE_PAISE`); the intro shows as a hint (Task 10). `wasPricePaise: null` → no misleading strikethrough; annual anchors (`annualWasPricePaise`) give the save label.
- No stored `pricing_config` row exists (verified) → nothing to reset.

## Task 6 — checkout route (`src/app/api/billing/checkout/route.ts`)

- `getSubscriptionLink`: add `case "GOLD": return process.env.RAZORPAY_LINK_GOLD ?? null;` (legacy fallback only).
- Replace `getPlanOfferId`:

  ```ts
  /**
   * Optional first-cycle discount offer for a plan. Subscription offers can
   * only be created from the dashboard (POST /v1/offers → 405), so this is
   * configuration only. Intro offers are MONTHLY-only: the annual price
   * already embeds two months free, and a discounted annual charge would fail
   * catalog amount validation in the webhook/verify paths.
   */
  function getPlanOfferId(planId: PlanId, cycle: BillingCycle): string | null {
    if (cycle !== "monthly") return null;
    switch (planId) {
      case "PRO":
        return process.env.RAZORPAY_OFFER_SILVER_INTRO ?? null;
      case "GOLD":
        return process.env.RAZORPAY_OFFER_GOLD_INTRO ?? null;
      default:
        return null;
    }
  }
  ```

- Call site inside `createRazorpaySubscription`: `const offerId = getPlanOfferId(planId, cycle);`.
- Success response (POST, line ~279) gains `keyId` only when a real API subscription was created (modal needs the pair):

  ```ts
  return NextResponse.json({
    checkoutUrl,
    ...(subscriptionId ? { subscriptionId, keyId: razorpayKey } : {}),
    pendingPlanId: planId,
  });
  ```

  (`razorpayKey` is already in scope; on the link-fallback path `subscriptionId` stays undefined → client redirects, per spec §6 step 4.)

## Task 7 — rate limit

`src/lib/rate-limit.ts`, next to the other billing keys:

```ts
export const BILLING_VERIFY = { limit: 5, windowMs: 60_000 } as const;
```

## Task 8 — NEW `src/app/api/billing/verify/route.ts`

Full file (mirrors webhook-route conventions: raw-body HMAC, constant-time compare, fail-closed, audit log):

```ts
import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_VERIFY } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { applyPlanEvent, configForPlan, findUserByPlanRef } from "@/lib/subscriptions";
import { getUserSubscriptionStatus } from "@/lib/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Constant-time hex compare so a bad signature cannot be timed out. */
function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

/**
 * Confirm an in-app Razorpay checkout modal payment.
 *
 * SECURITY: the client sends only what checkout.js returned
 * (`payment_id|subscription_id` HMAC proves Razorpay produced it for this
 * pair), then we re-fetch the subscription server-side and re-derive plan,
 * amounts and ownership from OUR catalog and session — never from the body.
 * The webhook remains the primary path; both funnel through
 * apply_plan_event(), so applying twice is a no-op (and we skip the apply
 * entirely when the webhook already bound this subscription, because
 * re-applying ACTIVE would re-arm planRenewsAt).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } },
      { status: 401 }
    );
  }

  const rateCheck = await rateLimit({
    key: `billing-verify:user:${user.id}`,
    ...BILLING_VERIFY,
  });
  if (!rateCheck.ok) {
    return rateLimitedResponse(rateCheck.retryAfterMs ?? 60_000, "Too many attempts");
  }

  const secret = process.env.RAZORPAY_KEY_SECRET;
  const keyId = process.env.RAZORPAY_KEY_ID;
  if (!secret || !keyId) {
    // Fail closed: without the key secret we cannot authenticate anything.
    return NextResponse.json({ error: "Payments not configured" }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const paymentId = typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id : "";
  const subscriptionId =
    typeof body.razorpay_subscription_id === "string" ? body.razorpay_subscription_id : "";
  const signature = typeof body.razorpay_signature === "string" ? body.razorpay_signature : "";

  if (!paymentId || !subscriptionId || !signature) {
    return NextResponse.json(
      { error: { code: "INVALID_PAYLOAD", message: "Missing payment confirmation fields" } },
      { status: 400 }
    );
  }

  const expected = createHmac("sha256", secret)
    .update(`${paymentId}|${subscriptionId}`, "utf8")
    .digest("hex");
  if (!safeEqualHex(signature, expected)) {
    await logSecurityEvent("webhook_signature_invalid", "main", "razorpay", {
      reason: "verify_signature_invalid",
      userId: user.id,
    }).catch(() => {});
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  // Server-side re-fetch: the client's word for the subscription state is
  // never trusted, only the signature over the ids.
  const auth = Buffer.from(`${keyId}:${secret}`).toString("base64");
  let sub: Record<string, unknown>;
  try {
    const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${subscriptionId}`, {
      headers: { Authorization: `Basic ${auth}` },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: { code: "SUBSCRIPTION_NOT_FOUND", message: "Subscription not found" } },
        { status: 400 }
      );
    }
    sub = (await res.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "UPSTREAM_ERROR", message: "Could not confirm payment" } },
      { status: 502 }
    );
  }

  const subStatus = typeof sub.status === "string" ? sub.status : "";
  if (subStatus !== "authenticated" && subStatus !== "active") {
    return NextResponse.json(
      { error: { code: "NOT_CONFIRMED", message: "Subscription is not confirmed yet" } },
      { status: 400 }
    );
  }

  const planId = typeof sub.plan_id === "string" ? sub.plan_id : null;
  const config = planId ? configForPlan(planId) : null;
  if (!config) {
    await logSecurityEvent("plan_transition_rejected", "main", "razorpay", {
      reason: `unconfigured plan ${planId ?? "?"}`,
      source: "verify",
    }).catch(() => {});
    return NextResponse.json(
      { error: { code: "INVALID_PLAN", message: "Unknown plan" } },
      { status: 400 }
    );
  }

  // Ownership: this session must be the subscriber. Any ONE of the three
  // bindings is sufficient; all three are server-verified.
  const dbStatus = await getUserSubscriptionStatus(user.id);
  const pendingMatch = dbStatus.pendingSubscriptionId === subscriptionId;
  const notes = (sub.notes ?? {}) as Record<string, unknown>;
  const notesMatch = notes.getnayi_user_id === user.id;
  const byRef = await findUserByPlanRef(subscriptionId);
  if (byRef && byRef.userId !== user.id) {
    // A valid signature for someone else's subscription must never activate
    // this session.
    return NextResponse.json({ error: "Not your subscription" }, { status: 403 });
  }
  if (!pendingMatch && !notesMatch && !byRef) {
    await logSecurityEvent("webhook_signature_invalid", "main", "razorpay", {
      reason: "verify_owner_mismatch",
      userId: user.id,
      subscriptionId,
    }).catch(() => {});
    return NextResponse.json({ error: "Not your subscription" }, { status: 403 });
  }

  let activated = true;
  if (!byRef) {
    // Webhook has not bound this subscription yet — apply the same audited
    // transition it would. If it races and fails, the webhook (primary path)
    // still activates; we report `activated: false` honestly.
    try {
      await applyPlanEvent({
        userId: user.id,
        event: "ACTIVATED",
        toPlan: config.plan,
        toStatus: "ACTIVE",
        reason: "checkout_modal",
        actor: "verify",
        providerRef: subscriptionId,
        meta: { razorpayPaymentId: paymentId },
      });
    } catch (err) {
      activated = false;
      const message = err instanceof Error ? err.message : "unknown error";
      await logSecurityEvent("subscription_activated", "main", "razorpay", {
        reason: "verify_apply_failed",
        userId: user.id,
        detail: message,
      }).catch(() => {});
    }
  }

  if (activated) {
    // Same equality guard as the webhook: only clear OUR pending row.
    const admin = createAdminClient();
    await admin
      .from("User")
      .update({ pendingSubscriptionId: null, pendingPlanId: null, pendingSinceAt: null })
      .eq("id", user.id)
      .eq("pendingSubscriptionId", subscriptionId);
  }

  return NextResponse.json({ ok: true, activated, subscriptionStatus: subStatus });
}
```

Notes for the implementer:
- `logSecurityEvent(type, scope, key, detail)` (verified in `src/lib/security-log.ts`): `type` is a closed union — the three names used above (`webhook_signature_invalid`, `plan_transition_rejected`, `subscription_activated`) are all valid members; `scope: "main"`; `key` is a dedup key (`"razorpay"` or the user id — both patterns already exist in the webhook/checkout routes).
- `ipKey` import is unused if you rate-limit per user only — drop it (lint).
- Run `npm run typecheck` after this task.

## Task 9 — `settings/billing/page.tsx`

- `PLAN_ORDER`: `["FREE", "PRO", "GOLD", "ELITE"]`.
- Add imports: `resolveRazorpayPlan` is already imported; add `INTRO_OFFERS` to the `@/lib/plan-presentation` import.
- After `plans` build, derive purchase gating + hints + prefill (server-only):

  ```ts
  // Purchase gating comes from the server catalog — links no longer decide
  // what is sellable. ELITE is invite-only: never self-serve.
  const purchasable = {
    FREE: { monthly: false, annual: false },
    PRO: {
      monthly: resolveRazorpayPlan("PRO", "monthly") !== null,
      annual: resolveRazorpayPlan("PRO", "annual") !== null,
    },
    GOLD: {
      monthly: resolveRazorpayPlan("GOLD", "monthly") !== null,
      annual: resolveRazorpayPlan("GOLD", "annual") !== null,
    },
    ELITE: { monthly: false, annual: false },
  } satisfies Record<PlanId, { monthly: boolean; annual: boolean }>;

  const introHints = {
    FREE: null,
    PRO: process.env.RAZORPAY_OFFER_SILVER_INTRO ? (INTRO_OFFERS.PRO ?? null) : null,
    GOLD: process.env.RAZORPAY_OFFER_GOLD_INTRO ? (INTRO_OFFERS.GOLD ?? null) : null,
    ELITE: null,
  } satisfies Record<PlanId, { firstPaise: number; thenPaise: number } | null>;
  ```

- Keep the local `links`/`annualLinks` objects **only** for the dunning `retryUrl` fallback (`links.PRO`); they are no longer passed to the client.
- Props to `BillingClient` become: remove `links`, `annualLinks`; add `purchasable`, `introHints`, and `prefill={{ name: user.name, email: user.email }}`.
- `dunning.retryUrl` unchanged (`process.env.RAZORPAY_UPDATE_LINK ?? links.PRO`).

## Task 10 — `BillingClient.tsx`

Design Read: *billing & pricing surface for creators deciding between tiers, with a quiet transactional language, leaning on the existing `st-*` design system (no new CSS).*

Hunk list (exact intent; use `edit` with unique context):

1. **Imports**: drop `LAUNCH_PRICE_PAISE`, add `STANDARD_PRICE_PAISE` to the `@/lib/plan-presentation` import.
2. **Props**:
   ```ts
   links: { PRO: string | null; ELITE: string | null };        // DELETE
   annualLinks: { PRO: string | null; ELITE: string | null };  // DELETE
   purchasable: Record<PlanId, { monthly: boolean; annual: boolean }>;
   introHints: Record<PlanId, { firstPaise: number; thenPaise: number } | null>;
   prefill: { name: string | null; email: string };
   ```
3. `PLAN_RANK` → `{ FREE: 0, PRO: 1, GOLD: 2, ELITE: 3 }`.
4. `TIER_FOR` adds `GOLD: "For creators who publish daily and decide from the numbers."`
5. Module scope (above the component): the cached checkout.js loader:
   ```ts
   type RazorpayWindow = Window & {
     Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
   };

   let checkoutJsPromise: Promise<void> | null = null;
   function loadCheckoutJs(): Promise<void> {
     if (!checkoutJsPromise) {
       checkoutJsPromise = new Promise((resolve, reject) => {
         const existing = document.querySelector<HTMLScriptElement>("script[data-rzp-checkout]");
         if (existing) {
           existing.addEventListener("load", () => resolve());
           existing.addEventListener("error", () => reject(new Error("checkout.js failed")));
           return;
         }
         const s = document.createElement("script");
         s.src = "https://checkout.razorpay.com/v1/checkout.js";
         s.async = true;
         s.dataset.rzpCheckout = "";
         s.onload = () => resolve();
         s.onerror = () => reject(new Error("checkout.js failed"));
         document.body.appendChild(s);
       });
     }
     return checkoutJsPromise;
   }
   ```
6. **`linkFor` → `sellable`** (replace lines ~584-595):
   ```ts
   /** A cycle is sellable only when the SERVER catalog resolves it. */
   function sellable(cardId: PlanId, c: BillingCycle): boolean {
     if (cardId === "FREE" || cardId === "ELITE") return false;
     return purchasable[cardId]?.[c === "annual" ? "annual" : "monthly"] ?? false;
   }

   const annualSellable = plans.some((p) => p.hasAnnual && sellable(p.id, "annual"));
   const effectiveCycle: BillingCycle = annualSellable && cycle === "annual" ? "annual" : "monthly";
   ```
7. **Hero copy** (lines ~601, ~606): "Creator Pro gives you…" → "Creator Silver gives you…"; "Your Pro features are paused." → "Your paid features are paused."
8. **`handleCheckout`** — full replacement (keeps "Starting…" lit until modal open / redirect begins):

   ```ts
   async function handleCheckout(targetPlan: PlanId) {
     setCheckoutPlan(targetPlan);
     setCheckoutError(null);
     setCheckoutErrorPlan(null);
     try {
       const res = await fetch("/api/billing/checkout", {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify({ planId: targetPlan, cycle: effectiveCycle }),
       });
       const body = await res.json();
       if (!res.ok) {
         setCheckoutError(body?.error?.message ?? "Could not start checkout");
         setCheckoutErrorPlan(targetPlan);
         setCheckoutPlan(null);
         return;
       }

       const subscriptionId = body.subscriptionId as string | undefined;
       const keyId = body.keyId as string | undefined;
       const checkoutUrl = body.checkoutUrl as string;
       const openHostedFallback = () => {
         // Hosted page remains the fallback (script blocked, no subscription
         // id, ctor missing). "Starting…" stays lit until the redirect starts.
         window.location.href = checkoutUrl;
       };

       if (!subscriptionId || !keyId) return openHostedFallback();
       try {
         await loadCheckoutJs();
       } catch {
         return openHostedFallback();
       }
       const RazorpayCtor = (window as RazorpayWindow).Razorpay;
       if (!RazorpayCtor) return openHostedFallback();

       const card = plans.find((p) => p.id === targetPlan);
       const rzp = new RazorpayCtor({
         key: keyId,
         subscription_id: subscriptionId,
         name: "Getnayi",
         description: `${card?.name ?? targetPlan} — ${card?.price} ${card?.cadence ?? ""}`.trim(),
         theme: { color: "#FF6A00" },
         prefill: { name: prefill.name ?? "", email: prefill.email },
         handler: async (response: Record<string, string | undefined>) => {
           const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } = response;
           if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature) {
             return openHostedFallback();
           }
           try {
             const vr = await fetch("/api/billing/verify", {
               method: "POST",
               headers: { "Content-Type": "application/json" },
               body: JSON.stringify({ razorpay_payment_id, razorpay_subscription_id, razorpay_signature }),
             });
             const vj = await vr.json();
             setCheckoutPlan(null);
             if (vr.ok && vj.ok) {
               router.refresh();
               toast(
                 vj.subscriptionStatus === "authenticated"
                   ? "Payment received. Your plan activates once the UPI mandate is approved."
                   : "Payment received — your plan is activating"
               );
             } else {
               // The webhook is still the primary path — never claim failure
               // of money, only of this confirmation attempt.
               toast("Payment received — confirmation is delayed; your plan activates automatically.");
             }
           } catch {
             setCheckoutPlan(null);
             toast("Payment received — confirmation is delayed; your plan activates automatically.");
           }
         },
         modal: {
           ondismiss: () => {
             setCheckoutPlan(null);
             toast("Checkout closed — you have not been charged.");
           },
         },
       });
       rzp.open();
       setCheckoutPlan(null);
     } catch {
       setCheckoutError("Network error. Please try again.");
       setCheckoutErrorPlan(targetPlan);
       setCheckoutPlan(null);
     }
   }
   ```

9. **Grid** (lines ~905-1000):
   - `const annualHref = linkFor(card.id, "annual");` → `const annualAvailable = sellable(card.id, "annual");`
   - `const useAnnual = effectiveCycle === "annual" && annualAvailable && card.hasAnnual;`
   - `const canAct = card.id !== "FREE" && PLAN_RANK[card.id] > PLAN_RANK[plan];` →
     `const canAct = card.id !== "FREE" && card.id !== "ELITE" && PLAN_RANK[card.id] > PLAN_RANK[plan] && sellable(card.id, effectiveCycle);`
   - Intro hint, inserted right after the `{perMonthHint && …}` line:
     ```tsx
     {!showAnnual && !isCurrent && introHints[card.id] && (
       <p className="st-priceTierHint">
         First month {rupees(introHints[card.id]!.firstPaise)} via UPI AutoPay, then{" "}
         {rupees(introHints[card.id]!.thenPaise)}/month
       </p>
     )}
     ```
   - CTA label: `{checkoutPlan === card.id ? "Starting…" : isTarget ? config.ctaLabel : `Start ${card.nameOverride ?? card.name}`}` (removes the now-unreachable `"Request Elite"` fallback; ELITE never reaches this branch).
   - Note branch unchanged (`card.id === "ELITE"` → "By invitation — keep earning to qualify."), and add after the note `<p>` inside the article:
     ```tsx
     {card.id === "ELITE" && !isCurrent && (
       <div className="st-priceTierCta">
         <a
           href="mailto:support@getnayi.com?subject=Elite%20invite%20request"
           className="st-btn st-btn--secondary"
         >
           Request an invite
         </a>
       </div>
     )}
     ```
10. **`CreatorApplication`** (lines ~187-207, ~406-436):
    - `handlePlanSelect`: `if (plan === "PRO")` → `if (plan === "PRO" || plan === "GOLD")`.
    - `planOffers` becomes three entries built from a shared state helper so checks are plan-aware:
      ```ts
      const planState = (id: PlanId) => ({
        applied: subscriptionPlan === id,
        active: subscriptionPlan === id && subscriptionStatus === "ACTIVE",
      });
      ```
      - FREE entry: keep as-is + `...planState("FREE")`.
      - PRO entry: `name: "Creator Silver"`, `price: planState("PRO").active ? "Active" : rupees(STANDARD_PRICE_PAISE.PRO ?? 0)`, features unchanged, `recommended: true`, `...planState("PRO")`.
      - NEW GOLD entry: `id: "GOLD" as PlanId`, `name: "Creator Gold"`, `tagline: "For creators who publish daily"`, `price: planState("GOLD").active ? "Active" : rupees(STANDARD_PRICE_PAISE.GOLD ?? 0)`, features `["60 videos per month", "1080p uploads", "Priority review queue", "Full analytics", "Verified badge"]`, `recommended: false`, `...planState("GOLD")`.
    (Prices here are honest base prices; intro hints live on the main pricing grid only.)
11. Run `npm run typecheck` — `links`/`annualLinks` prop removal will surface any remaining reference.

## Task 11 — copy sweep + plan-change comment

- `src/app/api/billing/plan-change/route.ts`: doc comment `toPlanId: "PRO" | "ELITE"` → `toPlanId: "PRO" | "GOLD" | "ELITE"`. (No logic change: `isPlanId` + `resolveRazorpayPlan` already gate it; there are no direction restrictions in the route — PRO↔GOLD works symmetrically.)
- `src/app/(main)/creator/workspace/CreatorWorkspaceClient.tsx:231`: `"Analytics are available on the Creator Pro plan."` → `"Analytics are available on the Creator Silver plan."`
- `src/app/api/creator/videos/[id]/analytics/route.ts:25`: `"Analytics is a Creator Pro feature"` → `"Analytics requires a paid plan"` — BUT first run `npx vitest run src/app/api/creator/videos/[id]/analytics/route.test.ts`; if it asserts the old string, update the test expectation together with the message.
- `src/lib/pricing-types.ts:50` doc example "Creator Pro" → "Creator Silver" (comment only, optional but keeps docs honest).
- Grep gate: `grep -rn "Creator Pro" src apps/admin` must return only historical/spec docs after this task.

## Task 12 — admin app

- `apps/admin/src/app/(panel)/pricing/page.tsx`:
  - `type PlanId = "FREE" | "PRO" | "GOLD" | "ELITE";`
  - `EMPTY.ctaLabel: "Start Creator Silver"`
  - Select options (~208): `<option value="PRO">Creator Silver</option>`, insert `<option value="GOLD">Creator Gold</option>`, `<option value="ELITE">Elite</option>`.
  - Around line 400: testimonial default `plan: "PRO"` stays valid; check any per-plan default block nearby and add GOLD only if the file enumerates plans (read the section when editing).
- `apps/admin/src/app/(panel)/users/page.tsx:367`: `{["FREE", "PRO", "GOLD", "ELITE"].map((p) => (…))}` (defaults at 47/217 unchanged — FREE↔PRO toggle logic still correct for GOLD rows: a GOLD user toggles to FREE, label renders `Grant GOLD` via `planChoice`).
- `apps/admin/src/app/api/users/route.ts:8`: `const PLANS = new Set(["FREE", "PRO", "GOLD", "ELITE"]);`
- Verify: `cd apps/admin && npm run typecheck && npm run lint`.

## Task 13 — env files

- `.env.local` (gitignored, never committed): delete `RAZORPAY_PLAN_PRO_MONTHLY=…` and `RAZORPAY_OFFER_PRO_INTRO=…` lines. Keep the 6 new vars; leave `RAZORPAY_LINK_*`/`RAZORPAY_UPDATE_LINK` as-is; keep `RAZORPAY_WEBHOOK_SECRET` absent locally (not pullable).
- `.env.example` — replace the subscriptions block (lines 38-85) with the new names and honest docs:
  ```
  # Subscriptions (Razorpay). All server-side only - never NEXT_PUBLIC_.
  # Webhook signing secret from Razorpay Dashboard -> Webhooks. The webhook route
  # returns 503 without it and rejects any request whose HMAC does not match.
  RAZORPAY_WEBHOOK_SECRET=
  # Razorpay plan ids (created in the dashboard, test mode). A plan id absent
  # here is simply not purchasable, and webhooks for it are rejected.
  # Display: SILVER = Creator Silver (INR 399/mo, 3990/yr),
  #          GOLD   = Creator Gold   (INR 799/mo, 7990/yr). Elite is invite-only
  #          (admin-granted) and intentionally has no Razorpay plan.
  RAZORPAY_PLAN_SILVER_MONTHLY=
  RAZORPAY_PLAN_SILVER_ANNUAL=
  RAZORPAY_PLAN_GOLD_MONTHLY=
  RAZORPAY_PLAN_GOLD_ANNUAL=
  # First-cycle intro offers (dashboard-only: POST /v1/offers returns 405).
  # Silver: INR 300 off first monthly cycle (-> INR 99), Gold: INR 400 off
  # (-> INR 399), UPI-only, one redemption per customer. Attached to MONTHLY
  # checkouts only; empty = first cycle at full price.
  RAZORPAY_OFFER_SILVER_INTRO=
  RAZORPAY_OFFER_GOLD_INTRO=
  # Optional legacy/hosted fallbacks (dunning + API-failure redirect only;
  # purchase availability is decided by the plan ids above, not by links).
  RAZORPAY_LINK_PRO=
  RAZORPAY_LINK_GOLD=
  RAZORPAY_LINK_ELITE=
  RAZORPAY_LINK_PRO_ANNUAL=
  RAZORPAY_LINK_ELITE_ANNUAL=
  # Optional: hosted retry/update-payment link for the PAST_DUE panel.
  RAZORPAY_UPDATE_LINK=
  ```
  Keep the existing webhook-creation how-to comment block (events list) if still accurate — it is; trim only the plan-creation steps that reference old names.

## Task 14 — full gate (main app)

Run in order; all must pass, zero visual-baseline updates:

1. `npm run typecheck`
2. `npm run lint`
3. `npm run verify:css`
4. `npm run verify:illustrations`
5. `npm run verify:tokens`
6. `npm run test` (full vitest — includes migrations test, webhook route test, entitlements, plan-presentation)
7. `npm run test:visual` → PASS with no updated snapshots (if a diff appears on /login or /signup it is a regression — fix code, never baselines)
8. Production build in the temp copy (OneDrive `.next` EINVAL workaround, established practice):
   ```powershell
   $src = "C:\Users\venug\OneDrive\Desktop\SHRISTY"
   $dst = "C:\Users\venug\AppData\Local\Temp\opencode\buildcheck"
   # robocopy the repo (exclude node_modules/.next), then npm ci && npm run build in $dst
   ```
   (Mirror `node_modules` by install in temp; do not copy OneDrive `.next`.)
9. `cd apps/admin && npm run typecheck && npm run lint`

## Task 15 — test-mode E2E (browser, dev server :3000)

Preconditions: dev server running (`npm run dev`, background); `.env.local` has key + 6 plan/offer vars; Razorpay test mode ON (ask user if a login screen appears — per standing instruction, prompt with yes/no).

Steps:
1. Open `http://localhost:3000/settings/billing` — needs an account. Sign up a fresh test account if none exists (if email OTP/verification is required, ask the user — their rule: prompt, don't guess credentials).
2. **Catalog display**: 4 cards Free / Creator Silver ₹399 / Creator Gold ₹799 / Elite Invite; monthly/yearly toggle shows ₹3,990 (≈₹333/mo, Save 17%) and ₹7,990; Silver card hint "First month ₹99 via UPI AutoPay, then ₹399/month"; Gold hint "First month ₹399 via UPI AutoPay, then ₹799/month"; Elite card: "By invitation — keep earning to qualify." + "Request an invite" mailto, no checkout call.
3. **Buy Silver monthly**: checkout modal opens in-page (no redirect) → test UPI `success@razorpay` (mandate auto-approves in test mode) → verify route fires → toast + refresh.
4. **DB assertions** (MCP `execute_sql`): `plan='PRO'`, `planStatus='ACTIVE'`, `planRef` = created `sub_…`, `pendingSubscriptionId` NULL, quota limit 20.
5. **Razorpay side** (dashboard test mode — ask user if session expired): first charge = **₹99** (offer applied) or `subscription.charged` amount 9900; subscription `sub_…` active on `plan_TguZyc8i5f7rtL`.
6. **Buy Gold monthly** (as applicable — may need cancel Silver first or a second test account): `plan='GOLD'`, `planStatus='ACTIVE'`, quota 60, first charge **₹399**.
7. **Annual sanity** (optional but in spec): Silver yearly checkout charges 399000 paise accepted by verify (catalog amount).
8. If anything fails: debug root cause (browser console, `next dev` logs, verify-route 4xx body) before changing code — `systematic-debugging` discipline.

## Task 16 — report & handoff

Report to the user:
- §10.6 numbers: plan counts before (29 FREE / 0 PRO / 0 ELITE, captured today) / after E2E; catalog contents after env (4 entries); pre-existing ELITE rows = 0.
- Gate results (every command, pass/fail).
- What is deliberately NOT done (needs explicit instruction): committing implementation code, Vercel Production env sync (§8), live-mode webhook creation, old plan/offer cleanup, deploy.
- Ask: commit now? push? sync env to Production?

## Task 17 — upgrade-while-active fix (user-approved 2026-09-28 after F-UPGRADE)

Finding: `/api/billing/checkout` returns 409 CHECKOUT_IN_PROGRESS for ANY new plan while `planStatus=ACTIVE` (hasActiveOrPendingSubscription trips on ACTIVE; pending is null so `abandoned=false`), while the UI shows a rank-upgrade CTA. `/api/billing/plan-change` has zero callers. User decision: **allow the switch; cancel the old Razorpay subscription at cycle end on activation**.

1. TDD first — RED tests:
   - checkout/route.test.ts: ACTIVE PRO → GOLD checkout succeeds (200, plan_id sent); still 409 when a pending row is in flight; still ALREADY_SUBSCRIBED same-plan; still 409 for downgrade.
   - verify/route.test.ts: prior ACTIVE different `planRef` → `cancelSubscriptionAtCycleEnd(oldRef)` called before apply; same-ref (renewal) → not called.
   - webhooks/razorpay/route.test.ts: ACTIVATED event while ACTIVE on a different `planRef` → old ref cancelled at cycle end; RENEWED with same ref → not called.
2. `planRank` helper (shared FREE<PRO<GOLD<ELITE) + checkout guard exception: pendingRef===null && ACTIVE && higher rank.
3. `cancelSubscriptionAtCycleEnd(subId)` in `src/lib/razorpay.ts` (POST cancel body `{"cancel_at_cycle_end":true}`, best-effort, logged on failure) — called from verify (after ownership, before apply) and webhook (only `transition.event === "ACTIVATED"`).
4. Gates: typecheck + lint + verify:* + test + test:visual + buildcheck build + admin typecheck/lint. Then commit (user pre-approved committing this work).

---

## Self-review checklist (done)

- Every spec §5–§8 requirement maps to a task: catalog §4→T4, model §5→T2/T3/T5/T9/T10/T11, checkout+verify §6→T6/T7/T8/T10, admin §7→T12, env §8→T13, migration (Risk B)→T1 with the VERIFIED constraint names, gates §10→T14/T15/T16.
- No task asks for a Razorpay dashboard mutation or `test:visual:update`.
- Idempotency hazard (ACTIVE re-apply extends renewsAt) handled by the `byRef` skip in verify.
- Amount-validation hazard (offer on annual) handled by monthly-only offer attach.
- All 7 `Record<PlanId,…>` sites are edited (T2, T3 ×3, T9, T10 ×2) — typecheck enforces.
- Copy sweep enumerated with an exact grep gate (T11).
- Visual suite scope confirmed (auth pages only) → zero-baseline expectation is grounded, not hopeful.
