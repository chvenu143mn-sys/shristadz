# Auth UX Audit — Root Causes & Proposed Changes

> Stage 1 (audit) of the Auth UX program. No code changed yet. Implementation follows approval.

## 1. Root causes (traceable)

### R1 – "Check your email" shown regardless of actual send result
- `src/lib/supabase/actions.ts` `signUpWithPassword`: when GoTrue returns no session (confirmation required), it returns `{ requiresEmailConfirmation: true, error: "Check your email…" }`. GoTrue does **not** confirm inbox delivery — an accepted request can still fail at SMTP. The client (`CreateAccount.tsx`) shows `toast(result.error || "Check your inbox")` then redirects — i.e. it displays the same success-ish copy even when the send failed silently.
- `VerifyEmailResend.tsx` **swallows every error** and always renders *"a fresh confirmation link is on its way"* — a fake success. No cooldown, no failure state, no "email" prefill, no Back button on the resend row.
- `CreateAccount.tsx` does not preserve the email into the verify page (no query/state hand-off).

### R2 – Vocabulary/translation defaults appear missing
- `CreateAccount.tsx` reads many `t[...]` keys via `useContent`: `auth.name_placeholder`, `auth.username_placeholder`, `auth.email_placeholder`, `auth.password_placeholder`, `auth.confirm_password_placeholder`, `auth.signup.create_button`, `auth.terms_prefix`, `auth.terms_service`, `auth.terms_and`, `auth.terms_privacy`, `auth.availability.*`, `auth.username_hint`, etc. The `useContent({...})` call only seeds a **subset**. If a key is absent from the content store, `t[key]` is undefined → placeholders/links/button label render empty → matches the reported: invisible T&C links, missing Create Account text, blank fields.
- Must verify `useContent` fallback semantics (return key vs undefined) before fixing; then either seed all keys or make the fallback robust.

### R3 – Autofill visibility
- `.au-input` relies on `var(--au-ink)`; Chrome/Safari dark-mode autofill overrides text/bg and can turn typed/autofilled text invisible. No `-webkit-autofill` override exists in `auth.css`.

### R4 – Google identity auto-finalized at trigger
- `handle_new_user` (migration `202609260001`) auto-creates `User` with `name = google full_name` (from `raw_user_meta_data`) and `username` derived from the email local-part (+ `N` suffix loop). New Google users therefore already have a final profile with **zero user input**, and the OAuth callback redirects straight to `/feed` (`src/app/auth/callback/route.ts`). No onboarding step. This is exactly the "auto-takes my Google name/username" defect.
- Onboarding screens already exist (`src/features/auth/onboarding/*`: Welcome/Username/Interests/Intent) but are not wired into the OAuth path.

### R5 – VerifyEmailGate/verified issues
- `VerifyEmailGate.tsx` auto-swaps on `email_confirmed_at` — good. But manual verified link `/auth/verified` exists without enforcement of a real verified state (it renders always).
- No *expired/invalid link* states; GoTrue error copy handled only generically at callback → `/login?error=callback_error`.
- Duplicate signup: handled via GoTrue "already registered" → anti-enumeration copy. OK.

### R6 – Global feedback system
- Existing `src/lib/ui/Toast` is the single toast channel (good). But feedback is applied ad hoc; no shared async-submit hook (loading/disabled/retry/error normalization), no timeout/offline/empty/pending conventions. Several async areas (upload, comments, sharing, search, settings, payment, admin) have inconsistent feedback (some silent catches).

## 2. Affected files (proposed changes)

| File | Change |
|---|---|
| `src/lib/supabase/actions.ts` | `signUpWithPassword` returns **structured result**: `{ ok:true, requiresEmailConfirmation }` vs `{ ok:false, error }`; surface `resend()` action with error propagation; keep anti-enumeration copy but stop claiming delivery |
| `src/app/(auth)/signup/parts/CreateAccount.tsx` | Use truthful state machine (submitting/error/requires-confirm), pass `email` to verify page (query param), disable duplicate submit (already), keep referral logic |
| `src/app/auth/verify-email/VerifyEmailResend.tsx` | Add: prefill email, cooldown countdown, `idle/sending/success/error` states, retry, truthful copy |
| `src/app/auth/verify-email/page.tsx` | Show success/email line only after actual accepted request; add Back to Sign In (exists); improve disabled/error states |
| `src/app/auth/verify-email/VerifyEmailGate.tsx` | Add expired/invalid-link handling; do not "verified" without `email_confirmed_at` |
| `src/app/auth/callback/route.ts` | After OAuth session, call `needs_profile_setup` (new RPC) → redirect new Google users to `/onboarding`; existing completed users → `/feed` |
| `supabase/migrations/<new>.sql` | Trigger/column to flag auto-created OAuth profiles (`profileSetupRequired` default true for OAuth-new, false for email/upgraded); new RPCs: `needs_profile_setup`, `complete_google_profile` (validates username uniqueness + inserts chosen profile), enforce RLS |
| `src/features/auth/auth.css` | Autofill overrides; checkbox link guaranteed-contrast styles; responsive height fixes; verify at 8 viewports |
| `src/hooks/useAsyncSubmit.ts` (new) | Shared async submit hook (loading/disabled/error normalization/retry) reused by auth + other flows |
| `src/features/auth/*` | Consume hook; align copy to standards |
| `src/app/...` (other async areas) | Adopt feedback standards incrementally (Phase 2): upload/comments/share/search/settings/payment/admin |

## 3. Proposed execution (stages)

- **Step A – Auth veracity & verify-email states** (R1/R2/R3/R5): actions return structured results; verify page state machine; resend cooldown; autofill CSS; content-key seeding or fallback. Tests: unit + e2e.
- **Step B – Google profile setup** (R4): migration + callback redirection + onboarding reuse (blank fields, real-time availability via existing `useUsernameAvailability`), skip for completed profiles.
- **Step C – Global feedback system**: `useAsyncSubmit` + standards doc; apply to auth first, then highest-signal async areas (upload/comment/share/search/settings).
- **Step D – Verification**: Playwright screenshots at 320/375/390/430/768/1024/1366/1920 on `/signup`, `/login`, `/auth/verify-email`; e2e auth suite (email valid/invalid/existing/verify/resend cooldown/expired/already-verified; Google new+custom name/username, duplicate username, existing Google login, persistence); full gates (typecheck/lint/build/visual); fixes for regressions.
- **Step E – Final report** with PASS/FAIL matrix.

## 4. Guardrails honored
- No service-role in client; RLS untouched; anti-enumeration preserved (copy stays neutral for unconfirmed/unknown); no fake success copy; no new dependencies; no duplicate toast systems; no redesign beyond scoped fixes.
