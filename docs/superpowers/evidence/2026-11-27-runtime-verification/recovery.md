# Password recovery, valid and invalid — 2026-11-27

Environment: `http://localhost:3000`, git HEAD `abb1d5cf` plus `3c6c2881`, `6b8c22da`. Client: `curl.exe` (headers only) and Playwright Chromium. No email inbox was available.

Decision: **not executed for the valid-link branch**; both invalid-link branches verified live. Nothing was changed.

## Step 1 — request a real reset email

Not executed. The only accounts this repo can create through its sanctioned helpers are `@getnayi.test` addresses, and GoTrue rejects reserved `.test` domains when sending (`signInWithOtp` answers "Email address … is invalid"), so no message can ever arrive. A real deliverable address owned by the operator was not available, and inventing one would send mail to a stranger. No Supabase call status and no "check your email" state were captured, so Step 1 is not claimed.

## Step 2 — follow the valid link

Not executed, because there is no email to follow. Nothing is asserted about `302 /reset-password`, the form rendering, the `PASSWORD_RECOVERY` console event, or `/api/me` on the reset page.

## Step 3 — expired / spent link and missing code (executed)

Two live requests, headers quoted verbatim (values kept; no secrets involved):

```
GET /auth/callback/recovery
HTTP/1.1 307 Temporary Redirect
location: http://localhost:3000/forgot-password?error=missing_code

GET /auth/callback/recovery?code=zzzz-invalid-probe-code
HTTP/1.1 307 Temporary Redirect
location: http://localhost:3000/forgot-password?error=expired
```

`src/app/auth/callback/recovery/route.ts:17-19` returns `missing_code` when the `code` param is absent; `:44-53` maps both a thrown exchange and a returned exchange error to `expired`. The observed redirects match that source exactly, so the invalid/spent branch is confirmed against a real request, not just read.

Banner pages render rather than dead-ending:

```
GET /forgot-password?error=missing_code -> 200
GET /forgot-password?error=expired      -> 200
GET /forgot-password?error=bogus        -> 200
```

`src/app/(auth)/forgot-password/page.tsx:48-56` maps `expired` → "That reset link has expired. Request a new one below.", `missing_code` → "That reset link is incomplete. Request a new one below.", any other value → "That reset link did not work. Request a new one below.", and the page still renders the request form. So an expired or malformed link is a recoverable state with a visible message and a live "request a new one" path — no blank page.

Discrepancy with the plan: the plan predicted `302`; the route answers **`307`** (Next's `NextResponse.redirect` default). The targets are identical, so this is a documentation error in the plan, not a behaviour defect. A browser follows both.

## Step 4 — the reported failure

Not reproducible from these branches. Of the four listed symptoms:

| Symptom | Probe | Result |
|---|---|---|
| Lands on `/feed` instead of the reset form | callback `Location` in Step 2 | not executed (needs a valid code) |
| Reset form says session missing | `/api/me` on `/reset-password` | not executed (needs a valid code) |
| Reset succeeds but old password still works | login with the old password after reset | not executed (needs a valid code) |
| Link always says expired, even immediately | Step 2 response + `type` | not executed for a *fresh* link; the `expired` redirect is confirmed for an unexchangeable code |

The source comment at `route.ts:4-12` describes the three defects this route was written to end (custom params dropped on the recovery redirect → feed; cookies set through `next/headers` → session missing on the form). Both mechanisms are structurally absent in the current code: the path segment is fixed to `/reset-password`, and cookies are set on the redirect response itself through `setAll` (`:31-37`). That is a source-level reading, not runtime proof.

## Step 5 — decision

**not executed** (valid-link branch). Per Task 5 Step 3 the required wording is: *no implementation change; the reported symptom was not reproducible in this environment; re-open only with the user's exact device/browser/step sequence.*

What is closed: the invalid/spent/malformed branch works end to end (two `307` targets, three `200` pages with distinct copy and a live retry form). What is open: everything that requires a real delivered link. To finish Task 3, one deliverable address the user controls is enough — the flow is `/forgot-password` → click the emailed link → record `/auth/callback/recovery`'s `Location`, whether `/reset-password` renders, and `/api/me` on that page, then reload the same link to confirm `expired`.
