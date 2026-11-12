-- 202611100001_protect_user_mfa_columns.sql
-- Security (SEC-1): authenticated clients hold table-level UPDATE on public."User"
-- (RLS policy users_update_own), so any session holder can flip totpEnabled /
-- totpSecret / totpRecoveryCodes / mfaEmailEnabled directly via PostgREST
-- without ever presenting the current second factor. That silently removes the
-- admin MFA gate (the proxy and API guards both read these same columns).
--
-- The app-layer challenges are the ONLY legitimate writers:
--   - main app: src/app/api/auth/mfa/route.ts (challenges TOTP / email OTP)
--   - admin app: apps/admin/src/lib/supabase/actions.ts (MFA server actions)
-- Both now write through the service-role client, so any non-service_role write
-- to these columns is by definition unauthorized.
--
-- Implemented as a BEFORE UPDATE trigger (same pattern as protect_user_roles /
-- protect_user_isverified / protect_user_email) rather than column-level
-- GRANTs, so future legitimate service-side writers do not silently break.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

create or replace function protect_user_mfa()
returns trigger
language plpgsql
as $$
begin
  if auth.role() <> 'service_role'
     and (
       NEW."totpSecret" is distinct from OLD."totpSecret"
       or NEW."totpEnabled" is distinct from OLD."totpEnabled"
       or NEW."totpConfirmedAt" is distinct from OLD."totpConfirmedAt"
       or NEW."totpRecoveryCodes" is distinct from OLD."totpRecoveryCodes"
       or NEW."mfaEmailEnabled" is distinct from OLD."mfaEmailEnabled"
     ) then
    raise exception 'MFA fields are protected; change them through the MFA flow';
  end if;

  return NEW;
end;
$$;

drop trigger if exists tr_user_mfa_protect on "User";
create trigger tr_user_mfa_protect
  before update on "User"
  for each row
  execute function protect_user_mfa();

-- Rollback: drop trigger tr_user_mfa_protect on "User";
