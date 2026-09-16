-- Tier 1 — subscription foundation.
--
-- Adds the authoritative subscription state, an append-only plan audit trail,
-- and a concurrency-safe monthly upload quota. Also closes three audit findings
-- that are directly subscription-relevant:
--   H2  Supabase default ACL grants anon/authenticated ALL on new public tables,
--       so REVOKE FROM PUBLIC alone is a no-op — we revoke BY ROLE NAME.
--   H3  service_role table grants are not codified anywhere in the repo; a new
--       table created after the out-of-repo blanket grant can silently lack
--       admin-app access. Every new table gets an explicit GRANT.
--   H10 webhook_events had no provider event id (only a derived fingerprint),
--       so provider-side idempotency (Razorpay) was impossible.
--
-- Rollback:
--   drop table if exists public."PlanEvent";
--   drop table if exists public."UsageCounter";
--   drop function if exists public.reserve_video_upload(text, integer);
--   drop function if exists public.release_video_upload(text);
--   drop function if exists public.plan_status_next(text);
--   drop trigger if exists tr_user_plan_protect on public."User";
--   drop function if exists public.protect_user_plan();
--   alter table public."User"
--     drop column if exists plan,
--     drop column if exists "planStatus",
--     drop column if exists "planStartedAt",
--     drop column if exists "planRenewsAt",
--     drop column if exists "planRef";
--   alter table public.webhook_events drop column if exists provider_event_id;
--   (dropping the columns drops the column-level REVOKEs with them)

-- ---------------------------------------------------------------------------
-- 1. Subscription state on "User".
--    Plain text + CHECK, matching the existing convention in this codebase
--    (there are no Postgres ENUM types anywhere).
-- ---------------------------------------------------------------------------
alter table public."User"
  add column if not exists plan text not null default 'FREE',
  add column if not exists "planStatus" text not null default 'NONE',
  add column if not exists "planStartedAt" timestamptz,
  add column if not exists "planRenewsAt" timestamptz,
  add column if not exists "planRef" text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'User_plan_check' and conrelid = '"User"'::regclass) then
    alter table public."User" add constraint User_plan_check
      check (plan = any (array['FREE','PRO','ELITE']));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'User_planStatus_check' and conrelid = '"User"'::regclass) then
    alter table public."User" add constraint User_planStatus_check
      check ("planStatus" = any (array['NONE','ACTIVE','PAST_DUE','CANCELLED','EXPIRED','REFUNDED','CHARGEBACK']));
  end if;
end $$;

-- Column-level protection, mirroring the admin_role pattern
-- (supabase/migrations/202608150002_legal_rls.sql:89). Clients may READ their
-- own plan (the UI displays it) but must never be able to WRITE it.
revoke update (plan, "planStatus", "planStartedAt", "planRenewsAt", "planRef")
  on public."User" from anon, authenticated;

-- Defense in depth: a trigger that blocks non-service_role writes even if a
-- future migration grants an UPDATE. Mirrors protect_user_roles /
-- protect_admin_role (supabase/migrations/202608090001_moderation_hardening.sql:61).
create or replace function public.protect_user_plan()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if auth.role() <> 'service_role' and (
       new.plan is distinct from old.plan
    or new."planStatus" is distinct from old."planStatus"
    or new."planStartedAt" is distinct from old."planStartedAt"
    or new."planRenewsAt" is distinct from old."planRenewsAt"
    or new."planRef" is distinct from old."planRef"
  ) then
    raise exception 'plan fields are protected';
  end if;
  return new;
end;
$$;

drop trigger if exists tr_user_plan_protect on public."User";
create trigger tr_user_plan_protect
  before update on public."User"
  for each row
  execute function public.protect_user_plan();

-- Valid subscription state transitions. Mirrors the legal_next_statuses pattern
-- (supabase/migrations/202608150001_legal_schema.sql:212).
create or replace function public.plan_status_next(p_status text)
returns text[]
language sql
immutable
as $$
  select case p_status
    when 'NONE'       then array['ACTIVE','EXPIRED']
    when 'ACTIVE'     then array['ACTIVE','PAST_DUE','CANCELLED','EXPIRED','REFUNDED','CHARGEBACK']
    when 'PAST_DUE'   then array['ACTIVE','CANCELLED','EXPIRED','CHARGEBACK']
    when 'CANCELLED'  then array['ACTIVE','EXPIRED','REFUNDED']
    when 'EXPIRED'    then array['ACTIVE']
    when 'REFUNDED'   then array['EXPIRED','ACTIVE']
    when 'CHARGEBACK' then array['EXPIRED']
    else array[]::text[]
  end;
$$;

-- ---------------------------------------------------------------------------
-- 2. PlanEvent — append-only audit trail for every subscription transition.
--    Mirrors the admin_audit_log / security_events immutability pattern
--    (supabase/migrations/202608200002_security_hardening.sql:441-470).
-- ---------------------------------------------------------------------------
create table if not exists public."PlanEvent" (
  id            uuid primary key default gen_random_uuid(),
  "userId"      text not null,
  event         text not null,
  "fromPlan"    text,
  "toPlan"      text,
  "fromStatus"  text,
  "toStatus"    text,
  reason        text,
  actor         text,
  "providerRef" text,
  meta          jsonb not null default '{}'::jsonb,
  "createdAt"   timestamptz not null default now(),
  constraint "PlanEvent_event_check" check (event = any (array[
    'ACTIVATED','RENEWED','PAST_DUE','CANCELLED','EXPIRED',
    'REFUNDED','CHARGEBACK','MANUAL_GRANT','MANUAL_REVOKE','PLAN_CHANGED'
  ]))
);

create index if not exists "PlanEvent_user_idx" on public."PlanEvent" ("userId", "createdAt" desc);
create index if not exists "PlanEvent_provider_ref_idx" on public."PlanEvent" ("providerRef") where "providerRef" is not null;

alter table public."PlanEvent" enable row level security;
-- No policies: default-deny for every non-service role.
revoke all on public."PlanEvent" from anon, authenticated;
grant select, insert on public."PlanEvent" to service_role;

create or replace function public."PlanEvent_immutable"()
returns trigger
language plpgsql
as $$
begin
  raise exception 'PlanEvent is append-only';
end;
$$;

drop trigger if exists tr_plan_event_immutable on public."PlanEvent";
create trigger tr_plan_event_immutable
  before update or delete on public."PlanEvent"
  for each row
  execute function public."PlanEvent_immutable"();

-- ---------------------------------------------------------------------------
-- 3. UsageCounter — per-user, per-period usage for plan quotas.
--    The composite primary key IS the concurrency guard: the atomic
--    check-and-increment below takes a row lock, so N simultaneous uploads
--    against 1 remaining slot produce exactly 1 success (audit Phase 7).
-- ---------------------------------------------------------------------------
create table if not exists public."UsageCounter" (
  "userId"    text not null,
  period      text not null,
  metric      text not null,
  used        integer not null default 0,
  "updatedAt" timestamptz not null default now(),
  primary key ("userId", period, metric),
  constraint "UsageCounter_used_check" check (used >= 0),
  constraint "UsageCounter_metric_check" check (metric = any (array['video_upload']))
);

alter table public."UsageCounter" enable row level security;
revoke all on public."UsageCounter" from anon, authenticated;
grant select, insert, update, delete on public."UsageCounter" to service_role;

-- Atomic reserve: returns true only if a slot was actually consumed.
-- Limits are NOT hardcoded here — the caller passes the server-determined
-- limit from the single entitlement source (src/lib/entitlements.ts), so the
-- plan config exists in exactly one place and cannot drift.
create or replace function public.reserve_video_upload(p_user_id text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_period text := to_char((now() at time zone 'utc'), 'YYYY-MM');
  v_used integer;
begin
  if p_user_id is null or p_limit is null or p_limit < 1 then
    return false;
  end if;

  insert into public."UsageCounter" ("userId", period, metric, used)
  values (p_user_id, v_period, 'video_upload', 1)
  on conflict ("userId", period, metric)
  do update set used = public."UsageCounter".used + 1, "updatedAt" = now()
    where public."UsageCounter".used < p_limit
  returning used into v_used;

  -- No row returned => the WHERE guard rejected the update => limit reached.
  return v_used is not null;
end;
$$;

-- Release a reserved slot when the upload never produced a video (Bunny
-- create failed, session bind rejected, or the user abandoned it). Never
-- goes below zero.
create or replace function public.release_video_upload(p_user_id text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_period text := to_char((now() at time zone 'utc'), 'YYYY-MM');
begin
  update public."UsageCounter"
     set used = greatest(0, used - 1), "updatedAt" = now()
   where "userId" = p_user_id and period = v_period and metric = 'video_upload';
end;
$$;

revoke all on function public.reserve_video_upload(text, integer) from public;
revoke all on function public.reserve_video_upload(text, integer) from anon;
revoke all on function public.reserve_video_upload(text, integer) from authenticated;
grant execute on function public.reserve_video_upload(text, integer) to service_role;

revoke all on function public.release_video_upload(text) from public;
revoke all on function public.release_video_upload(text) from anon;
revoke all on function public.release_video_upload(text) from authenticated;
grant execute on function public.release_video_upload(text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. H10 — provider event id for real webhook idempotency.
--    The existing fingerprint is derived from our own fields; a provider's own
--    event id is the correct idempotency key (Razorpay redelivers events).
-- ---------------------------------------------------------------------------
alter table public.webhook_events add column if not exists provider_event_id text;

create unique index if not exists webhook_events_provider_event_uidx
  on public.webhook_events (source, provider_event_id)
  where provider_event_id is not null;
