# Cookie consent popup audit

**Scope:** live https://www.getnayi.com/ in a fresh browser session; source implementation and tests under src/features/legal/PreferencesDialog.tsx, src/features/legal/consent-gate.ts, src/features/native/native.css, src/providers/consent-provider.tsx, src/lib/consent-client.ts, and src/services/analytics.ts. Read-only audit; no project files changed.

## Summary

The consent preferences dialog is mounted globally and was visible on the fresh live homepage in the measured desktop browser session. Its content and placement worked at the tested viewport (1000 × 700): it appeared after the app resolved its consent state, the body was locked against background scrolling, and the dialog, actions, footer links, and switches were within the viewport. Local storage had no consent keys, and neither PostHog nor Clarity was loaded before consent. Follow-up live checks did not reproduce a fresh-visit popup: another session used the existing Chrome profile/auth context and already had declined local consent entries and a PostHog cookie. A temporary local-only attempt to set consent keys to `unknown` was overwritten on reload by the existing declined state. No consent choice was submitted, and the original tab's consent state was left untouched. This does not provide responsive or independent first-visit evidence.

**Verdict:** desktop placement passed for this session; not a full responsive/accessibility pass. Main gaps are short-viewport behavior, keyboard/focus robustness, unclear behavior on persistence errors, and conflicts between project documentation and shipped behavior.

## Disposition (2026-11-27)

All five Major findings were closed by the consent-dialog hardening shipped in `a828f8e1..7431c333`. Evidence per finding:

| Finding | Status | Evidence |
|---|---|---|
| Mobile bottom offset needs real-device verification | **Closed — not a defect.** Measured at 320x568 on `/feed`: dialog bottom 398px, nav top 505px — the card clears the nav by 107px, no overlap or occlusion. The 88px offset is a deliberate clearance for the 63px nav + safe-area inset, not a guess. | `tests/e2e/consent-viewport.spec.ts` |
| Short viewports and content density unverified | **Closed — and it found two real bugs.** At 320x360 the intro pushed "Only necessary" out of the clipped box (unclickable) and the scroll body was 8-14px tall. Both fixed; body is now 98px at 320x360 and the spec asserts `bodyHeight > 80` at every viewport. | `tests/e2e/consent-viewport.spec.ts` (7/7) |
| Keyboard and focus handling unverified | **Closed.** Converted to a native `<dialog>` + `showModal()`, so the browser owns the focus trap. Keyboard traversal, focus containment and focus restoration are asserted, and axe (wcag2a/2aa/21a/21aa) reports zero violations. | `tests/e2e/consent-a11y.spec.ts` (6/6) |
| Reject-all persistence failure has no recovery | **Closed.** Server failure now keeps the dialog open with a notice and a **Retry** action (no attempt limit, in-flight guarded) that replays the user's actual intent. Local decline is never rolled back to granted. | `PreferencesDialog.test.tsx`, design doc CUJ 4 |
| Project specification conflicts with implementation | **Closed.** `docs/uiux-spec/03-main-interactions.md` §26.1 and `AGENTS.md` were already reconciled; the remaining stale claims in `03-main-interactions.md` §1.3 row 6 and `02-screens-inventory.md` §1.6 were corrected on 2026-11-27, along with the §1.5 Radix-portal and `01-design-tokens.md` `.ui-sheet-overlay` descriptions. | this file's commit |
| Nit — live evidence covers only desktop | **Accepted, unchanged.** The rendered-viewport coverage now exists in the three e2e specs above; cross-tab and authenticated server-sync behaviour remains covered by unit tests, not live evidence. | — |

## Evidence and status

- ConsentProvider wraps the app provider tree and renders PreferencesDialog, so the UI is not limited to one route.
- shouldShowPreferences makes it eligible only when the PostHog key exists, consent state has resolved, both purposes remain undecided, and the route is not hidden. It hides on credential/onboarding/legal-settings pages and yields to a blocking policy-update dialog. The 700 ms timer is a minimum delay, not a guaranteed appearance time; provider/status resolution can extend it.
- Live fresh visit: popup appeared with title, cookie/privacy links, necessary-use reasons, Analytics and Session replay switches, Accept all / Save choices / Reject all, and Settings/Privacy links. At observed 1000 × 700 viewport the card measured 480 × 490 at x=504,y=198; all three action buttons and fine-print links fit.
- Fresh browser showed no getnayi consent localStorage keys and no PostHog/Clarity scripts or globals before a decision.
- Browser session was resized by desktop during inspection (1000×700 to 912×670), after which the dialog was no longer present. We did not establish whether this was a choice, route/state change, or browser-side event. Do not count it as a mobile/tablet test. The second live session was also not an independent first visit and did not establish popup positioning at any viewport.
- Browser console had unrelated feed/API 401/404 responses; these do not establish a consent-popup fault.
- Source CSS defines mobile (left/right 12 px, bottom 88 px + safe inset, max 70dvh), tablet (right 16 px, bottom 20 px), desktop (right/bottom 24 px) and yields while selected bottom sheets are active. It uses z-index 30, backdrop at 29. The token ladder has 40 nav, 50 sheets, 60 toast, 9999 critical; the consent is intentionally below higher overlay classes except for the explicit sheet-yield rule.
- Final dialog max-height is min(560px,70dvh) at every breakpoint, overriding earlier 320/300px tablet/desktop values. Body contents can scroll internally; header, actions and fine print sit outside the scroll body.

## Findings

### Major — mobile bottom offset needs real device/safe-area verification

Mobile anchors the dialog 88 px above the bottom plus the safe-area inset, rather than tying it to measured bottom chrome height. This can leave excess space or overlap/obscure content when actual chrome height differs, especially short landscape screens and browser UI/safe-area combinations. Test real/emulated devices at 320×568, 360×640/844, and landscape; measure card bounds relative to bottom nav and confirm no action is hidden.

### Major — short viewports and content density are not verified

The card contains a title, intro, three necessary rows, two purpose descriptions, three actions, and two footer rows. It is capped at 70dvh on mobile and only .lg-dialogBody scrolls; at small/short viewports the fixed action/footer area may leave little room for the purpose descriptions. Tablet/desktop also resolve to a 70dvh cap despite the earlier base cap of 320/300px. Test 320×568, 375×667, 768×600 and 1024×600, long localized copy and 200% zoom; verify all actions remain reachable and body scrolling is apparent.

### Major — keyboard and focus handling needs verification

The tab trap wraps only when focus is exactly at the first/last focusable element; it does not recover focus if it escapes the dialog. The dialog focuses the primary action when shown and attempts to restore prior focus on hide. Verify keyboard-only traversal, focus restoration, screen-reader announcement, and route navigation while open. Close, Escape and backdrop dismiss without storing a decision, so a still-undecided user can see it again after a remount/reload; this re-prompt behavior should be confirmed as intentional.

### Major — Reject all persistence failure has no visible recovery action

Reject all writes local decline immediately, then posts the server decisions. It closes only if all responses succeed; on failure it sets a status notice but leaves the dialog open, with no retry action and no rollback of local decline. A user may be stuck in the popup after their choice is already active on this device. Offer retry or an explicit close path and explain device/session-only persistence; test partial failures where only one purpose's server write succeeds.

### Major — project specification conflicts with current implementation

PreferencesDialog describes itself as tracking-only, always dismissible, and without a legal-policy acceptance list. In contrast, docs/uiux-spec/03-main-interactions.md §26.1 documents required-policy checkboxes, an accept-wall, and a hidden close button when required policies are pending. AGENTS.md also claims the list exists and the dialog cannot be dismissed during pending required policies. The code now keeps legal acceptance in separate flows, so these docs are not reliable acceptance criteria. Reconcile them with shipped behavior.

### Nit — live evidence covers only fresh desktop homepage

The live check confirms first-visit eligibility on homepage only. It does not prove return-user suppression, authenticated server sync, withdrawal, intentional hidden routes, mobile/tablet positioning, or absence of all optional marketing cookies/storage. Unit tests cover several decision branches, but no rendered viewport evidence was captured beyond the current desktop size.

## Suggested verification matrix

1. Fresh guest, analytics key present/absent; desktop, narrow mobile and short landscape.
2. Saved grant/decline for both purposes independently; authenticated server record, no record, cross-tab and reload sync.
3. Confirm no PostHog/Clarity requests, cookies or globals before grant. Analytics-only must not enable replay; both grants may enable replay; withdrawal must opt out.
4. Accept all, Save choices, Reject all, Escape, close and backdrop; API success, guest 401, 5xx/timeout, localStorage blocked and partial per-purpose failure.
5. Keyboard/screen reader, long translations, safe areas, rotation, zoom, and all overlay combinations.
6. Compare consent copy and actual gates with privacy/cookie policy disclosures and named processors.

## Review stage report

Direct source-level and live-page audit. A full EGM document-review stage sequence was not run because this task was an implementation audit, not review of a user-provided design document.
