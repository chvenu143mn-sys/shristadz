# Implementation Plan — Creator funnel repair (form, gating, cards)

**Date:** 2026-10-16
**Status:** **SUPERSEDED — implemented and shipped** (verified 2026-11-14).
This plan's fixes landed under a different architecture than this document
describes: `billing/page.tsx` now routes `?intent=creator` to a dedicated
`CreatorJourney` component (`src/features/settings/CreatorJourney.tsx`), and
`CreatorApplication`/`BillingClient` carry the `approved`-gated behavior the
plan proposed. **Do not execute this plan against the current tree** — its
line anchors and diff targets are stale (see the reconciliation note at the
end of this file). The Elite request/grant work is a separate plan
(`2026-10-16-elite-grant.md`).

---

## WHAT

The creator application form does not render anywhere in the product. Restore it, stop the
billing page from selling a plan twice, and rebuild the plan card as a premium surface.

## WHY

Commit `717951da` (2026-10-14) extracted `CreatorApplication` out of `BillingClient` into
`src/features/settings/CreatorApplication.tsx` but never re-mounted it. The component and its
stylesheet `billing.css` are both orphaned — nothing in `src/` imports either one. The e2e
specs `creator-onboarding.spec.ts` and `creator-subscription.spec.ts` assert
`#become-creator .sub-applyCard`, so this is a broken shipped contract, not a missing extra.

Two secondary defects, both user-reported:

1. Under `?intent=creator` the page renders the plan grid **and** the creator plan list —
   the same four plans listed twice on one screen.
2. The card is flat. The user called the current look unacceptable and asked for a premium
   version.

## Architecture

```
/become-creator ─┐
/creator/workspace ─┤── 307 ──> /settings/billing?intent=creator
settings "Creator" row ─┘

/settings/billing?intent=creator
└─ BillingClient (client)
   ├─ props.intent          "creator" | null        ← gate, already passed by page.tsx
   ├─ props.isCreator       boolean                 ← hide the block once approved
   ├─ props.subscription    { plan, status, ... }
   ├─ PlanGrid              ← SUPPRESSED when intent === "creator"
   └─ CreatorApplication    ← MOUNTED when intent === "creator" && !isCreator
        ├─ import "@/features/settings/billing.css"   ← the fix that restores styling
        └─ #become-creator .sub-applyCard             ← premium card, FREE + PRO + GOLD
```

Rendering order inside `BillingClient`'s `.st-shell.st-price` (verified by reading the file,
top to bottom):

```
PurchaseStateBanner → pendingCheckout → hero/exhausted/dunning → CurrentPlanHero
→ cycle switcher → PlanGrid → EliteStrip → ComparisonTable → trust strip → footnote → FAQ
```

The restored block goes **between the trust strip and the footnote**.

## Self-contained references

| Fact | Value | Source |
|---|---|---|
| Plan ladder | `FREE(0) < PRO(1) < GOLD(2) < ELITE(3)` | `src/lib/entitlements/types.ts:80` |
| Names | Free / Creator Silver / Creator Gold / Elite | `src/lib/plan-presentation.ts:50` |
| Prices | ₹0 forever · ₹399/mo · ₹799/mo · ELITE `null` ("by invitation") | `plan-presentation.ts:21,57` |
| ELITE is never self-serve | checkout 404s; `PlanGrid`/`ComparisonTable`/`CreatorApplication` all filter it | `api/billing/checkout/route.ts:27`, `PlanGrid.tsx:52` |
| FREE quota copy | "4 videos per month" — **the e2e's card selector** | `PlanEntitlements.FREE.videoLimit = 4` |
| "FREE auto-applies" already works | `entitlementsFor()` returns `PlanEntitlements.FREE` for any status outside `ACTIVE`, and FREE's entitlements are identical either way | `src/lib/entitlements.ts:10,43` |
| `billing.css` size | 1019 lines / 21 KB | filesystem |
| `.sub-apply*` classes | 17 used, all in `billing.css:862-990` | grep |
| `.sub-btn`/`.sub-sticky`/`.sub-grow` | **zero TSX references** — dead | grep |
| `.st-shell.st-price` in `billing.css` | line 1-5 (flex/gap) and 857-859 (mobile padding) — would restyle `BillingClient.tsx:212` | read |
| Prior audit of this exact extraction | `docs/audits/tech-debt.md:52-54` | — |

---

## Task 1 — Delete the two `.st-shell.st-price` rules that would newly restyle the billing shell

**Why first:** `billing.css` has never been imported, so its two `.st-shell.st-price` rules
are inert today. The instant Task 2 imports it, line 1 applies
`display:flex; flex-direction:column; gap:16px` to `BillingClient.tsx:212`'s shell — a rule
that `settings.css` does not own and did not have before. Ship the deletion before the import
so the import never lands on an unreviewed baseline.

**Files:** `src/features/settings/billing.css`

Delete the file's opening block (lines 1-5):

```css
.st-shell.st-price {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
```

Inside the `@media (max-width: 767px)` block at line 853, delete only the
`.st-shell.st-price` rule (857-859), leaving `.sub-sticky` intact:

```css
@media (max-width: 767px) {
  .sub-sticky {
    display: flex;
  }
  .st-shell.st-price {            /* ← delete this rule only */
    padding-bottom: calc(148px + env(safe-area-inset-bottom));
  }
}
```

**Verify:**

```powershell
npm run verify:css
```

**Commit:** `fix(billing): drop dead .st-shell.st-price rules before importing billing.css`

---

## Task 2 — Import the stylesheet from the component that owns it

**Why here and not in `BillingClient`:** the prior audit (`tech-debt.md:54`) flagged
`BillingClient` importing `billing.css` + `settings.css` + `auth.css` together as a coupling
defect. The component that needs the classes should import them.

**Files:** `src/features/settings/CreatorApplication.tsx`

Add to the import block, after line 14:

```tsx
import { validateCreatorDisplayName } from "@/lib/applications";

import "@/features/settings/billing.css";
```

**Verify:** `npm run typecheck && npm run lint`

**Commit:** `fix(creator): import billing.css so the application form renders styled`

---

## Task 3 — Mount `CreatorApplication`, gated exactly as specified

**Files:** `src/app/(main)/settings/billing/BillingClient.tsx`

1. Add the import beside line 18:

```tsx
import { CreatorApplication } from "@/features/settings/CreatorApplication";
import "@/features/settings/settings.css";
```

2. Suppress **every** secondary plan surface under the creator funnel — not just `PlanGrid`.
   `ComparisonTable` prints the same three plans directly above the creator cards and
   `EliteStrip` is a second offer, so hiding only the grid leaves the duplication intact
   (**review decision D2**). Replace lines 332-365 — the `PlanGrid`, `st-planNote`,
   `EliteStrip` and `ComparisonTable` blocks — with:

```tsx
{/* Plan grid, Elite strip and comparison table are all plan surfaces.
    Hidden only while the creator block below will render — otherwise an
    approved creator following an ?intent=creator link gets no plans at all. */}
{!purchaseInFlight && (props.intent !== "creator" || props.isCreator) && (
  <>
    <PlanGrid
      plans={props.plans}
      purchasable={props.purchasable}
      introHints={props.introHints}
      cycle={cycle}
      effectiveCycle={effectiveCycle}
      plan={plan}
      isEntitled={isEntitled}
      isHighest={isHighest}
      purchaseInFlight={purchaseInFlight}
      onCheckout={handleCheckout}
      isCheckingOutCard={isCheckingOutCard}
      checkoutError={checkoutError}
      config={props.config}
      selectedPlan={selectedPlan}
      onSelectPlan={setSelectedPlan}
    />
    <div className="st-planNote" style={{ marginTop: 16 }} />
    <div className="st-eliteWrap">
      <EliteStrip plans={props.plans} />
    </div>
    <ComparisonTable plans={props.plans} currentPlan={plan} />
  </>
)}
```

3. Mount the form between the trust strip (ends line 374) and the footnote (line 376).

   The callback **must** be stable. `CreatorApplication`'s `useEffect` lists `onSubmitted`
   as a dependency (`CreatorApplication.tsx:135`), so an inline arrow re-fires both fetches
   on every `cycle`/`purchaseState` change — flipping Monthly → Yearly would re-request the
   application and categories endpoints (**review decision D3**):

```tsx
  const refresh = useCallback(() => router.refresh(), [router]);
```

```tsx
        {/* Creator application — only on the creator funnel, and only until approved. */}
        {!purchaseInFlight && props.intent === "creator" && !props.isCreator && (
          <CreatorApplication
            subscriptionPlan={plan}
            subscriptionStatus={status}
            onSubmitted={refresh}
            onCheckout={handleCheckout}
            plans={props.plans}
          />
        )}
```

4. **`onCheckout` wiring (review decision D5).** `handlePlanSelect` currently does
   `router.push("/settings/billing")` on a Silver/Gold tap — but this component now mounts
   *on* that route, so the push strips `?intent=creator`, unmounts the block mid-funnel and
   dumps the visitor into the general pricing grid. With `PlanGrid` hidden there is nothing
   to buy on the far side either. The prop makes the tap transact in place:

```tsx
export function CreatorApplication({
  subscriptionPlan,
  subscriptionStatus,
  onSubmitted,
  onCheckout,
  plans,
}: {
  subscriptionPlan: string;
  subscriptionStatus: string;
  onSubmitted: () => void;
  onCheckout: (plan: PlanId) => void;
  plans: PlanOffer[];
}) {
```

```tsx
    if (plan === "PRO" || plan === "GOLD") {
      onCheckout(plan);          // was: router.push("/settings/billing")
      return;
    }
```

`handleCheckout` in `BillingClient` already owns Razorpay open/confirm/dismiss, so no new
payment path is introduced — only a second caller.

**Notes**

- `intent` and `isCreator` are already on `BillingClientProps` (lines 38-39) and already
  populated by `page.tsx` (`isCreator={await hasCreatorCapability(...)}`, line 167) — no prop
  plumbing beyond `onCheckout`.
- `props.plans` includes ELITE; `CreatorApplication.tsx:420` already filters it.

**Verify:**

```powershell
npm run typecheck
npm run lint
```

**Commit:** `feat(billing): mount the creator application on ?intent=creator`

---

## Task 4 — Filter owned plans out of the creator card list

**Files:** `src/features/settings/CreatorApplication.tsx`, lines 419-429

Replace the `planOffers` derivation:

```tsx
  // Never resell a plan they already hold. FREE always renders: it is the entry
  // point that opens the application form, not a purchase.
  const planOffers = plans
    .filter((p) => p.id !== "ELITE")
    .filter(
      (p) =>
        p.id === "FREE" ||
        !(subscriptionPlan === p.id && subscriptionStatus === "ACTIVE")
    )
    .map((p) => ({
      id: p.id,
      name: p.nameOverride ?? p.name,
      tagline: p.summary ?? TIER_FOR[p.id],
      price: planState(p.id).active ? "Active" : p.id === "FREE" ? "Free" : p.price,
      features: p.features,
      recommended: p.id === "PRO",
      ...planState(p.id),
    }));
```

**Behaviour this produces** (the FREE-always rule is **review decision D4**):

| Visitor | Cards rendered |
|---|---|
| Fresh, not a creator | FREE, PRO, GOLD |
| PRO active, not yet approved | FREE only — the owned card drops, FREE stays because it is the Apply button |
| Already approved (`isCreator`) | block not mounted at all |

D4 resolved the earlier fork: *"no cards at all once paid"* read literally would leave a
paid-but-unapproved visitor staring at a form with no Apply button — and the e2e selects
that FREE card by its `4 videos per month` text to reach the form. FREE always renders.

**Verify:** see Task 6.

**Commit:** `feat(creator): stop re-selling a plan the creator already holds`

---

## Task 5 — Premium card

**Files:** `src/features/settings/billing.css`, block at 862-990.

Spec taken from the approved preview v2: price promoted to a display element, a hairline
rule under the header, **one** vermillion CTA on the recommended card only, 12px radius
(`--radius-rmd`, matching its neighbour `.st-planCard` at `settings.css:459`), 20px padding,
22px section gap.

```css
.sub-applyCard {
  display: flex;
  flex-direction: column;
  gap: 22px;
  width: 100%;
  padding: 20px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-rmd);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--dur-state) var(--ease-calm),
    background var(--dur-state) var(--ease-calm),
    transform var(--dur-micro) var(--ease-calm);
}
.sub-applyCard:hover {
  border-color: var(--color-line-strong);
}
.sub-applyCard:active {
  transform: scale(var(--press-scale));
}
.sub-applyCard[data-sel="true"] {
  border-color: var(--color-accent);
  background: var(--color-surface2);
}

.sub-applyCardTop {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--color-line);   /* hairline rule */
}
.sub-applyPlan {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
}
.sub-applyRec {
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--color-accent-soft);
  color: var(--color-ink);
  font-size: 11px;
  font-weight: 700;
}
.sub-applyTag {
  margin: 5px 0 0;
  font-size: 13px;
  line-height: 1.4;
  color: var(--color-ink2);
}
.sub-applyPrice {
  flex: none;
  font-size: 32px;              /* was 17px — price as a display element */
  font-weight: 700;
  letter-spacing: -0.03em;      /* was -0.01em */
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  line-height: 1.05;
}
```

**Markup change** — `CreatorApplication.tsx` render block (431-483). The recommended card
gets the single vermillion CTA; the others keep the selectable-card behaviour:

```tsx
  return (
    <section className="sub-apply" id="become-creator">
      <div className="sub-applyHead">
        <div>
          <h2 className="sub-applyTitle">Become a creator</h2>
          <p className="sub-applySub">
            Choose a plan to unlock your creator workspace and start publishing product videos.
          </p>
        </div>
        <p className="sub-applyCurrent">
          Current: {planDisplayName(subscriptionPlan as PlanId)} ·{" "}
          {STATUS_LABELS[subscriptionStatus as PlanStatus] ?? subscriptionStatus}
        </p>
      </div>

      <div className="sub-applyList">
        {planOffers.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => handlePlanSelect(plan.id)}
            className="sub-applyCard"
            data-sel={selectedPlan === plan.id}
            data-rec={plan.recommended}
          >
            <div className="sub-applyCardTop">
              <div>
                <div className="sub-applyPlan">
                  {plan.name}
                  {plan.recommended && <span className="sub-applyRec">Recommended</span>}
                </div>
                <p className="sub-applyTag">{plan.tagline}</p>
              </div>
              <div className="sub-applyPrice">{plan.price}</div>
            </div>

            <div className="sub-applyFeats">
              {plan.features.map((f) => (
                <div key={f} className="sub-applyFeat">
                  <Check size={14} strokeWidth={2.5} aria-hidden />
                  <span>{f}</span>
                </div>
              ))}
            </div>

            {plan.applied && plan.active ? (
              <div className="sub-applyState sub-applyState--active">Active plan</div>
            ) : plan.applied ? (
              <div className="sub-applyState sub-applyState--applied">Applied</div>
            ) : plan.recommended ? (
              <span className="sub-applyCta">Continue with {plan.name}</span>
            ) : null}
          </button>
        ))}
      </div>
    </section>
  );
```

Add the CTA rule to `billing.css` beside the card rules:

```css
.sub-applyCta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  height: 44px;
  padding: 0 20px;
  border-radius: var(--radius-rmd);
  background: var(--color-accent-fill);
  color: var(--color-on-accent);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
```

**Token guard:** AGENTS.md forbids raw hex — every value above is a `var(--color-…)` /
`var(--radius-…)` token. Vermillion appears on exactly one element (the recommended CTA),
which satisfies the "single primary CTA of a surface" rule. `verify:tokens` enforces it.

**Verify:**

```powershell
npm run verify:css
npm run verify:tokens
npm run verify:illustrations
```

**Commit:** `feat(design): premium plan card — display price, hairline, one CTA`

---

## Task 6 — Tests

### 6a. Unit test (new file)

`src/app/(main)/settings/billing/CreatorApplication.gating.test.tsx`, alongside the existing
`BillingClient.dunning.test.tsx`. Mirror that file's render harness exactly — it already
builds the full `BillingClientProps` fixture (including `purchasable`/`introHints` records).

```tsx
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import BillingClient from "./BillingClient";
import type { BillingClientProps } from "./BillingClient";

// ...fixture copied verbatim from BillingClient.dunning.test.tsx:61-90

describe("creator funnel gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mounts the form on ?intent=creator for a non-creator", () => {
    render(<BillingClient {...base({ intent: "creator", isCreator: false })} />);
    expect(screen.getByTestId("become-creator")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /videos per month/ }).length)
      .toBeGreaterThan(0);
  });

  it("does not mount the form once approved", () => {
    render(<BillingClient {...base({ intent: "creator", isCreator: true })} />);
    expect(screen.queryByTestId("become-creator")).not.toBeInTheDocument();
  });

  it("does not mount the form without the creator intent", () => {
    render(<BillingClient {...base({ intent: null, isCreator: false })} />);
    expect(screen.queryByTestId("become-creator")).not.toBeInTheDocument();
  });

  it("renders the form's plan list exactly once", () => {
    render(<BillingClient {...base({ intent: "creator", isCreator: false })} />);
    expect(screen.getAllByTestId("become-creator")).toHaveLength(1);
  });

  it("filters a paid plan the visitor already holds", () => {
    const props = base({ intent: "creator", isCreator: false });
    props.subscription = { ...props.subscription, plan: "PRO", status: "ACTIVE" };
    render(<BillingClient {...props} />);
    const surface = screen.getByTestId("become-creator");
    expect(surface).not.toHaveTextContent("Creator Silver");
    expect(surface).toHaveTextContent("4 videos per month"); // FREE stays
  });

  // D2 — hiding PlanGrid alone left ComparisonTable reprinting the same three
  // plans directly above the creator cards. Queried by existing root classes so
  // PlanGrid/ComparisonTable/EliteStrip need no testid churn.
  it("renders exactly one plan list under the creator intent", () => {
    render(<BillingClient {...base({ intent: "creator", isCreator: false })} />);
    expect(screen.getByTestId("become-creator")).toBeInTheDocument();
    expect(document.querySelector(".st-priceGrid")).toBeNull();     // PlanGrid
    expect(document.querySelector(".st-cmp")).toBeNull();           // ComparisonTable
    expect(document.querySelector(".st-priceCurrent")).toBeNull();  // EliteStrip
  });

  it("keeps the general pricing surfaces for everyone else", () => {
    render(<BillingClient {...base({ intent: null, isCreator: false })} />);
    expect(document.querySelector(".st-priceGrid")).toBeInTheDocument();
    expect(document.querySelector(".st-cmp")).toBeInTheDocument();
    expect(screen.queryByTestId("become-creator")).not.toBeInTheDocument();
  });

  // D5 — router.push("/settings/billing") from inside a component mounted ON
  // that route stripped ?intent=creator and bounced the visitor out of the funnel.
  it("runs checkout in place instead of navigating away on a paid card", async () => {
    render(<BillingClient {...base({ intent: "creator", isCreator: false })} />);
    const gold = document.querySelector('.sub-applyCard[data-plan="GOLD"]') as HTMLElement;
    expect(gold).not.toBeNull();
    gold.click();
    expect(pushSpy).not.toHaveBeenCalledWith("/settings/billing");
    expect(screen.getByTestId("become-creator")).toBeInTheDocument();
  });
});
```

**Test ids required.** Only two additions — the other surfaces are queried by their existing
root classes (`.st-priceGrid`, `.st-cmp`, `.st-priceCurrent`), so `PlanGrid`,
`ComparisonTable` and `EliteStrip` stay untouched:

| Where | Attribute |
|---|---|
| `CreatorApplication.tsx:432` `<section>` | `data-testid="become-creator"` (the `id` is already there) |
| each `.sub-applyCard` | `data-plan={plan.id}` |

Declare `pushSpy` from the harness's `useRouter` mock (`vi.mock("next/navigation")`, the same
mock the dunning test uses) so `expect(pushSpy).not.toHaveBeenCalledWith("/settings/billing")`
can prove D5. Plain `HTMLElement.click()` is used deliberately — no new test dependency.

### 6b. e2e (already written — must pass, not be edited)

```powershell
npx playwright test tests/e2e/creator-onboarding.spec.ts tests/e2e/creator-subscription.spec.ts
```

Ground truth they assert:

- `/become-creator` → 302 → `/settings/billing?intent=creator`
- `#become-creator .sub-applyTitle` visible, text "Become a creator"
- `.sub-applyCard` containing **"4 videos per month"** visible (this is the FREE selector)
- `.sub-applyCard` containing **"Recommended"** visible (PRO)
- surface contains `Current:`
- clicking the FREE card → heading `Apply to be a creator`, placeholders `Display name` + `Bio`
- `Submit application` with no name → `.au-fieldError` matching `/Display name/i`

**Do not edit these specs to make them pass.** They are the acceptance criteria.

---

## Full gate before sign-off

```powershell
npm run typecheck
npm run lint
npm run verify:css
npm run verify:tokens
npm run verify:illustrations
npm run test:visual
npm run build     # in the OneDrive temp copy per AGENTS.md
npx playwright test tests/e2e/creator-onboarding.spec.ts tests/e2e/creator-subscription.spec.ts
```

`test:visual` covers auth pages only (12 tests) and must finish with **zero** updated
snapshots — this plan touches no auth surface, so any diff is a regression.

---

## NOT in scope

- **Elite request / grant / expiry / switch-warning.** Separate plan
  (`2026-10-16-elite-grant.md`). `EliteStrip` keeps its existing `mailto:` invite link
  untouched here.
- **Pruning the ~880 dead lines in `billing.css`** (`.sub-btn`, `.sub-sticky`, `.sub-grow`,
  unused keyframes). Worth doing, but it inflates this diff for no user-visible gain — file
  it as a follow-up.
- **"FREE auto-applies on approval."** Verified as already true: `entitlementsFor()` falls
  back to `PlanEntitlements.FREE` for any status other than `ACTIVE`, and FREE's entitlements
  are byte-identical to the ACTIVE case (`src/lib/entitlements.ts:10,43` + `types.ts:41`).
  No migration, no RPC change. **Do not build this.**
- Duplicate form-validation strings flagged at `tech-debt.md:53` — pre-existing, unchanged.

## Files touched

| File | Change |
|---|---|
| `src/features/settings/billing.css` | delete 2 dead rules; premium card block; `.sub-applyCta` |
| `src/features/settings/CreatorApplication.tsx` | import stylesheet; plan filter; `onCheckout` prop replacing the funnel-exiting `router.push`; `data-testid` + `data-plan`; CTA markup |
| `src/app/(main)/settings/billing/BillingClient.tsx` | `useCallback` refresh; gated mount; suppress `PlanGrid` + `EliteStrip` + `ComparisonTable`; pass `onCheckout` |
| `src/app/(main)/settings/billing/CreatorApplication.gating.test.tsx` | new unit test (7 cases) |

**4 files, 0 new classes, 0 new services** — still under the complexity threshold after the
review amendments; D5 added a prop and D2 widened one conditional, neither adds a moving part.

---

## GSTACK REVIEW REPORT

**Target:** `docs/superpowers/plans/2026-10-16-creator-funnel-repair.md` (D1 scope gate)
**Skill:** gstack `plan-eng-review` · **Branch:** `main`
**Preamble:** bash/zsh preamble skipped — no WSL distribution on this host. It is
telemetry and prompt-gating only; no review step depends on it.

### Step 0 — Scope challenge: PASS

| Check | Result |
|---|---|
| Existing code reuse | Form complete (485 ln), CSS block complete (17 classes) — 4 of 5 tasks are wiring |
| **Scope reduction** | **"FREE auto-applies on approval" already true** (`entitlements.ts:10,43`) → migration dropped |
| Complexity | 4 files / 0 new classes — threshold 8/2, **gate not triggered** |
| Search | All patterns **[Layer 1]**; entitlements verified by source read, not search |
| TODOS | `tech-debt.md:52-54` diagnoses this exact extraction; sibling fix deferred, not bundled |
| Completeness | 2 coverage gaps found → D7 |
| Distribution | Not applicable |

### Findings by section

| # | Section | Sev | Conf | Issue | Decision |
|---|---|---|---|---|---|
| 1 | Architecture | P1 | 9/10 | Hiding `PlanGrid` left `ComparisonTable` reprinting the same 3 plans above the creator cards — stated goal not achieved | **D2** hide Comparison + Elite |
| 2 | Architecture | P2 | 7/10 | Inline `onSubmitted` re-fires both form fetches on every billing interaction | **D3** `useCallback` |
| 3 | Architecture | P2 | 8/10 | "No cards once paid" fork would hide the Apply button; e2e selects it by text | **D4** FREE always renders |
| 4 | Code quality | P1 | 9/10 | `router.push` inside a component mounted on the target route exits the funnel, to a page whose grid we just hid | **D5** checkout in place |
| 5 | Packaging | P3 | 9/10 | ~880 dead CSS lines ship with the import | **D6** ship, prune later |
| 6 | Tests | P2 | 9/10 | D2 and D5 shipped with no test | **D7** unit test both |
| 7 | Performance | — | — | **No issues found** (mount is intent-gated; D3 was the only perf defect, resolved) | — |

**Pre-emit verification:** every finding above quotes the motivating line
(`BillingClient.tsx:363-365`, `CreatorApplication.tsx:135`, `:151-154`, `entitlements.ts:10,43`).
No finding is below confidence 7, so none required suppression.

### Scope decisions taken

- **D2** hide `ComparisonTable` + `EliteStrip` under `?intent=creator` — one page, one plan list
- **D3** `useCallback` for the refresh callback
- **D4** FREE card always renders; the owned paid card drops
- **D5** paid cards run `handleCheckout` in place via a new `onCheckout` prop
- **D6** ship `billing.css` as-is, prune dead rules as a follow-up
- **D7** both new tests go in the unit harness

### Implementation addendum

Executing Task 3 surfaced one regression **created by D2**, fixed in code and covered by a
ninth test:

D2's literal condition (`props.intent !== "creator"`) hid the pricing surfaces for *everyone*
arriving on `?intent=creator` — including approved creators, for whom the creator block never
renders. They would have landed on a billing page with no plan list at all. Task 3's condition
is therefore gated on the block actually rendering, not on the URL alone:

```tsx
{!purchaseInFlight && (props.intent !== "creator" || props.isCreator) && (
```

One plan list still renders for every visitor; the only change is *which* list.

### Verdict

**APPROVED for implementation** — all six findings have explicit decisions, no finding is
unresolved, and the plan file has been amended with each one. `4 files / 0 new services`
keeps it under the complexity gate.

**Carried to Plan 2** (`2026-10-16-elite-grant.md`, awaiting its own review):

1. `EliteStrip`'s `mailto:` disappears from this surface once D2 hides it — Plan 2 must ship
   the real request flow as its Task 4, or that affordance is simply gone.
2. Plan 2's `EliteSwitchDialog` warning must name the plan the creator is surrendering —
   D4/D5 established that paid cards are buyable in place, so a surrender is a real,
   already-paid state, not a hypothetical.
3. Plan 2 is ~14 files / 1 new table / 4 RPCs and **will** trip the complexity gate at Step 0
   — expect a STOP there rather than a silent pass.

---

## Reconciliation (2026-11-14, EGM consolidated review — SUPERSEDED)

This plan was reviewed against the current tree; its premise (orphaned
`CreatorApplication`/`billing.css`) is no longer true and the tasks are
**already implemented** under the `CreatorJourney` architecture. Record of the
review findings and disposition:

- **B1 / stale plan:** `src/features/settings/CreatorJourney.tsx` is the live
  funnel (`page.tsx:189-202` routes `?intent=creator` to it); `BillingClient`
  no longer receives creator intent. `CreatorApplication.tsx` already imports
  `billing.css`, has `onCheckout`/`approved` props, the owned-plan filter,
  `data-testid="become-creator"`, `data-plan`, and `.sub-applyCta`; `billing.css`
  no longer contains `.st-shell.st-price`. **Disposition: superseded/implemented.**
- **B2 / e2e ground truth:** `tests/e2e/creator-onboarding.spec.ts` targeted
  selectors that do not exist in CreatorJourney (label-based fields, `<p role="alert">`).
  The spec was rewritten against the shipped UI.
- **M1–M8 / N1–N15:** stale line anchors, `validateCreatorDisplayName` →
  `validateCreatorApplicationFields`, token names (`--color-accent-cta`/`-ink`),
  redirect 307 (not 302), test-count conflicts, and the missing Alternatives/Risks
  sections all describe an intermediate design state. The shipped code already
  implements the better behaviors (approval gate, dedicated journey surface,
  real tokens, in-place checkout). No code change is required beyond the e2e
  update above.
