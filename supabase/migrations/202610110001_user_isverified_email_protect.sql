-- 202610110001_user_isverified_email_protect.sql
-- Security: authenticated clients hold table-level UPDATE on public."User", and the
-- only protection trigger (protect_user_roles) covers role/isAdmin only.
--
--   - isVerified: self-service Verified badge. No legitimate non-service-role writer
--     exists anywhere in the repo (only apps/admin/src/app/api/creators/route.ts,
--     which uses the service-role client).
--   - email: denormalised copy of auth.users.email. The legitimate writer is
--     supabase.auth.updateUser() in src/app/api/auth/change-email/route.ts, which
--     syncs into this table. A direct PostgREST write would desync it from
--     auth.users -- the source of truth used by admin OTP login and subscription mail.
--
-- Implemented as BEFORE UPDATE triggers rather than column-level GRANTs: MFA setup
-- writes User.totpSecret through the user-session client (src/app/api/auth/mfa/route.ts),
-- so any column allowlist that omits a column breaks it silently, and every future
-- legitimate column fails the same way.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

-- 1. isVerified is admin-only, mirroring protect_user_roles exactly.
create or replace function protect_user_isverified()
returns trigger
language plpgsql
as $$
begin
  if auth.role() <> 'service_role'
     and NEW."isVerified" is distinct from OLD."isVerified" then
    raise exception 'isVerified is admin-managed';
  end if;

  return NEW;
end;
$$;

drop trigger if exists tr_user_isverified_protect on "User";
create trigger tr_user_isverified_protect
  before update on "User"
  for each row
  execute function protect_user_isverified();

-- 2. email must agree with auth.users. The GoTrue sync writes the same value that
--    auth.users already holds, so it passes; a client-supplied address does not.
create or replace function protect_user_email()
returns trigger
language plpgsql
as $$
begin
  if auth.role() <> 'service_role'
     and NEW.email is distinct from OLD.email
     and NEW.email is distinct from (
       select u.email from auth.users u where u.id::text = NEW.id
     ) then
    raise exception 'email must be changed through the auth flow';
  end if;

  return NEW;
end;
$$;

drop trigger if exists tr_user_email_protect on "User";
create trigger tr_user_email_protect
  before update on "User"
  for each row
  execute function protect_user_email();

-- Rollback: drop trigger tr_user_isverified_protect on "User";
--           drop trigger tr_user_email_protect on "User";
