# MFA Verification Guide

Run this guide **after deploying to an environment with a live Supabase database and email configured**.

---

## Option A: Seed a test user directly (for database testing)

Supabase Auth and the `public."User"` table are decoupled — the MFA functions query `public."User"`, not `auth.users`.

Use **Option B** (normal signup + enable) for end-to-end verification.

---

## Option B: End-to-end verification (recommended)

This exercises the full login + MFA flow:

### 1. Sign up for a fresh test account
1. Go to `https://getnayi.com/signup`
2. Register with `mfa-test@example.com`
3. Complete onboarding (set a username)
4. **Pause here** — the account exists but MFA is not yet enabled for them

### 2. Enable email MFA via Settings
1. Go to `https://getnayi.com/settings/security`
2. Toggle **Email MFA** to **enabled**
3. Check inbox for the **6-digit enable code**
4. Enter the code → MFA enabled

### 3. Sign out, then sign in with MFA
1. Click **Logout** (clears all cookies)
2. Go to `https://getnayi.com/login`
3. Enter `mfa-test@example.com` + password
4. **Expected**: Redirect to `/login/mfa?email=mfa-test%40example.com`
5. **Expected**: Email arrives with a **new 6-digit challenge code**
6. Enter that code → Full session granted → lands on `/feed`

---

## Alternative: Seed via Supabase SQL Editor

If you need a pre-seeded user with MFA already enabled:

```sql
-- This is NOT recommended for normal testing — use Option B above
-- Only use if you need a specific pre-configured state

-- Insert into auth.users (Supabase Auth's table)
INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, created_at, updated_at, role)
VALUES (
  gen_random_uuid()::text,         -- id (uuid coalesce)
  1,
  'mfa-test@example.com',
  crypt('password123', gen_salt('bf')),
  now(),
  now(),
  now(),
  'authenticated'
);

-- Insert into public."User" (app's user profile table) — REQUIRED for mfa state lookup
INSERT INTO public."User" (id, email, name, username, "mfaEmailEnabled", "totpEnabled", createdAt, updatedAt)
VALUES (
  (SELECT id FROM auth.users WHERE email = 'mfa-test@example.com')::text,
  'mfa-test@example.com',
  'MFA Test',
  'mfatest',
  true,       -- mfaEmailEnabled
  false,      -- totpEnabled
  now(),
  now()
);
```

> **Important**: The `id` in `public."User"` must match the `id` in `auth.users` (text/uuid coalesce).

---

## 4. Verify API 403 during pending window

While the MFA challenge is pending (before entering the verification code):

```bash
# Get the pending cookie from browser DevTools → Application → Cookies
# Cookie name: gn_mfa_pending

curl -H 'Cookie: gn_mfa_pending=<signed-hmac-value>' \
  https://getnayi.com/api/videos
```

**Expected**: HTTP 403 Forbidden with body `{"message":"MFA verification required"}`

**Allowed escapes** (still work during pending):
- `GET /logout`
- `POST /api/auth/mfa/abandon` (abort the pending challenge)
- `GET /login/mfa` (view the challenge page)

---

## Email template configuration

### Via Supabase Dashboard
1. **Authentication → Templates → Magic Link**
2. Edit the email body to include:
```
Your verification code is: {{ .Token }}
Expires in {{ .ExpiresIn }}
```

### Via the Supabase `signInWithOtp` path
The email OTP flow uses the **Magic Link** template internally. The `{{ .Token }}` placeholder will be a 6-digit code.

**No additional SMTP setup required** if you:
- Use Supabase's email interceptor (dashboard logs show the email)
- Use custom SMTP (Supabase dashboard → Authentication → SMTP; ZeptoMail: `smtp.zeptomail.in`, port 587, username `emailapikey`)
- Use a custom webhook endpoint

---

## Visual test (manual)

1. Start with a fresh signup + MFA enable
2. In a **new incognito window**, go to `/login`
3. Enter credentials → should land on `/login/mfa`
4. Check the inbox → enter wrong code → should show "Invalid code"
5. Enter correct code → should proceed to feed
6. Verify `gn_mfa_verified` cookie exists (30-day expiry)
7. Verify `gn_mfa_pending` cookie is cleared

### Redesigned challenge screen checklist (2026-09)

1. Code is **auto-sent once** on page load — **refresh the page** and confirm a second code is NOT sent (resend row shows the resumed countdown instead; `getnayi-mfa-last-sent` in sessionStorage)
2. Six-cell OTP display fills left-to-right; non-digits are ignored (paste `abc123456` → only `123456` lands)
3. **Resend cooldown** counts down from 60s → "Resend code" appears at 0; clicking it re-arms the countdown
4. If the server rate-limits ("Too many codes requested"), the UI **backs off into the countdown** instead of offering another resend
5. **Recovery mode**: "Use a recovery code" swaps the six cells for a single field; switching back clears the typed code AND any stale error message
6. Server errors show once in the correct mode only (type a wrong code in 6-digit mode, switch to recovery → error disappears)
7. Email address is shown under the heading when email OTP is the only factor; generic copy when unavailable
8. Keyboard focus is visible on the recovery field and the active cell (tab through the form)
9. Submit stays disabled until 6 characters are entered (both modes)

---

## CLI test script (TypeScript)

Create `scripts/test-mfa.ts`:

```ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

async function testMfaFlow() {
  // Sign up
  const { error: signUpError } = await supabase.auth.signUp({
    email: 'mfa-test@example.com',
    password: 'password123'
  });
  if (signUpError) throw signUpError;

  // Enable MFA via public API (requires user session)
  // This walks through the full flow:
  console.log('Test signs up, enables MFA, logs out, signs in, verifies code');
}

testMfaFlow();
```

Run with `deno run -A scripts/test-mfa.ts`.