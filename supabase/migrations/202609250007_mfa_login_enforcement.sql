-- 202609250007 — Second-factor login enforcement (email OTP)
--
-- The main app could ENROLL a second factor (TOTP) but never CHECK one at
-- login, so enabling it protected nothing. Enforcement needs the flow guard to
-- learn whether a factor is active without disturbing the large, hot
-- get_my_flow_state() function — so this adds a tiny companion RPC instead of
-- rebuilding the flow-state return type.
--
-- Two independent factors, deliberately not merged:
--   totpEnabled     — authenticator app (202608200003; shared with the admin app)
--   mfaEmailEnabled — email code, main app only (this migration)
--
-- Idempotent.

ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS "mfaEmailEnabled" boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public."User"."mfaEmailEnabled" IS
  'Main-app email one-time-code second factor. Independent of totpEnabled (authenticator app / admin panel).';

-- ---------------------------------------------------------------------------
-- Flow guard input: is a second factor active for the caller?
-- Returned as a pair so the challenge page can pick the right method and the
-- flow guard only needs one round trip. SECURITY DEFINER + auth.uid() scoping
-- so a user can only ever read their own flags.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_mfa_state()
RETURNS TABLE("totpEnabled" boolean, "emailOtpEnabled" boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  select
    coalesce(u."totpEnabled", false),
    coalesce(u."mfaEmailEnabled", false)
  from public."User" u
  where u."id" = auth.uid()::text;
$function$;

REVOKE ALL ON FUNCTION public.get_my_mfa_state() FROM public;
GRANT EXECUTE ON FUNCTION public.get_my_mfa_state() TO authenticated, service_role;