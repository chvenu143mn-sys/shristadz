-- =========================================================================
-- Seed a test user with mfaEmailEnabled = true
-- Run in the Supabase SQL editor.
--
-- RECOMMENDED PATH: sign up through the app first
--   1. https://getnayi.com/signup  ->  mfa-test@example.com / password123
--   2. Finish onboarding (pick a username)
--   3. Then run ONLY step 2 below
-- This avoids hand-writing auth.users rows (its id/instance_id are UUID
-- with no defaults, and column sets differ between GoTrue versions).
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1. OPTIONAL: full SQL seed (only if you cannot use the signup flow)
-- -------------------------------------------------------------------------

-- 1a. auth.users — id and instance_id are UUID, NOT NULL, no default.
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password,
  email_confirmed_at, created_at, updated_at, role, aud
)
SELECT
  gen_random_uuid(),
  gen_random_uuid(),
  'mfa-test@example.com',
  crypt('password123', gen_salt('bf')),
  now(), now(), now(),
  'authenticated',
  'authenticated'
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users WHERE email = 'mfa-test@example.com'
);

-- If this errors on a NOT NULL token column (e.g. confirmation_token),
-- re-run without the WHERE guard after:
--   delete from auth.users where email = 'mfa-test@example.com';
-- then add the missing column to the INSERT list with '' as the value.

-- 1b. app profile — public."User".id is TEXT mirroring auth.users.id
INSERT INTO public."User" (
  id, email, name, username,
  "mfaEmailEnabled", "totpEnabled",
  "createdAt", "updatedAt"
)
SELECT
  au.id::text,
  'mfa-test@example.com',
  'MFA Test',
  'mfatest',
  true,   -- mfaEmailEnabled: email second factor ON
  false,  -- totpEnabled: no authenticator app
  now(), now()
FROM auth.users au
WHERE au.email = 'mfa-test@example.com'
  AND NOT EXISTS (
    SELECT 1 FROM public."User" u WHERE u.id = au.id::text
  );

-- -------------------------------------------------------------------------
-- 2. REQUIRED: turn on the email second factor
--    (safe to run against a user created by either path)
-- -------------------------------------------------------------------------
UPDATE public."User"
   SET "mfaEmailEnabled" = true,
       "updatedAt" = now()
 WHERE lower("email") = 'mfa-test@example.com';

-- -------------------------------------------------------------------------
-- 3. Verify
-- -------------------------------------------------------------------------
SELECT
  (SELECT count(*) FROM auth.users
    WHERE email = 'mfa-test@example.com')          AS in_auth_users,
  (SELECT count(*) FROM public."User"
    WHERE lower("email") = 'mfa-test@example.com') AS in_app_user,
  (SELECT "mfaEmailEnabled" FROM public."User"
    WHERE lower("email") = 'mfa-test@example.com') AS mfa_email_on;
