-- Hashed, single-use admin MFA recovery codes. Additive next to the existing
-- User.totpRecoveryCodes jsonb (which keeps its atomic consume path) so a
-- staged migration can compare both sources before switching the UI over.

create table if not exists public.admin_recovery_codes (
  user_id text not null,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, code_hash)
);

alter table public.admin_recovery_codes enable row level security;
revoke all on public.admin_recovery_codes from anon, authenticated;

create or replace function public.consume_admin_recovery_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid text := auth.uid()::text;
  v_hash text;
begin
  if v_uid is null or p_code is null then
    return false;
  end if;
  v_hash := encode(extensions.digest(p_code, 'sha256'), 'hex');
  update public.admin_recovery_codes
     set used_at = now()
   where user_id = v_uid
     and code_hash = v_hash
     and used_at is null;
  return found;
end;
$$;

revoke all on function public.consume_admin_recovery_code(text) from public;
grant execute on function public.consume_admin_recovery_code(text) to authenticated;
