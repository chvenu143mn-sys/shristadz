# Email Template Configuration Guide

## Overview
This document describes the **required** template content for Getnayi's flows.

**Applied via the Supabase Management API (2026-10-01).** The templates below, the
"Confirm email" setting, and the password-changed notification are all set with one
`PATCH` — no dashboard clicking:

```http
PATCH https://api.supabase.com/v1/projects/{ref}/config/auth
Authorization: Bearer <SUPABASE_ACCESS_TOKEN>
```

| Field | Value |
|---|---|
| `mailer_autoconfirm` | `false` (Confirm email ON) |
| `mailer_otp_length` | `6` — the app hardcodes 6 digits (`verifyMfaChallenge`, `maxLength={6}`, all copy + tests). This drifted to `8` on 2026-10-01 and every emailed code was rejected. |
| `mailer_subjects_magic_link` | `Your Getnayi verification code` |
| `mailer_templates_magic_link_content` | Email OTP body below (`{{ .Token }}`) |
| `mailer_templates_email_change_content` | Email Change body below (`{{ .ConfirmationURL }}`) |
| `mailer_notifications_password_changed_enabled` | `true` |

`SUPABASE_ACCESS_TOKEN` is a user-scoped Personal Access Token
(dashboard → Account → Access Tokens), stored in `.env.local` / Vercel env only —
the service-role key cannot reach `api.supabase.com`. Dashboard edits still work
but will diverge from this file; re-run the PATCH to reconcile.

## Required Templates

### 1. Email OTP (for MFA email challenge + password reset code)
**Path:** Authentication → Email Templates → "Email OTP"

**Required HTML content:**
```html
<h2>Your Getnayi verification code</h2>
<p>Use this code to verify it's you:</p>
<h1 style="font-size: 32px; letter-spacing: 8px; font-weight: 700;">{{ .Token }}</h1>
<p>This code expires in 10 minutes.</p>
<p>If you didn't request this code, you can safely ignore this email.</p>
```

**IMPORTANT:** The template MUST include `{{ .Token }}` in the body. Using `{{ .ConfirmationURL }}` instead sends only a link, which means the user cannot see the 6-digit code needed for the MFA challenge screen.

### 2. Email Change (for security settings email update)
**Path:** Authentication → Email Templates → "Email Change"

**Required HTML content:**
```html
<h2>Confirm your new email address</h2>
<p>Click below to confirm your new email address:</p>
<a href="{{ .ConfirmationURL }}" style="...">Confirm email address</a>
<p>If you didn't request this change, you can safely ignore this email.</p>
```

### 3. Signup (for new account confirmation)
**Path:** Authentication → Email Templates → "Signup"

The default template with `{{ .ConfirmationURL }}` is correct here.

---

## Common Issues

### "Email only has a Sign In button, no OTP code"
This happens when the "Email OTP" template uses `{{ .ConfirmationURL }}` instead of `{{ .Token }}`.

**Fix:** In the Supabase dashboard:
1. Go to Authentication → Email Templates
2. Select "Email OTP" from the dropdown
3. Edit the Subject to: `Your Getnayi verification code`
4. Edit the HTML to include `{{ .Token }}` (do NOT use `{{ .ConfirmationURL }}`)
5. Save

### MFA Email Code Not Working
The MFA flow uses `signInWithOtp` which sends via the "Email OTP" template.
Make sure the template includes the `{{ .Token }}` variable in an `<h1>` or `<p>` tag.
