-- 202610310001_notification_domain_extend.sql
--
-- Additive extension of the canonical Notification record (spec Part 4A).
-- The live table is missing actor/expiry/dedupe/collapse/schema-version fields
-- that the unified engine needs. Nothing here is required by the existing
-- dispatch path, so this migration cannot break the running Web Push pipeline.
--
-- Forward-only and idempotent: safe to re-run.
--
-- Rollback: drop the added columns (they are additive; no existing reader
-- depends on them, and Notification.* current columns are untouched).
--
-- NOTE: "Notification" uses camelCase quoted columns, so every reference below
-- must stay double-quoted — including inside index predicates.

alter table public."Notification"
  add column if not exists "actorId" text,
  add column if not exists "route" text,
  add column if not exists "expiresAt" timestamp with time zone,
  add column if not exists "dedupeKey" text,
  add column if not exists "collapseKey" text,
  add column if not exists "schemaVersion" integer not null default 1;

comment on column public."Notification"."actorId" is
  'User who caused the notification. Null for system-originated rows.';
comment on column public."Notification"."route" is
  'Pre-resolved in-app deep link. When null the client derives it from type+data.';
comment on column public."Notification"."expiresAt" is
  'After this instant the notification is no longer worth pushing. Null = use the type default TTL.';
comment on column public."Notification"."dedupeKey" is
  'Stable key that collapses equivalent events (e.g. like:video:<id>).';
comment on column public."Notification"."collapseKey" is
  'Provider collapse/group identifier so equivalent pushes replace instead of stack.';
comment on column public."Notification"."schemaVersion" is
  'Payload/semantic version of this notification record.';

-- Unread-first listing for the activity feed already has an index
-- (idx_notification_unread). This one supports expiry sweeps.
create index if not exists idx_notification_expires_at
  on public."Notification" ("expiresAt")
  where "expiresAt" is not null;

-- Supports dedupe lookups used by producers that group repeated events.
create index if not exists idx_notification_dedupe
  on public."Notification" ("userId", "dedupeKey")
  where "dedupeKey" is not null;

-- The expiry sweep reads unread rows past their expiry. Partial index keeps it
-- tiny and does not touch the hot read path.
create index if not exists idx_notification_expired_unread
  on public."Notification" ("expiresAt")
  where "isRead" = false and "expiresAt" is not null;
