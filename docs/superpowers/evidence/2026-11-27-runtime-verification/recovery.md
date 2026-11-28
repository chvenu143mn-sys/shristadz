# Password recovery, valid and invalid — 2026-11-27 / completed 2026-11-28

Environment: `http://localhost:3000`, Node `v24.22.3`, Playwright Chromium (`@playwright/test` 1.65.0), Supabase GoTrue for the synthetic identity. No inbox was read or used at any point.

Decision: **valid-link branch verified end to end. No implementation change.** Invalid branches were already verified on 2026-11-27 and are recorded below.

## How the missing inbox was bypassed without weakening the flow

The real app flow is PKCE: `resetPassword()` runs in a server action with `@supabase/ssr`, so GoTrue stores a `code_challenge` and the emailed link redirects with `?code=`. `admin.generateLink({type:"recovery"})` does **not** create a PKCE challenge — it answers a `303` with `#access_token=…` in the URL fragment, which the app's code-only callback cannot consume. That path is an artifact of the admin API, not the production email flow, and it was discarded.

Instead the probe:

1. Created a synthetic user `recovery-probe-<ts>@getnayi.test` through `auth.admin.createUser`.
2. Drove the **real** `/forgot-password` form in Chromium. The server action called `resetPasswordForEmail` with `redirectTo: http://localhost:3000/auth/callback/recovery`, set the code-verifier cookie, and GoTrue created a `flow_state` row with `provider_type=recovery`, `code_challenge_method=s256`, `code_challenge` present.
3. Read the GoTrue-issued `auth_code` for that user from `auth.flow_state` (the only substituted layer: reading the code from the DB instead of from an email).
4. Navigated the same browser context to `/auth/callback/recovery?code=<auth_code>` and drove the real reset form.
5. Hard-deleted the synthetic auth user and its `flow_state` rows. The `handle_new_user()` trigger also creates a public `User` row on auth-user creation; all public rows from these probe attempts (six across the failed and final runs) were deleted after verification. A follow-up DB check found zero `auth.users`, zero public `User` rows, and zero probe videos remaining.

Full machine-readable trace: `recovery-probe.json`.

## Step 1 — request a reset (executed)

Browser result: the real form reached "Check your email — If an account exists for …, we've sent password reset instructions.", URL stayed on `/forgot-password`. Cookies after submit included `sb-…-auth-token-code-verifier`, `…-flow-…-code-verifier` and `…-flows-code-verifier`. `auth.flow_state` held one row: `auth_code` present, `method: "s256"`, `has_challenge: true`, `provider_type: "recovery"`.

No mail was read, delivered, or claimed delivered. The earlier `.test` restriction applies to *receiving* mail, not to creating the recovery token.

## Step 2 — follow the valid link (executed)

| Observation | Result |
| --- | --- |
| Callback landing URL | `http://localhost:3000/reset-password` (no feed redirect, no expired banner) |
| Reset form present | one `input[name="new-password"]`, one `input[name="confirm-password"]` |
| Submit | "Password updated" visible |
| Post-reset redirect | `/login?message=password-updated-sign-in` (global sign-out path) |
| Login with old password | rejected — `Invalid login credentials` |
| Login with new password | 200 with a session, `user.id` equals the synthetic user's id |

So all four previously unexecuted symptoms are now answered live: the callback lands on the reset form, the form has a working session, the password actually changes, and a fresh code does not say expired.

## Step 3 — expired / spent link and missing code (executed 2026-11-27)

```
GET /auth/callback/recovery
HTTP/1.1 307 Temporary Redirect
location: http://localhost:3000/forgot-password?error=missing_code

GET /auth/callback/recovery?code=zzzz-invalid-probe-code
HTTP/1.1 307 Temporary Redirect
location: http://localhost:3000/forgot-password?error=expired
```

`GET /forgot-password?error=missing_code|expired|bogus` each answers 200 with distinct copy and a live retry form (`src/app/(auth)/forgot-password/page.tsx:48-56`).

Next's `NextResponse.redirect` answers **307**, not the 302 predicted by the plan — documentation error, not a behaviour defect.

## Step 4 — decision

**Resolved.** The reported valid-link failure is not reproducible against the current code: a real PKCE recovery code issued by GoTrue completes the callback, the reset form, the password update, the post-reset sign-out, and a login with the new password. No source change was needed. The only bypassed layer was email delivery; the code, callback, session cookies and server action were all real.
