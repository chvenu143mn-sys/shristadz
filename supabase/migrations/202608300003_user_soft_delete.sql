-- 202608300003 — User soft-delete column for GDPR/DPDP data-deletion flow
alter table public."User"
  add column if not exists "deletedAt" timestamp with time zone;

create index if not exists user_deleted_at_idx on public."User" ("deletedAt");

comment on column public."User"."deletedAt" is
  'Set when the user requests account deletion (GDPR/DPDP). When non-null, PII is replaced with anonymized values and the profile is effectively disabled.';