# Consolidated EGM Review — `2026-10-16-creator-funnel-repair.md`

**Review mode:** Consolidated (uninterrupted, 5-stage rubric)
**Date:** 2026-11-14
**Reviewers (fresh context, read-only):** egm-zoom-out, egm-inventive-catalyst, egm-comprehension, egm-design, egm-structural, egm-style, egm-codebase-details
**Standard applied:** feature-spec-standard.md (plan reviewed as a design/plan document)
**Semantic split:** no `## Detailed Implementation Plan` boundary → full-doc review
**Status:** REVIEW COMPLETE (7 of 8 lenses) — **the plan is stale against the current repository and cannot be executed as written** (2 Blockers cross-confirmed by 5 lenses; most tasks already implemented under a different architecture).

---

## Consolidated Findings

### 🔴 Blockers

**B1. The plan does not match the current repository; all tasks are effectively already implemented, under a different architecture (design, structural, style, zoom-out, comprehension, codebase-details all converge).**
Universal consensus across reviewers, verified against the tree:
- `CreatorApplication.tsx` already imports `billing.css` (line 16), has `onCheckout`/`approved` props, the owned-plan filter (`planOffers`), `data-testid="become-creator"`, `data-plan`, and `.sub-applyCta` markup.
- `BillingClient.tsx` already imports `CreatorApplication`, `settings.css`, `auth.css`, has the `useCallback` refresh, gated plan-surface suppression, gated mount, and `onCheckout` pass-through.
- `billing/page.tsx` now routes `?intent=creator` to a **separate `CreatorJourney` component** (new file, inline-styled) — `BillingClient`'s creator wiring is dead on the live route because the page never passes `intent="creator"` to it anymore (`BillingClient.tsx:719` `props.intent === "creator"` is dead code; the real funnel is CreatorJourney's internal `ApplicationForm` — no `#become-creator`, no `.sub-applyCard`).
- Task 1's premise is false: `billing.css` line 1 is `.sub-btn`, not `.st-shell.st-price`; no `.st-shell.st-price` rule exists anywhere (the 767px media block has only `.sub-sticky`); file is >1104 lines, not 1019.
**Verdict:** the plan is a historical snapshot of an intermediate design. It must be either dispositioned as superseded/implemented or re-baselined against the shipped `CreatorJourney` architecture before any execution. The embedded GSTACK "APPROVED" verdict reflects the state at review time, not today.

**B2. Task 6b's e2e ground truth contradicts the current UI (codebase-details).**
`tests/e2e/creator-onboarding.spec.ts` asserts `#become-creator .sub-applyTitle/.sub-applyCard`, `.au-fieldError`, `getByPlaceholder("Display name")` — none exist in CreatorJourney (label-based fields, error `<p role="alert">`). "Already written — must pass, not edited" cannot hold against this code.

---

### 🟡 Majors

**M1. Task 1's deletions target file state that no longer exists (zoom-out, structural).**
Executing verbatim today would delete the `.sub-btn` base rule and find nothing in the media block. Re-anchor to current line ranges or make instructions contract-based (e.g., "delete `.st-shell.st-price` if present").

**M2. Task 5's CSS uses tokens that do not exist (design, style, zoom-out).**
`var(--color-accent-fill)` / `var(--color-on-accent)` are not in `src/design-system/tokens.css` (real tokens: `--color-accent-cta`, `--color-accent-ink`, `--color-accent-soft`). The plan's own "every value above is a token" claim is false (raw px also present: 20px/22px/44px etc.). Shipped code correctly uses the real tokens. Fix the snippet or drop it.

**M3. Task 6a's unit test contradicts Task 5's markup (style, structural — Blocker-grade for the plan's own gates).**
Task 5 renders `Current: {planDisplayName(subscriptionPlan)}` inside `#become-creator`. For a PRO/ACTIVE subscriber, `planDisplayName("PRO")` = "Creator Silver", so the test asserting `surface).not.toHaveTextContent("Creator Silver")` on the whole section fails by construction. The e2e ground truth requires `Current:` to render (line 596), so the constraint must be scoped to the offer list (e.g., assert on `.sub-applyList` card count) or render the plan key instead of display name — and the decision must be stated in the plan.

**M4. Redirect status contradicts itself: 307 vs 302 (design, style, zoom-out).**
Architecture diagram says 307; e2e ground-truth bullet says 302. Verified: legacy forwarder uses `redirect()` → 307, and the e2e specs assert URL patterns only (never a status code) — both halves of the claim are wrong. Align the document.

**M5. D5 as written would open a pay-without-apply path (inventive-catalyst, structural).**
Task 3's `handlePlanSelect` replacement routes any PRO/GOLD tap straight to `onCheckout(plan)` with no approval check — a fresh visitor can pay mid-funnel without applying, contradicting the form's "never charged before then" copy. Terminal states (pay→never apply; pay→apply→rejected) are undefined. The current codebase closed this exactly (server-side `CREATOR_APPROVAL_REQUIRED`, `approved` gating routing unapproved paid-card taps to the form). Gate `onCheckout` on the server-computed `approved` flag.

**M6. Stale components/claims vs the current tree (design).**
`validateCreatorDisplayName` is not an export — it's `validateCreatorApplicationFields`. Task 3 step 1's `settings.css` import into `BillingClient` arguably re-creates the coupling defect Task 2's rationale says it's fixing — clarify whether it already exists or justify it. Task 3 header says "Files: BillingClient.tsx" but step 4 edits `CreatorApplication.tsx`.

**M7. No Risks section; visual gate cannot see the changed surface (design, style, inventive).**
No explicit risk section exists. `test:visual` covers auth pages only (12 tests) — the modified `/settings/billing` surface is not in the suite, so "zero updated snapshots" is a no-op for this work. The risk of removing `.st-shell.st-price` rules altering the shell layout is unexamined. Add a billing-surface visual baseline or designate explicit manual QA.

**M8. Alternatives Rule unmet (design).**
No "Alternatives Considered" section: a dedicated `CreatorJourney` surface vs. embedding in `BillingClient`; gating on `approved` vs. `intent`/`isCreator`; showing a checklist/read-only plan detail to unapproved visitors. The shipped end-state contradicts the plan's own "No new subsystem / 0 new classes" claim without documented trade-offs.

---

### 🟢 Nits

- **N1.** Three conflicting test counts: Files-touched "7 cases", Task 6a shows 8 `it()` blocks, addendum claims a "ninth test" for D2 (style, structural, comprehension).
- **N2.** Header status ("draft, pending plan-eng-review") contradicts embedded "APPROVED for implementation" verdict (style, structural, comprehension).
- **N3.** D1 referenced but never defined; D2–D7 defined only in the embedded review section (comprehension, style).
- **N4.** `/become-creator` redirect: e2e ground truth list says 302, but Next `redirect()` emits 307 (zoom-out).
- **N5.** Line-number anchors drift across tasks (Task 1 deletes lines, Task 5 still anchors at 862–990) (comprehension, zoom-out).
- **N6.** "Approved preview v2" and `BillingClient.dunning.test.tsx:61-90` fixture referenced, not supplied (comprehension).
- **N7.** "Owned plan" defined only as `subscriptionStatus === "ACTIVE"`; other statuses (PAST_DUE etc.) silently unhandled (comprehension).
- **N8.** `isCreator`/`hasCreatorCapability` semantics opaque (comprehension).
- **N9.** Token existence asserted, not demonstrated; `data-rec` never consumed; `.sub-apply*` classes assumed pre-styled (comprehension).
- **N10.** E2E specs named but not linked/excerpted (comprehension).
- **N11.** Architecture diagram omits `!purchaseInFlight` from mount condition (style).
- **N12.** "0 new classes" claim conflicts with new `.sub-applyCta` (style).
- **N13.** D5 test assumes `handleCheckout` doesn't set `purchaseInFlight`; if it does (likely), the assertion fails (style).
- **N14.** "Self-contained references" line numbers off (PlanRank at `types.ts:85-90` not 80; PLAN_NAMES at `plan-presentation.ts:53-58` not 50; prices at 20-25/60-65 not 21/57; `.st-planCard` at `settings.css:465` not 459, uses `var(--st-radius)` not `--radius-rmd`) (codebase-details).
- **N15.** billing.css now carries extra subsystems (`.sub-dlg*` Elite dialog); "17 classes at 862-990" stale (now span 928–1075) (codebase-details).

---

## Reviewer Coverage & Traceability

| Stage / Lens | Reviewer | Status | Key contribution |
|---|---|---|---|
| 5 Zoom Out | egm-zoom-out | ✅ | F1/B1, M1, M2, M4, N4, N5 |
| 5 Inventive Catalyst | egm-inventive-catalyst | ✅ | M5, M7 |
| 6 Comprehension | egm-comprehension | ✅ | N1–N3, N5–N10 |
| 7 Critic | egm-design | ✅ | B1, M2, M4, M6, M8 |
| 7 Structural | egm-structural | ✅ | B1, M1, M3, M5, N1 |
| 7 Style | egm-style | ✅ | B1, M3, M4, N1–N2, N11–N13 |
| 9 Codebase details | egm-codebase-details | ✅ | B1, B2, M1, M2, M4, N14–N15 |
| 9 Implementation readiness | egm-implementation-readiness | ✅ | B1, B2, M3, M6, N2, N4 |

---

## Verdict

**Not executable as written.** The plan is cross-confirmed stale (B1 + B2): the fix it describes has effectively already shipped, under a different architecture (`CreatorJourney`, `approved` gating, checklist/read-only states). Its own new suite would fail (M3 + B2), and following it would risk regressing the approval gate (M5). Recommended disposition: **mark superseded/implemented** (or re-baseline against HEAD), fix the token/symbol names if any snippet is reused, add Alternatives/Risks sections, and reconcile verification claims with what the suites actually cover.
