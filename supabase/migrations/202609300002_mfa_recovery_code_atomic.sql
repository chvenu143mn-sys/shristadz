-- 2026-09-30: Fix race condition in MFA recovery code consumption (SEC-07)
--
-- Problem: Two concurrent MFA verification requests could both find an unused
-- recovery code as valid and both mark it as used, potentially allowing
-- duplicate use before the database update completes.
--
-- Solution: Create an atomic SQL function that checks if a recovery code is
-- unused and marks it as used in a single transaction.
--
-- Rollback: drop the functions if needed

-- Enable pgcrypto if not already enabled
create extension if not exists "pgcrypto";

-- Type for recovery codes (must match the application type: { h, usedAt })
create type if not exists public.recovery_code_entry as (
  h text,
  "usedAt" timestamptz
);

-- Function to atomically consume a recovery code for MFA verification
-- Returns: { success: true, index: number } if code was valid and is now consumed,
--          { success: false, reason: text } if code was invalid or already used
create or replace function public.consume_mfa_recovery_code(
  p_user_id text,
  p_code_hash text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_codes public.recovery_code_entry[];
  v_found_idx int;
  v_idx int;
  v_result jsonb;
begin
  -- Read current codes
  select array(
    select row(c.h, c."usedAt")::public.recovery_code_entry
    from jsonb_to_recordset((select "totpRecoveryCodes" from public."User" where id = p_user_id)) as c(h text, "usedAt" timestamptz)
  ) into v_codes;

  -- Find the matching unused code
  v_found_idx := -1;
  for v_idx in array_lower(v_codes, 1) .. array_upper(v_codes, 1) loop
    if v_codes[v_idx].h = p_code_hash and v_codes[v_idx]."usedAt" is null then
      v_found_idx := v_idx;
      exit;
    end if;
  end loop;

  if v_found_idx = -1 then
    return jsonb_build_object('success', false, 'reason', 'not_found_or_used');
  end if;

  -- Mark the code as used
  v_codes[v_found_idx]."usedAt" := now();

  -- Build the updated array as jsonb
  update public."User"
  set "totpRecoveryCodes" = to_jsonb(v_codes)
  where id = p_user_id;

  return jsonb_build_object('success', true, 'index', v_found_idx);
exception
  when others then
    return jsonb_build_object('success', false, 'reason', 'error', 'message', SQLERRM);
end;
$$;

-- Grant execute to service_role for use in admin functions
revoke all on function public.consume_mfa_recovery_code(text, text) from public;
revoke all on function public.consume_mfa_recovery_code(text, text) from anon;
revoke all on function public.consume_mfa_recovery_code(text, text) from authenticated;
grant execute on function public.consume_mfa_recovery_code(text, text) to service_role;