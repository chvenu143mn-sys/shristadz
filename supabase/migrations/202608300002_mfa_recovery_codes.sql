-- 202608300002 — MFA recovery codes
--
-- Recovery codes give an admin who lost their authenticator a way back in.
-- Codes are stored as SHA-256 hashes (salt is the code prefix; codes are
-- 128-bit random, so rainbow tables are irrelevant) with a used flag.
-- Single-use: marking one consumed is a separate UPDATE guarded by
-- used_at IS NULL to prevent races.

alter table public."User"
  add column if not exists "totpRecoveryCodes" jsonb not null default '[]'::jsonb;

comment on column public."User"."totpRecoveryCodes" is
  'MFA recovery codes: [{h: sha256hex, usedAt: timestamptz|null}] — replaces previous set on regenerate';
