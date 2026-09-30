# Bug Fix Plan - 2026-09-30

## Bug 1: Multiple Payment Confirmation Mails
**Status:** ✅ PARTIALLY FIXED (removed notification from verify route)
- Root cause: Both webhook and verify route called `notifySubscriptionEvent`
- Fix: Removed notification from verify route
- Additional: Extend dedup window to 24h for `payment_success` to cover Razorpay webhook retries

## Bug 2: Email verification code not in email
**Status:** 🔧 IN PROGRESS
- Root cause: `signInWithOtp` in MFA email enable flow (api/auth/mfa/route.ts:206-209) doesn't specify the email OTP delivery, and Supabase default template sends a link
- Fix: Add `emailRedirectTo` to the MFA OTP flow AND create a doc specifying the email template should include the OTP code

## Bug 3: Password update with current password
**Status:** ✅ VERIFIED CORRECT
- Industry standard: Current password verification is sufficient for password change
- No email/TOTP code needed if the user authenticated with current password
- Existing implementation is correct

## Bug 4: Password 8-12 chars + strength UI + Chrome autofill
**Status:** 🔧 IN PROGRESS
- Root cause: 
  1. Password min is 12 chars in change-password route, actions.ts updatePassword, and UI components
  2. Password strength bars use grays, not orange
  3. Chrome autofill dropdown blocking input after selecting saved password
- Fix: Change min to 8, max to 128, use orange for strength bars, add `autoComplete="off"` to current password field or use a hidden password field workaround

## Bug 5: Website freezing / PWA not updating
**Status:** 🔧 IN PROGRESS
- Root cause: Old SW not updating, cached HTML could be stale
- Fix: Bump SW version, improve update strategy, add forced update on visibility change

## Bug 6: Email verification at signup
**Status:** 🔧 IN PROGRESS
- Root cause: No auth callback handler for `type=signup`
- Fix: Create `/auth/callback/signup` route handler

## Bug 7: Duplicate accounts with same email
**Status:** 🔧 IN PROGRESS
- Root cause: `signUpWithPassword` catches "already exists" error and returns generic message, but doesn't attempt login/sign-in with resend
- Fix: Add pre-check for existing account and redirect to login flow

## Bug 8: Stuck user detection + PostHog
**Status:** 🔧 IN PROGRESS
- Root cause: Not implemented
- Fix: Add interaction timeout detection + PostHog integration

## Bug 9: Mobile swipe behavior
**Status:** 🔧 IN PROGRESS
- Root cause: Missing `scroll-snap-stop: always` on mobile feed slides
- Fix: Add `scroll-snap-stop: always` for mobile feed
