# Fix Plan — 4 Production Issues (2026-10-14)

Root causes confirmed in Phase 1. Fixes below; all changes keep existing tests/e2e selectors working.

## Issue 1 — Verify-email page plain, no toast
- `src/app/(auth)/signup/parts/CreateAccount.tsx`: stash email in sessionStorage (`getnayi-verify-email`) before redirect.
- `src/app/auth/verify-email/page.tsx` + `VerifyEmailResend.tsx`: rebuild — email chip echo, 3-step "what happens next" boxes, toast on mount + on resend, prefilled resend form, webmail quick links. Use existing `au-verify*` classes + new CSS.

## Issue 2 — ERR_BLOCKED_BY_RESPONSE + no "email verified" message + onboarding drop-off
- Root cause: `X-Frame-Options: DENY` (next.config, all paths) + CSP `frame-ancestors 'self'` (middleware) block rendering when an email client renders the flow in an embedded frame; session cookies still get set → user later lands in onboarding silently.
- Fix:
  a. Move XFO control into middleware; exempt `/auth/callback*` + `/auth/verified` (redirect-only / passive success page — no clickjacking surface). Keep DENY everywhere else (incl. /login).
  b. New `/auth/verified` page: success check, "Email verified" headline, highlighted CTA "Continue setup" → /onboarding (resolver bounces onboarded users home). Callback `type=signup` → `/auth/verified`.
  c. Login page: persistent verified banner when `?verified=1` (not just toast); carry `verified=1` through the authenticated redirect to /onboarding.
  d. OnboardingClient redesign: segmented progress bar + labels, icon tiles on welcome slides, richer chips/cards, live username state pill, path step as selectable cards with ONE primary CTA (keep texts "Become a creator"/"Continue as User"/"Become a Brand", `.au-btn[type=button]` next button first in DOM, `.au-chip`, "Available!", headings). Keep STEP_IDS, checkpoints, completeOnboarding, choosePath.
  e. Intentional redesign → `npm run test:visual:update` + inspect PNGs + commit baselines with code.

## Issue 3 — Consent dialog re-asks every visit
- Root cause: `×` close records nothing (component state only) → `trackingDecided` false every load. Also requires BOTH purposes decided.
- Fix (Instagram/TikTok pattern): persist `dismissedAt` in localStorage (`getnayi-consent:banner:dismissedAt`); `shouldShowPreferences` honors 180-day re-prompt window; `×` records dismissal; OR-semantics for trackingDecided. Blocking-policy docs still always show (× hidden there already).

## Issue 4 — Billing: delayed confirmation forever, pending lost on nav, checkout sometimes silent
- a. Use `pendingCheckout` prop → persistent "Payment pending" card (plan, since, Check status, Resume checkout).
- b. Auto-poll `/api/billing/status` every 5s (cap ~2min) in `confirming`/`payment_failed`; on ACTIVE → success + toast + refresh. Manual "Check status now" on delayed banner.
- c. `loadCheckoutJs()` failure / `rzp.open()` throw → fall back to `window.location.href = checkoutUrl` instead of generic error.
- d. Render `checkoutError` visibly (toast + inline).
- e. 409 CHECKOUT_IN_PROGRESS → show pending card instead of error text.

## Gate (before sign-off)
typecheck + lint + verify:css + verify:illustrations + verify:tokens + test:visual (+ build in temp copy) + unit tests.
