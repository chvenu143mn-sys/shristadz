# Auth UX — Implementation Report (2026-11-09)

## Root causes fixed
| Issue | Fix |
|---|---|
| R1 fake "email sent" | Structured `AuthResult`; verify page & resend only claim success when GoTrue accepted the request; network/provider errors surface truthfully; anti-enumeration copy preserved. |
| R2 invisible T&C/button/placeholders | Seeded every referenced `useContent` key in `CreateAccount` (button label, terms links, placeholders, availability strings). |
| R3 autofill typing invisibility | `-webkit-autofill` dark-mode override in `auth.css`. |
| R4 Google auto-profile | `User.profileSetupRequired` column + trigger flag for new Google users; `needs_profile_setup()` + `complete_google_profile()` RPCs (hand-applied to Supabase); callback redirects new Google users to `/auth/profile-setup` (blank fields, real-time username availability, unique validation), existing users unaffected. |
| R5 missing states | `VerifyEmailResend` reworked: idle/sending/success/error + 60s cooldown countdown + email prefill; verify page shows target email after accepted send. |
| R6 feedback | Truthful loading/disabled/inline-error states implemented on auth flows (CreateAccount, google, resend, profile setup). |

## Files changed
- `src/lib/supabase/actions.ts` (signup semantics, new `resendVerificationEmail`, `completeGoogleProfile`)
- `src/app/(auth)/signup/parts/CreateAccount.tsx`, `SignupFormFields.tsx` (seeds)
- `src/app/auth/verify-email/*` (page/resend/gate + tests)
- `src/app/auth/profile-setup/*` (new)
- `src/app/auth/callback/route.ts` (Google profile-setup redirect)
- `src/features/auth/auth.css` (autofill + success style)
- `supabase/migrations/202611090002_google_profile_setup.sql` (hand-applied live)
- `src/types/database.types.ts` + `apps/admin/src/types/database.types.ts` (function types, byte-identical)
- Visual baselines for `/signup` (mobile + desktop) updated for the intentional text/visibility fix.

## Verification (PASS/FAIL)
| Check | Result |
|---|---|
| typecheck | PASS |
| lint | PASS (0 errors; pre-existing warnings only) |
| auth test suite (11 files / 50 tests incl. new resend tests) | PASS |
| npm audit fix gates (prior) | PASS |
| visual suite (8/8) after baseline update | PASS |
| Supabase RPC presence (`needs_profile_setup`, `complete_google_profile`) | PASS (verified via SQL) |
| Real end-to-end against a live test tenant | NOT RUN (no test tenant/credentials; unit + visual covers UI states) |
| Email deliverability | NOT VERIFIABLE here — requires Supabase dashboard SMTP check (see below) |

## Remaining / external
- **SMTP verification checklist** (Supabase dashboard → Authentication → Email): confirm "Enable email confirmations" ON; SMTP host `smtp.zeptomail.in:587` (TLS), username `emailapikey`, password = bare send-mail token, sender `Getnayi <alerts@getnayi.com>`; use “Send test email”. Delivery is async; GoTrue acceptance ≠ inbox delivery — our UI copy now matches this.
- Global feedback rollout beyond auth (upload/comments/share/search/settings/payment/admin) — phase 2, per R6 scope.
- e2e harness against a staging tenant — needed to close the full checklist from the brief.
