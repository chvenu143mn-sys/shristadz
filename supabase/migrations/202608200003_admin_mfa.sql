-- 2.6 Admin MFA (TOTP)
alter table public."User"
  add column if not exists "totpSecret" text,
  add column if not exists "totpEnabled" boolean not null default false,
  add column if not exists "totpConfirmedAt" timestamptz;