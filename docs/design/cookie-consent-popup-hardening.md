# Cookie Consent Popup Hardening

*   **Author:** chvenu143mn-sys
*   **Status:** Approved
*   **Date:** 2026-11-26

--------------------------------------------------------------------------------

## Overview

Getnayi shows a consent dialog (`PreferencesDialog`) that controls two optional tracking purposes: Analytics (PostHog plus Microsoft Clarity analytics) and Session replay (Clarity session recording; "Replay" is shorthand for "Session replay" throughout this document). Both default to declined. Neither tracking SDK loads before an explicit grant. Legal policy acceptance (Terms, Community Guidelines, Copyright, commercial terms) happens elsewhere — signup, checkout, and two separate surfaces: `PolicyUpdateManager` (blocking re-acceptance of updated policies) and `DeclinedContractBanner` (notice for declined contracts) — so this dialog stays dismissible and never blocks the user.

This design addresses four gaps in that dialog: mobile/short-viewport placement and density are unverified; keyboard/focus handling is hand-rolled and partial; "Only necessary" has no retry on server-persist failure; and documentation still describes an accept-wall that no longer exists. It also fixes one correctness bug: the Replay toggle can be saved granted while Analytics is declined, producing a grant that cannot take effect. It does not change the consent scope, storage format, RPCs, analytics gating, or the locked design system.

PostHog (processor: PostHog, Inc.) and Microsoft Clarity (processor: Microsoft Corp.) are the only optional tracking providers. Consent state lives in `src/lib/consent-client.ts` (localStorage mirror, `ConsentRecord` with `state`/`timestamp`/`policyVersion`; `parseRecord` upgrades legacy bare-string values to JSON lazily) and server-side in the `user_consents` table; `src/providers/consent-provider.tsx` merges server truth on load with timestamp-aware conflict resolution. `src/lib/legal.ts` exposes `grantConsent`/`withdrawConsent`/`denyConsent`, which write `AuditLog` rows inside the RPCs. `src/features/legal/consent-gate.ts` (`shouldShowPreferences`) gates dialog visibility.

## Problem Statement

The shipped dialog has four gaps:

1. **Mobile/short-viewport placement and content density are unverified.** The card stacks an intro, three locked "strictly necessary" rows (defined in `NECESSARY_KEYS` in `PreferencesDialog.tsx`: sign-in & security, remembering choices, keeping the app running), two purpose toggles, an optional minor note, error/notice text, three action buttons, and two fine-print lines. Whether this fits at 320x568, landscape, or 200% zoom is unknown.
2. **Keyboard/focus handling is hand-rolled and partial.** The Tab trap wraps only when focus sits exactly on the first or last focusable element. There is no escape-recovery if focus leaves the dialog, no inert background, and no screen-reader announcement. Focus lands on the primary "Accept all" button.
3. **"Only necessary" has no retry on server-persist failure.** It writes declined state to localStorage immediately, then posts to the server. If the server write fails, the dialog stays open with a notice and no retry button. The user has no recovery path and local/server state can desync across devices.
4. **Documentation drift.** `docs/uiux-spec/03-main-interactions.md` section 26.1 and `AGENTS.md` describe the dialog as an accept-wall with a "Policies to accept" list and a hidden close button. The shipped code is tracking-only and always dismissible. The docs mislead implementers.

Additionally, the Replay toggle can be saved granted while Analytics is declined (see Goals), because the two toggles are independently editable and `save()` persists `grantReplay` without checking `grantAnalytics`.

## Goals

- Verify and fix (only where measurement shows a gap) mobile/short-viewport placement and density. Acceptance: no content overflow and all action buttons reachable without scrolling past them at 320x568, 360x640, and one desktop viewport (1024x600), plus landscape and 200% zoom only if a gap is found.
- Replace hand-rolled focus trapping with platform-provided semantics by mirroring the existing native-`<dialog>` pattern in `src/lib/ui/Sheet.tsx` (`showModal()` in a `useEffect`, `onCancel` with `preventDefault()` plus `close()`, backdrop dismissal via `e.target === e.currentTarget`, focus restore via ref plus `requestAnimationFrame`). Include escape-recovery, inert background (verify with axe; toggle `inert` on the app root if gaps remain), and focus restore. Add `tabIndex={-1}` on the title element (as an `<h2>`) and move initial focus there.
- Add Retry with no attempt limit for "Only necessary" server-persist failure. Never leave the user with no action. Never rollback local decline to granted. Retry re-invokes the same persistence path (the provider's internal 5xx/network retry still runs inside `persist`). Disable Retry while a persist is in-flight (concurrency guard).
- Enforce the Replay-requires-Analytics dependency in all three consent-writing surfaces (this dialog, `CookiesClient.tsx`, and the settings consent page at `/settings/legal/consent`), plus mount-time and state-sync-time auto-clear of Replay whenever Analytics is off, and re-derivation of `grantReplay` from `grantAnalytics` in "Save choices" and "Accept all". Enforce the invariant in the provider's `setPurpose`/`decide` (defense in depth) using `shouldEnableReplay()` from `src/services/analytics.ts`; UI-side disabling/auto-clear becomes presentational.
- Reconcile docs (`docs/uiux-spec/03-main-interactions.md` section 26.1, `AGENTS.md`) with shipped tracking-only, always-dismissible behavior, in the same PR.
- Add route-level structured logging on `POST /api/legal/consent` (success/failure, purpose, action, hashed user id, latency). The log excludes consent payloads and any PII beyond the hashed user id (purpose/action/hashed-id/latency only). No DB migration, no RPC change, no AuditLog schema change.

## Non-Goals

- No accept-wall; no policy-acceptance list in this dialog.
- No new consent purposes (marketing stays settings-only; no marketing email system exists).
- No Astryx (the external design-system runtime) dependency — runtime, CSS, or npm package; no new design tokens, primitives, or z-index entries. `lg-dialogNotice` is a styling variant of the existing notice surface consuming existing tokens, not a new primitive; `max-height: min(85dvh, 640px)` is a viewport-derived cap, not a spacing token.
- No change to consent RPCs, storage format, or consent-client serialization.
- No change to analytics gating (`applyAnalyticsConsent`, `loadPostHog`, Clarity injection).
- No checkout, cart, or payments.
- No rollback of local decline to granted on server failure.
- No persistent dismissal across sessions (dismissal stays per-mount).
- No full funnel dashboards, cross-tab sync, or Clarity identity reset (deferred to Phase 2). No *new* cross-tab sync mechanism (BroadcastChannel) — the existing `storage` event listener in `consent-provider.tsx` already re-syncs across tabs; Phase 2 may upgrade to BroadcastChannel only if storage events prove insufficient. The four brainstorm proposals (reconciliation loop with exponential backoff, BroadcastChannel cross-tab sync, chunk prefetch via `requestIdleCallback`, engagement-gated prompt) are rejected: the reconciliation loop is unnecessary because the provider already performs a passive mount-time server-truth merge and a background retry loop introduces failure-loop risk; BroadcastChannel duplicates existing sync; chunk prefetch depends on the dropped dynamic-import claim; engagement-gated prompt would defer a legally-required prompt indefinitely and re-introduce accept-wall risk.

## Risks & Mitigations

- **Consent bypass before grant.** Risk: a future change calls `loadPostHog()` or injects Clarity before `ANALYTICS === "granted"`. Mitigation: a unit test asserting `applyAnalyticsConsent` does not call `loadPostHog` when `ANALYTICS === "declined"`/`"unknown"` (using the exported `POSTHOG_INIT_PRIVACY` const), plus the existing exported const that tests assert.
- **Local/server desync on "Only necessary" failure.** Risk: local decline persists while the server never records it. Mitigation: local decline is never reverted to granted; the dialog stays open with notice C and a Retry with no attempt limit; `applyAnalyticsConsent` already gates tracking on local state, so tracking stays off regardless.
- **Focus-escape / focus-restore failure on native `<dialog>`.** Risk: native `showModal()` focus management may not land on the intended element or may not restore focus correctly. Mitigation: explicit `tabIndex={-1}` on the title plus `titleRef.current?.focus()` in the open effect; standardized `triggerRef` plus `requestAnimationFrame` restore (matching `Sheet.tsx`), dropping the `previous`-ref path; verified by the Playwright keyboard test.
- **Backdrop/top-layer CSP or visual violations.** Risk: native `::backdrop` styling may violate the locked canvas or CSP. Mitigation: `::backdrop` uses a neutral black scrim `rgba(0,0,0,0.45)` with `blur(12px)`. Note the divergence from the first draft's `rgba(255,255,255,0.12)` + `blur(20px)`: that frosted value is DESIGN.md's rule for elements sitting *on top of video*, and DESIGN.md also forbids glassmorphism on solid backgrounds. This dialog is a modal over the page canvas, not over video, so a white veil would both misapply the rule and read as glassmorphism on a solid surface. The dark scrim is the correct application; `verify:css` and visual regression cover it.
- **Hashed user-id privacy in route logging.** Risk: SHA-256 of a low-entropy user id is not a privacy guarantee without a salt. Mitigation: log only purpose/action/hashed-id/latency; exclude consent payloads and any PII beyond the hashed user id; use a salted hash or truncate to limit reversibility.
- **Two-persistence-path retry duplication.** Risk: retry logic implemented twice with divergent notice/attempt semantics. **Decision: duplication accepted, with ownership assigned** (the second option this risk allowed). The two paths are `applyOutcome` (grant / save-choices, `save()`) and `rejectAll` (Only necessary), both in `PreferencesDialog.tsx`. A shared wrapper is the wrong shape here because the *wire* actions genuinely differ: the grant path sends `{purpose, action:"grant"}` and the reject path sends `deny` for an undecided purpose but `withdraw` for an already-granted one, and collapsing them would erase that audit distinction. What must stay identical is the *outcome* contract, and it does: both set `retryOf` to the user's actual intent (`"all"`/`"choices"`/`"reject"`) so Retry replays the same intent rather than degrading an Accept into a withdrawal, both set the same notice codes (`A` guest / `B` server confirmed / `C` server failed), both never revert a local decline to granted, and both are guarded by the same `retrying || saving` in-flight check (`handleRetry`). Ownership: any change to notice semantics or retry limits must be applied to BOTH paths in the same commit; `PreferencesDialog.test.tsx` covers each path separately so a divergence fails a test rather than shipping.
- **Native `<dialog>` browser support.** Risk: older browsers lack `showModal()`. Mitigation: the codebase already uses native `<dialog>` in `Sheet.tsx` with the same pattern, so support is already assumed. The `onCancel`/`onClick` handlers are added explicitly to avoid default-close desync.
- **Native `<dialog>` test semantics in jsdom.** Risk: vitest (jsdom) does not implement `showModal()`/`close()` or focus containment. Mitigation: mock `HTMLDialogElement.prototype.showModal`/`close` in unit tests (or move containment/focus assertions to Playwright). The existing suite's backdrop-click and Escape assertions are migrated.
- **Visual baseline churn.** Risk: backdrop, focus, and scroll changes update Playwright baselines. Mitigation: this is an intentional redesign; follow the `:update` plus per-PNG inspection plus commit-baselines-in-same-commit protocol. Zero *unintended* updates.
- **CSS token/primitive creep.** Risk: new classes (`lg-dialogNotice`, tertiary link) introduce unapproved styling. Mitigation: every new class is a styling variant consuming existing `src/design-system` tokens; no new tokens, primitives, or z-index entries. `verify:css` and `verify:illustrations` gates run in pre-commit and CI.
- **Replay-resurrection on stale server truth.** Risk: mount-time merge re-grants Replay from a stale server row even when Analytics is declined. Mitigation: Replay-dependency enforcement runs *after* the server-truth merge resolves (gate on a resolved flag); the merge applies the dependency (if Analytics resolves to declined, treat Replay as declined regardless of the server row). Scoped as local-only with a documented limit (no RPC change).

## Open Questions (Resolved)

All five brainstorm open questions are resolved (full rationale in `.egm/cookie-consent-popup/concepts_brief.md`, repo-relative path inside the project working directory):

- Q1 (retry vs. rollback): retry-not-rollback; keep local decline active. Retry with no attempt limit, with an in-flight concurrency guard.
- Q2 (collapsible necessary list): dropped unless viewport testing proves overflow; prefer `max-height` plus internal scroll.
- Q3 (focus target): focus the dialog title (`<h2>` with `tabIndex={-1}`), not the accept CTA.
- Q4 (persist dismissal): dropped; keep ephemeral (per-mount).
- Q5 (trap implementation): native `<dialog>` mirroring `Sheet.tsx`.

## Critical User Journeys (CUJs)

### CUJ 1: First visit, undecided user sees the dialog

- **Given:** a guest or signed-in user with no consent decision for either purpose, PostHog key present, not on a credential/onboarding/legal-settings route, no blocking policy update pending.
- **When:** the app mounts and 700 ms elapse after consent state resolves.
- **Then:** the dialog appears; no PostHog or Clarity script loads; no `ph_`/`_clck`/`_clsk` cookies exist; focus moves to the dialog title; Escape, backdrop click, or the close button dismisses without persisting a decision. (Notice A/B/C are informational messages shown after a failed persist; notice A = guest local-persist failure, notice B = authenticated local-persist failure with server success, notice C = both failed.)

### CUJ 2: User accepts all

- **Given:** the dialog is open.
- **When:** the user clicks "Accept all".
- **Then:** both purposes are granted locally and on the server; the dialog dismisses; on the next page load PostHog and Clarity load (Clarity replay only if both purposes granted).

### CUJ 3: User chooses "Only necessary"

- **Given:** the dialog is open.
- **When:** the user clicks "Only necessary" (the tertiary text link).
- **Then:** both purposes are declined locally and on the server; the dialog dismisses; tracking stays off. On server failure the dialog stays open with notice C and a Retry button (no attempt limit, with in-flight guard); local decline is never reverted to granted.

### CUJ 4: User chooses "Only necessary", server fails

- **Given:** the dialog is open and the server is unreachable.
- **When:** the user clicks "Only necessary".
- **Then:** both purposes are declined locally (tracking stays off); the dialog stays open with notice C and a Retry button; clicking Retry re-attempts the server write; on success the dialog dismisses; local decline is never reverted to granted.

### CUJ 5: User saves mixed choices

- **Given:** the dialog is open.
- **When:** the user toggles Analytics on and Replay off, then clicks "Save choices".
- **Then:** Analytics is granted, Replay is declined, locally and on the server; the dialog dismisses. Replay cannot be saved granted while Analytics is declined (enforced in state: `grantReplay = analytics && replay`, auto-cleared on Analytics toggle off and on mount when Analytics is off).

### CUJ 6: Keyboard-only user

- **Given:** the dialog is open.
- **When:** the user navigates with Tab, Shift+Tab, Escape, and Enter.
- **Then:** focus stays trapped inside the dialog (native `showModal()` containment); Tab wraps from last to first focusable; Shift+Tab wraps from first to last; Escape dismisses (via `onCancel` with `preventDefault` plus `setDismissed`); Enter activates the focused button; focus restores to the previously focused element captured on open (falling back to `document.body`).

### CUJ 7: Already-decided user

- **Given:** a user with both purposes already decided.
- **When:** the app mounts.
- **Then:** the dialog does not appear on first paint; no flash. The `<dialog>` element is still rendered (unconditionally) but `showModal()` is not called; `node.open === false`.

## Technical Plan (Architecture)

### Summary

Convert `PreferencesDialog` from a hand-rolled overlay (`div[role="dialog"]` with a manual backdrop `div`, body-overflow lock, and bespoke Tab trap) into a native `<dialog>` opened via `showModal()`, mirroring the existing pattern in `src/lib/ui/Sheet.tsx` (cancel/backdrop/focus-restore/scroll-lock). Style with existing `src/design-system` tokens and the native `::backdrop` pseudo-element (a neutral black scrim `rgba(0,0,0,0.45)` plus `blur(12px)` — not the video-overlay frosted value, see Risks & Mitigations). Resolve the Replay-requires-Analytics dependency in state and copy across all three consent surfaces. Add Retry with no attempt limit for "Only necessary" server-persist failure. Reconcile docs in the same PR. No new dependencies, tokens, primitives, or z-index entries.

### Component and data flow

```
ConsentProvider (wraps app)
  └─ <PreferencesDialog /> (rendered unconditionally; always renders <dialog>)
       └─ <dialog ref className="lg-consent lg-dialog" …>
            ├─ title (tabindex="-1", <h2>, focus target on open) + intro (cookie/privacy links)
            ├─ body (max-height: min(560px, 70dvh), internal scroll)  [single governing value; matches native.css]
            │   ├─ 3 locked "strictly necessary" rows (NECESSARY_KEYS: sign-in & security, remembering choices, keeping the app running)
            │   ├─ Analytics toggle (role=switch)
            │   ├─ Replay toggle (role=switch, disabled when Analytics off; auto-clear on Analytics off and on mount)
            │   ├─ minor note (corrected copy)
            │   └─ error (role=alert, lg-dialogError) / notice (role=status, lg-dialogNotice)
            └─ actions: Accept all (primary vermillion) | Save choices (secondary)
                        Only necessary (tertiary text link, reusing lg-consentLink)
            └─ fine print: Settings | Privacy policy
            └─ jurisdiction line

State machine (unchanged core + Retry):
  armed (700ms timer) + stateResolved (legalStatus !== undefined) + !dismissed + !policyUpdatePending
  + !isHiddenConsentPage(pathname) + analyticsEnabled (NEXT_PUBLIC_POSTHOG_KEY present) + !trackingDecided
  → show
  show → if (!node.open) node.showModal(); focus title (titleRef.current?.focus())
  !show → if (node.open) node.close()
  onCancel → preventDefault(); setDismissed(true)
  onClick (backdrop) → if (e.target === e.currentTarget) setDismissed(true)

Persistence:
  Accept all / Save choices → decide()/setPurpose() local → persistServer/persist (batched) server
  Only necessary → syncLocal(false) all purposes → bespoke fetch (deny for unknown, withdraw for granted) + Retry (no attempt limit, in-flight guard)
                  → on failure: keep local decline, show notice C + Retry
  Local fail, server ok → dismiss + notice B
  Both fail → stay open + notice C + Retry
  Replay auto-clear: on mount and on Analytics toggle off, if Analytics off → setReplay(false) (runs AFTER server-truth merge resolves)
  Save choices: grantReplay = analytics && replay (re-derived before persist)
  Accept all: both true
  Invariant enforced in provider's setPurpose/decide via shouldEnableReplay() (defense in depth)
```

### Files changed

#### 1. `src/features/legal/PreferencesDialog.tsx` (Modify)

- **Container:** replace the outer `div[role="dialog"]` plus `lg-consentBackdrop` div with a single `<dialog className="lg-consent lg-dialog" ref={dialogRef}>`. Keep `role`, `aria-modal`, `aria-labelledby`, `aria-describedby`. Add `onCancel` handler (`e.preventDefault(); setDismissed(true)`) and `onClick` backdrop guard (`if (e.target === e.currentTarget) setDismissed(true)`). Open via `showModal()` in a `useEffect` keyed on `show` (guarded by `if (!node.open)`); close on cleanup (`if (node.open) node.close()`). Remove the now-unused `.lg-consentBackdrop` rule from `native.css` (dead CSS after native `::backdrop` conversion).
- **Focus:** add `tabIndex={-1}` to the title element (`#lg-dialog-title`, as an `<h2>`); move initial focus there via `titleRef.current?.focus()` in the open effect. Remove the manual Tab-trap effect (native `showModal()` provides containment). Standardize focus restore on `triggerRef` plus `requestAnimationFrame` (matching `Sheet.tsx`), dropping the `previous`-ref path. Restore target: previously focused element captured on open, falling back to `document.body`.
- **Scroll lock:** retain `document.body.style.overflow = "hidden"` on open. (Native `showModal()` makes the document inert, which prevents scrolling in supporting browsers; the lock is belt-and-suspenders for older browsers. Justified.)
- **Replay dependency:** disable the Replay toggle when Analytics is off; add helper text "Requires Analytics". Auto-clear Replay on mount and on Analytics toggle off (`setReplay(false)`). "Save choices" derives `grantReplay = analytics && replay`; "Accept all" forces both true. Never persist a grant that cannot take effect. Auto-clear runs after the server-truth merge resolves (gate on a resolved flag).
- **Only necessary:** keep the existing bespoke fetch path (per-purpose `deny` for unknown, `withdraw` for granted) to preserve audit semantics; add a Retry button (no attempt limit) on notice C with an in-flight guard (disable or show pending while `persist`/`persistServer` is awaiting; re-enable on settle). No cap; no new state machine. Retry re-invokes the same fetch.
- **Retry state machine:** (a) local ok → dismiss; (b) local fail, server ok → dismiss + notice B; (c) both fail → stay open + notice C + Retry (no attempt limit, in-flight guarded).
- **Notice styling:** use `lg-dialogError` (role=alert) for errors and `lg-dialogNotice` (role=status) for informational notices. `lg-dialogNotice` is a styling variant consuming existing tokens (mapped in `native.css`), not a new primitive.
- **CTA hierarchy:** "Accept all" stays primary vermillion; "Save choices" secondary; "Only necessary" becomes a tertiary text link (reuse `lg-consentLink`).
- **Minor note copy:** "You are under 18. Analytics, session replay stay off for your account."
- **Intro/body:** keep body scrollable with `max-height: min(560px, 70dvh)` (single governing value, matching the existing `native.css` cap; `560px` is the committed card height, `70dvh` the viewport-relative cap) and internal scroll. Keep necessary-items list always expanded unless viewport testing proves overflow.
- **Aria:** `aria-labelledby="lg-dialog-title"`, `aria-describedby="lg-dialog-intro"`, `aria-modal="true"` (unchanged).
- **Test migration:** (a) backdrop-click tests target the dialog element via `e.target === e.currentTarget` or dispatch a click on the dialog; (b) Escape tests use the `cancel` event or a native close; (c) `screen.findByRole("dialog")` queries assume the element is open — closed dialogs have `open === false`; (d) mock `HTMLDialogElement.prototype.showModal`/`close` in jsdom as needed.

#### 2. `src/providers/consent-provider.tsx` (Modify)

- Keep `<PreferencesDialog />` rendered unconditionally (the dialog returns its `<dialog>` element; `showModal()` is gated by `show`). Do NOT dynamic-import — the chunk is small and the eligibility gate lives inside the dialog; dynamic-import would require lifting `shouldShowPreferences` into the provider, which is out of scope.
- Enforce the Replay-requires-Analytics invariant in `setPurpose`/`decide` (defense in depth) using `shouldEnableReplay()` from `src/services/analytics.ts`, so no caller can persist an ineffective grant. Push a promise into `persistPromises` (the existing ref in `consent-provider.tsx`) so "Only necessary" outcomes are observable via `awaitServerPersist()`; `rejectAll` currently uses direct `fetch` and is invisible to `awaitServerPersist`. Mechanism: expose a `trackPersist(promise)` method on the context that pushes into `persistPromises`, called by the dialog's bespoke fetch path.

#### 3. `src/app/legal/cookies/CookiesClient.tsx` (Modify)

- Correct the Replay category description in both sites: the `CATEGORIES` array and the `useContent` fallback map. New copy: "Records anonymized screen interactions (clicks and scrolling) to help us find and fix bugs. Requires Analytics." Remove "Session replay is currently disabled app-wide; you will be notified if this changes."
- Enforce Replay-requires-Analytics in the toggle: disable the Replay toggle when Analytics is off; auto-clear on Analytics toggle off and on mount (after server-truth merge resolves); `toggle` re-derives `grantReplay = analytics && replay` before persisting.

#### 4. Settings consent page (`/settings/legal/consent`) (Modify)

- Enforce Replay-requires-Analytics in the toggle UI (same as CookiesClient): disable Replay when Analytics off; auto-clear on Analytics toggle off and on mount (after server-truth merge resolves); re-derive before persisting.

#### 5. New/changed tests (Create or Modify)

- `src/features/legal/PreferencesDialog.test.tsx` (Modify): migrate existing assertions (backdrop click → dialog click, Escape → cancel event, focus restore). Add: Replay-dependency test, no-flash test for decided users, Retry-on-failure test (mocked server failure keeps dialog open with Retry; local decline stays active), mount/state-sync auto-clear test.
- `tests/e2e/consent.spec.ts` (Modify): add keyboard test (Tab wrap, Shift+Tab wrap, Escape dismiss, Enter on focused button, focus restore to trigger). Add axe a11y audit at desktop and one mobile viewport (320x568). Add no-flash test for decided users. Add dependency-enforcement test on CookiesClient and settings page.
- Unit test: `applyAnalyticsConsent` does not call `loadPostHog` when `ANALYTICS === "declined"`/`"unknown"` (using the exported `POSTHOG_INIT_PRIVACY` const).
- Visual regression: `npm run test:visual` with zero unintended baseline updates; intentional pixel changes (native dialog conversion) follow the `:update` plus per-PNG inspection plus commit-baselines-in-same-commit protocol.

#### 6. `src/app/api/legal/consent/route.ts` (Modify, minimal)

- Add structured logging following the existing console-tag convention (e.g., `[legal-consent]`): success/failure, purpose, action, hashed user id (SHA-256 of the user id from `requireAuth()`), latency. The log excludes consent payloads and any PII beyond the hashed user id (purpose/action/hashed-id/latency only). No AuditLog schema change, no RPC change, no migration. The `AuditLog` row continues to be written by the existing RPCs.
- Remove `requestId` from the route body parsing (client stops sending it; the route never parsed it — already absent, stated for clarity).

#### 7. Documentation (same PR)

- `src/features/native/native.css` (Modify): define `lg-dialogNotice` (role=status) as a styling variant consuming existing tokens; remove the now-unused `.lg-consentBackdrop` rule (dead CSS after native `::backdrop` conversion); reconcile `max-height` to the single governing value `min(560px, 70dvh)`.
- `docs/uiux-spec/03-main-interactions.md` section 26.1: remove "Policies to accept list", "hidden close button while blocking items pending", and "cannot be dismissed while blocking policies pending". Update row 3 to "Requires Analytics". Mark remaining rows as verified against shipped code (add a "Source: code" note where helpful).
- `AGENTS.md`: remove the claim that PreferencesDialog renders a policy list and cannot be dismissed during pending required policies.

### Data flow (unchanged invariants)

- Consent state: `consent-client.ts` localStorage (`getnayi-consent:ANALYTICS`, `getnayi-consent:OPTIONAL_TRACKING`) is the local mirror; `user_consents` table is server truth; provider merges server truth on load with timestamp-aware conflict resolution.
- Analytics gating: `analytics.ts` loads PostHog/Clarity only when `ANALYTICS === "granted"`; replay requires both purposes; Clarity keeps `ad_Storage: "denied"`.
- CSP: unchanged; no new origins.

### Migration and compatibility

- No DB migration, no RPC change. Route payload change: `requestId` removed from accepted body (was never parsed — no breaking change for any client that sent it, since it was ignored). Component refactor with revert as a commit-set revert (files: `PreferencesDialog.tsx`, `consent-provider.tsx`, `CookiesClient.tsx`, settings consent page, `route.ts`, `native.css`, tests, docs). Visual baselines regenerated under `:update` must be reverted together.
- Legacy consent records (bare strings) continue to upgrade lazily in `parseRecord`.
- Native `<dialog>` conversion: always render the element; drive open from `show`; guard `showModal()` against double-open; preserve `armed`/`stateResolved`/`policyUpdatePending`/`isHiddenConsentPage` gating. `tabIndex={-1}` on title (`<h2>`) plus explicit `.focus()`.

## Alternatives Considered

### Alternative A: Full rebuild with Astryx runtime and token adoption

- **Pros:** Access to a polished design system with built-in accessibility.
- **Cons:** Introduces a second token vocabulary competing with `src/design-system`; requires Theme/LinkProvider context; adds a supply-chain dependency; CSP blocks external stylesheets; conflicts with the locked design invariant (pure black canvas, vermillion accent, Geist).
- **Reason for Rejection:** Accessibility mechanics are available from the platform (native `<dialog>`, already used in `Sheet.tsx`) at zero cost. Astryx is an external design-system runtime; adopting its tokens would violate the locked design system. Astryx is a reference, not a dependency.

### Alternative B: Extend the bespoke hand-rolled focus trap

- **Pros:** Minimal code change; keeps the existing `div` structure.
- **Cons:** The current trap is partial (wraps only at exact first/last focusable, no escape-recovery, no inert background). Extending it re-implements what the platform provides and remains fragile.
- **Reason for Rejection:** Hand-rolled trap is the root cause of gap 2; platform-provided semantics (native `<dialog>`) are strictly better and free.

### Alternative C: Use Radix Dialog instead of native `<dialog>`

- **Pros:** Headless, token-authoritative, provides scroll-lock and richer ARIA.
- **Cons:** `@radix-ui/react-dialog` is not installed in `node_modules` and is imported nowhere in `src/`. Treating it as a zero-cost fallback is speculative; adopting it requires an explicit dependency-add decision.
- **Reason for Rejection:** Native `<dialog>` is sufficient (already used in `Sheet.tsx` with the same pattern). Radix is rejected on supply-chain and verification cost; native is the primary path.

### Alternative D: Unify "Only necessary" onto `decide(false)` / `setPurpose`

- **Pros:** Simpler code path; reuses the provider's retry logic.
- **Cons:** `decide(false)`/`setPurpose` only ever sends `"withdraw"`. Previously-undecided purposes would get a spurious `WITHDRAW_CONSENT` audit entry instead of a `DENIED` record, corrupting "did this user ever deny?" queries.
- **Reason for Rejection:** Audit-log semantics regression. Pin "Only necessary" to the existing bespoke fetch path (preserving deny/withdraw distinction) and add retry on top. (This decision is the reason the batched `persist` path is NOT used for "Only necessary".)

### Alternative E: Roll back local decline to granted on server failure

- **Pros:** Local and server state stay in sync.
- **Cons:** Re-enables tracking while the server says declined; couples consent-client, provider, and analytics gating in a rollback state machine; risk of tracking flash.
- **Reason for Rejection:** Privacy regression. Keep local decline active on failure; show notice C plus Retry. Never rollback to granted.

### Alternative F: Persist dismissal across sessions

- **Pros:** Undecided users would not be re-prompted on every mount.
- **Cons:** Requires a new localStorage key or a new field on `ConsentRecord` (breaking legacy records); contradicts the "no storage format change" non-goal; cross-tab sync gap.
- **Reason for Rejection:** Contradicts non-goal. Keep dismissal per-mount. Re-prompting undecided users is the intended consent prompt.

### Alternative G: Collapsible "strictly necessary" list

- **Pros:** Reduces density on short viewports.
- **Cons:** Adds state and animation complexity; visual baseline churn; unproven need.
- **Reason for Rejection:** You aren't gonna need it. Prefer `max-height` plus internal scroll. Revisit only if viewport testing proves overflow.

### Alternative H: Full funnel dashboards, cross-tab sync, Clarity identity reset

- **Pros:** Complete observability and cross-device consistency.
- **Cons:** Large scope; Clarity has no web reset API; high risk relative to value.
- **Reason for Rejection:** Deferred to Phase 2. Minimum viable is route-level structured logging. Cross-tab sync already works via the existing `storage` event listener in `consent-provider.tsx` (no new mechanism needed).

### Alternative I: Four brainstorm proposals (reconciliation loop, BroadcastChannel, chunk prefetch, engagement-gated prompt)

- **Pros:** Each addresses a real (but non-blocking) concern.
- **Cons:** Reconciliation loop is unnecessary because the provider already performs a passive mount-time server-truth merge, and a background retry loop introduces failure-loop risk (TRIZ pattern #9 trade-off). BroadcastChannel duplicates the existing `storage` event sync. Chunk prefetch depends on the dropped dynamic-import claim. Engagement-gated prompt would defer a legally-required prompt indefinitely and re-introduce accept-wall risk.
- **Reason for Rejection:** All four are out of scope for this hardening. Rejected with the Non-Goal citation.

## Verification Plan

- **Compilation/Build:** `npm run build` (in temp copy per OneDrive `.next` guidance).
- **Type Check:** `npm run typecheck`.
- **Lint:** `npm run lint`.
- **CSS Gate:** `npm run verify:css`.
- **Illustration Gate:** `npm run verify:illustrations`.
- **Token Gate:** `npm run verify:tokens`.
- **Visual Regression:** `npm run test:visual` (zero unintended baseline updates; native-dialog conversion is an intentional redesign — follow `:update` plus per-PNG inspection plus commit-baselines-in-same-commit).
- **Unit Tests:** `npm test` (jsdom; mock `HTMLDialogElement.prototype.showModal`/`close` as needed).
- **E2E/Integration:** Playwright keyboard (Tab wrap, Shift+Tab wrap, Escape, Enter, focus restore), a11y (axe) at desktop and one mobile viewport (320x568), Replay/Analytics dependency, no-flash for decided users, Retry-on-failure (mocked server failure keeps dialog open with Retry; local decline stays active), mount/state-sync auto-clear test, dependency-enforcement test on CookiesClient and settings page. Declined-state network assertion is local/manual or stubbed (not CI-gated); plus a unit test asserting `applyAnalyticsConsent` does not call `loadPostHog` when `ANALYTICS === "declined"`/`"unknown"`.
- **CSP Verification:** dev run with CSP header present; zero console violations on open/close/backdrop/Escape/Tab/Accept/Save/Only-necessary.
- **Manual:** viewport screenshots at committed visual-test viewports, landscape, and 200% zoom (only if a gap is found).

## Verification Results

All items run against the final working tree. Every one passed.

| Item | Command / spec | Result |
|---|---|---|
| Build | `npm run build` in `%LOCALAPPDATA%\Temp\opencode\buildcheck` (OneDrive `.next` guidance) | pass, exit 0 |
| Type check | `npx tsc --noEmit` | pass, 0 errors |
| Lint | `npm run lint` | 0 errors, 71 warnings (all pre-existing repo-wide) |
| CSS gate | `npm run verify:css` | 27 stylesheets clean |
| Illustration gate | `npm run verify:illustrations` | 1181 files clean |
| Token gate | `npm run verify:tokens` | clean |
| Unit tests | `npm test` | 185 files / 1622 tests, 37 admin files / 366 tests, 22, 64 — all pass |
| Visual regression | `npm run test:visual` | 20 passed, 12 skipped, **0 baseline updates** |
| Viewport acceptance | `tests/e2e/consent-viewport.spec.ts` | 7/7 pass (bottom-anchoring asserted) |
| Keyboard + axe | `tests/e2e/consent-a11y.spec.ts` | 6/6 pass |
| CSP | `tests/e2e/consent-csp.spec.ts` | 6/6 pass |

**The 12 visual skips are not a coverage gap.** `visual/playwright.visual.config.ts` forces `NEXT_PUBLIC_POSTHOG_KEY: ""` so snapshots stay deterministic and match the CI baselines, which also have no key. The dialog therefore never renders in the visual suite by design; `consent-viewport.spec.ts` is what covers its layout, at the exact viewports Goal 1 names.

### Real defects found by the viewport spec (both fixed in the same change)

**1. Unreachable action at 320x360.** The intro paragraph sat *outside* `.lg-dialogBody`. Because the dialog's height is capped with only the head and action bar as fixed chrome, the intro consumed the budget the scroll container needed and pushed **"Only necessary" out of the clipped box**: the button was painted outside the dialog's visible area and could not be clicked. Moving the intro inside `.lg-dialogBody` so it scrolls with the body fixed it.

**2. Unreadable body at 320x360 (found while checking fix 1).** With the buttons reachable, measurement showed the scroll container was only **8-14px tall**. The two `lg-dialogFine` footer paragraphs were still fixed chrome, and `max-height: min(560px, 70dvh)` gives just 252px on a 360px-tall viewport while the head plus a wrapping three-button action bar plus fine print consumed ~236px. The buttons worked, but the user could not read a single line of what they were consenting to — indefensible on a legal consent surface, and invisible to the "are the buttons clickable" assertion that had just passed. Two changes fixed it:
   - the fine print moved inside `.lg-dialogBody`, so only head and actions are fixed chrome (~236px → ~146px);
   - the height cap gained a floor: `min(560px, max(70dvh, 340px), calc(100dvh - 24px))`. The floor is a no-op at 568px and taller (70dvh is already ≥398px there) and only lifts genuinely short viewports, where 70dvh discards 108px of usable height. The `calc(100dvh - 24px)` term keeps a tiny viewport from being overfilled.

   Measured body height at 320x360: **8px → 98px**. Desktop, tablet and 320x568 measurements are unchanged (166 / 174 / 160px), confirming the floor does not alter normal layouts. The viewport spec now asserts `bodyHeight > 80` at every case, so a thin-body regression fails a test instead of shipping.

This is exactly the class of bug Goal 1's acceptance criterion exists to catch — invisible to every other gate, because it only appears at a short viewport with the dialog open.

### Real defect found by the placement assertion (fixed 2026-11-27)

**3. The card rendered pinned to the TOP of the viewport at every size.** Converting to a native `<dialog>` introduced a regression the original viewport spec could not see. A modal `<dialog>` carries `inset-block-start: 0` from the UA stylesheet. The card specified `bottom: 88px` (mobile) but never `top`, so the box was over-constrained — top, height and bottom all specified — and per CSS the browser **drops `bottom`**, leaving the card anchored to the top edge. Measured at 375x667: `top: 0`, `bottom: 467`, computed `top: 0px` with `bottom: 88px` silently ignored.

The original spec still passed, because it only asserted that the box *fit inside* the viewport — which a top-pinned card does. Placement needed its own assertion.

Fix: `top: auto` + `margin: 0` on `.lg-consent`, with the per-breakpoint offset moved into `--lg-consent-bottom` so the height cap can subtract it. Verified after: 320x568 → top 82 / bottom 480 (88px clear), 375x667 → 112/579, tablet → 20px, desktop → 24px.

**4. Short viewports then lost their readable body.** Bottom-anchoring consumed the 88px nav offset, so at 320x360 only 260px remained above the nav while fixed chrome needs ~236px — a 22px scroll strip. The earlier "98px" reading was measured while the card was *still top-pinned and overlapping the nav*, so it was never a real measurement of a correctly-placed card. Fixed with `@media (max-height: 430px) { --lg-consent-bottom: 12px }`: on a 360px-tall screen the card extends over the nav bar, which is inert behind a modal backdrop, trading zero function for readable legal copy. Body height back to **98px**, and normal viewports are untouched (88/20/24 unchanged).

`consent-viewport.spec.ts` now asserts `gapBottom > 0` and `top > 0` at every case, so a top-pinned card fails a test instead of shipping.

### Emulation note: 200% zoom

The zoom case is emulated by halving the CSS viewport (320x360), not by setting CSS `zoom` on the root. Root `zoom` scales `getBoundingClientRect` for `position:fixed` elements in a way that does not match real browser zoom and produced a false failure on the first attempt; real browser zoom at 200% genuinely lays out at the halved viewport size, which is what the test measures.

### Focus-trap assertion note

Chrome parks focus on `<body>` as the transient wrap point between the last and first control inside a modal dialog. The a11y spec therefore asserts the thing that actually matters — focus never lands on a focusable control in the page *behind* the modal — rather than requiring `activeElement` to always be a descendant of the dialog. Likewise the focus-restore test asserts focus is not stranded on a removed element rather than restoring to a trigger, because this dialog auto-opens on mount and has no user trigger to return to.

--------------------------------------------------------------------------------

<!-- Provenance: Indicates initial structural drafting via EGM. -->

*Drafted with EGM*