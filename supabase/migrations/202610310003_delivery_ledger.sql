-- 202610310003_delivery_ledger.sql
--
-- Per-device delivery ledger (spec Part 4C, Part 5 "Per-device correctness").
--
-- push_delivery_queue is per (notification, user) — one row per recipient. That
-- is fine for Web Push, where a user historically had few browsers. A
-- notification to three devices must not be one undifferentiated attempt, and
-- a single successful device must not mask two failures.
--
-- This table records one row per (notification, device-or-subscription).
--
-- Existing Web Push behaviour is UNCHANGED: the queue is still the driver.
-- Ledger rows are written alongside it, so a failure here cannot stop a send.
--
-- Forward-only and idempotent: safe to re-run.
--
-- Rollback: drop table public.notification_deliveries.

create table if not exists public.notification_deliveries (
  id                  uuid primary key default gen_random_uuid(),
  notification_id     text not null,
  user_id             text not null,
  -- Which device this attempt targets. Exactly one of the two id columns is
  -- set, discriminated by `kind`.
  kind                text not null,
  subscription_id     uuid references public.push_subscriptions(id) on delete cascade,
  registration_id     uuid references public.device_registrations(id) on delete cascade,
  provider            text not null,
  state               text not null default 'PENDING',
  attempts            integer not null default 0,
  claim_token         uuid,
  claimed_at          timestamp with time zone,
  lease_expires_at    timestamp with time zone,
  next_attempt_at     timestamp with time zone not null default now(),
  -- Provider HTTP status, when one was received.
  provider_status     integer,
  provider_message_id text,
  -- Sanitised error text. Never a raw token or endpoint.
  last_error          text,
  accepted_at         timestamp with time zone,
  opened_at           timestamp with time zone,
  clicked_at          timestamp with time zone,
  final_failure_reason text,
  -- Idempotency: one ledger row per notification per device.
  idempotency_key     text not null,
  created_at          timestamp with time zone not null default now(),
  updated_at          timestamp with time zone not null default now(),
  constraint notification_deliveries_kind_check
    check (kind in ('WEB_PUSH', 'FCM')),
  constraint notification_deliveries_state_check
    check (state in ('PENDING', 'PROCESSING', 'ACCEPTED', 'RETRY_PENDING', 'FAILED', 'SUPPRESSED', 'EXPIRED')),
  constraint notification_deliveries_target_check
    check (
      (kind = 'WEB_PUSH' and subscription_id is not null and registration_id is null)
      or (kind = 'FCM' and registration_id is not null and subscription_id is null)
    )
);

comment on table public.notification_deliveries is
  'Per-device delivery attempt ledger. One row per notification per device.';
comment on column public.notification_deliveries.claim_token is
  'Lease token held by the worker that claimed this row. Cleared on completion.';
comment on column public.notification_deliveries.lease_expires_at is
  'After this instant an unfinished PROCESSING row may be reclaimed by another worker.';

-- Idempotency: the same notification can never create two ledger rows for the
-- same device. Producers use ON CONFLICT DO NOTHING against this.
create unique index if not exists idx_notification_deliveries_idem
  on public.notification_deliveries (idempotency_key);

-- Worker claim path: eligible rows, oldest first.
create index if not exists idx_notification_deliveries_due
  on public.notification_deliveries (next_attempt_at)
  where state in ('PENDING', 'RETRY_PENDING');

-- Lease recovery path: stuck PROCESSING rows.
create index if not exists idx_notification_deliveries_lease
  on public.notification_deliveries (lease_expires_at)
  where state = 'PROCESSING';

-- Admin/analytics: per-notification drilldown.
create index if not exists idx_notification_deliveries_notification
  on public.notification_deliveries (notification_id);

create index if not exists idx_notification_deliveries_user_state
  on public.notification_deliveries (user_id, state, created_at desc);

alter table public.notification_deliveries enable row level security;

-- RESTRICTIVE, not permissive — same reasoning as device_registrations. A
-- permissive `using (false)` is OR'd away by any future permissive policy and
-- protects nothing; a restrictive one is AND'd in and genuinely blocks. Proven
-- against a real database: permissive(false) + permissive(true) -> rows visible;
-- restrictive(false) + permissive(true) -> 0 rows.
drop policy if exists notification_deliveries_deny_api on public.notification_deliveries;
create policy notification_deliveries_deny_api
  on public.notification_deliveries
  as restrictive for all
  to anon, authenticated
  using (false)
  with check (false);

create or replace function public.touch_notification_delivery_updated_at()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists trg_notification_deliveries_updated_at on public.notification_deliveries;
create trigger trg_notification_deliveries_updated_at
  before update on public.notification_deliveries
  for each row execute function public.touch_notification_delivery_updated_at();

-- ── Fan-out: materialise ledger rows for a notification's targets ────────
-- Called by the sender (service role) before dispatching. Idempotent: re-running
-- for the same notification creates no duplicate ledger rows.
--
-- Returns the number of ledger rows that now exist for this notification.
create or replace function public.ensure_notification_deliveries(
  p_notification_id text,
  p_user_id text
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_count integer;
begin
  -- Web Push targets: active browser subscriptions for the user.
  insert into public.notification_deliveries (
    notification_id, user_id, kind, subscription_id, provider, idempotency_key
  )
  select
    p_notification_id,
    p_user_id,
    'WEB_PUSH',
    s.id,
    'web-push',
    p_notification_id || ':web:' || s.id::text
  from public.push_subscriptions s
  where s.user_id = p_user_id
    and s.revoked_at is null
  on conflict (idempotency_key) do nothing;

  -- Native targets: active FCM devices for the user.
  --
  -- Gated on the same `fcm_enabled` switch the sender reads. Without this the
  -- fan-out would create a PENDING ledger row for every registered device even
  -- when native delivery is deliberately switched off, so the ledger (and any
  -- aggregate over it) would claim native volume that was never attempted.
  -- Fail-closed: a missing app_setting row (migration 0004 not applied) means no
  -- FCM ledger rows, matching the sender's behaviour.
  insert into public.notification_deliveries (
    notification_id, user_id, kind, registration_id, provider, idempotency_key
  )
  select
    p_notification_id,
    p_user_id,
    'FCM',
    d.id,
    'fcm',
    p_notification_id || ':fcm:' || d.id::text
  from public.device_registrations d
  where d.user_id = p_user_id
    and d.revoked_at is null
    and d.status = 'active'
    and exists (
      select 1 from public.app_setting
      where key = 'fcm_enabled' and value = 'true'
    )
  on conflict (idempotency_key) do nothing;

  select count(*) into v_count
  from public.notification_deliveries
  where notification_id = p_notification_id;

  return v_count;
end;
$function$;

comment on function public.ensure_notification_deliveries is
  'Idempotently materialises one ledger row per active target device for a notification.';

-- ── Atomic claim with lease ──────────────────────────────────────────────
-- FOR UPDATE SKIP LOCKED so concurrent workers never take the same row.
-- A worker that crashes leaves a PROCESSING row; its expired lease is
-- reclaimed by the same query (the lease branch).
create or replace function public.claim_notification_deliveries(
  p_batch integer default 25,
  p_lease_seconds integer default 120
)
returns setof public.notification_deliveries
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_token uuid := gen_random_uuid();
  v_batch integer := greatest(least(coalesce(p_batch, 25), 200), 1);
begin
  -- Recover abandoned leases first so they rejoin the pool.
  update public.notification_deliveries
  set state = 'RETRY_PENDING',
      claim_token = null,
      claimed_at = null,
      lease_expires_at = null,
      next_attempt_at = now(),
      last_error = coalesce(last_error, 'lease_expired')
  where state = 'PROCESSING'
    and lease_expires_at is not null
    and lease_expires_at < now();

  return query
  with claimed as (
    select id
    from public.notification_deliveries
    where state in ('PENDING', 'RETRY_PENDING')
      and next_attempt_at <= now()
      and attempts < 5
    order by next_attempt_at
    limit v_batch
    for update skip locked
  )
  update public.notification_deliveries d
  set state = 'PROCESSING',
      claim_token = v_token,
      claimed_at = now(),
      lease_expires_at = now() + make_interval(secs => greatest(coalesce(p_lease_seconds, 120), 10)),
      attempts = d.attempts + 1,
      updated_at = now()
  from claimed c
  where d.id = c.id
  returning d.*;
end;
$function$;

comment on function public.claim_notification_deliveries is
  'Atomically claims a batch of due deliveries under a lease, recovering abandoned leases first.';

-- ── Provider outcome recording ──────────────────────────────────────────
create or replace function public.complete_notification_delivery(
  p_id uuid,
  p_claim_token uuid,
  p_state text,
  p_provider_status integer default null,
  p_provider_message_id text default null,
  p_last_error text default null,
  p_next_attempt_at timestamp with time zone default null
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_updated integer;
begin
  if p_state not in ('ACCEPTED', 'RETRY_PENDING', 'FAILED', 'SUPPRESSED', 'EXPIRED') then
    raise exception 'Invalid terminal delivery state %', p_state;
  end if;

  update public.notification_deliveries
  set state = p_state,
      claim_token = null,
      claimed_at = null,
      lease_expires_at = null,
      provider_status = coalesce(p_provider_status, provider_status),
      provider_message_id = coalesce(p_provider_message_id, provider_message_id),
      last_error = case when p_state = 'ACCEPTED' then null else left(coalesce(p_last_error, last_error), 500) end,
      accepted_at = case when p_state = 'ACCEPTED' then now() else accepted_at end,
      final_failure_reason = case when p_state in ('FAILED', 'SUPPRESSED', 'EXPIRED') then left(coalesce(p_last_error, final_failure_reason), 500) else final_failure_reason end,
      next_attempt_at = coalesce(p_next_attempt_at, next_attempt_at),
      updated_at = now()
  where id = p_id
    -- p_claim_token is null on the non-leased sender path (the Edge Function
    -- writes an outcome without first claiming). `claim_token = null` would be
    -- NULL in SQL and match nothing, so an explicit null check is required.
    and (p_claim_token is null or claim_token = p_claim_token)
    -- A terminal delivery is final. Without this, the state ONLY depended on
    -- whichever ack arrived last. The reachable case is concurrent dispatch
    -- (see Defect C): the INSERT trigger fires net.http_post immediately while
    -- process_push_queue selects the same still-pending row on its 2-minute
    -- cron, so two invocations can run for one notification. Invocation A gets
    -- a 201 and acks ACCEPTED; invocation B hits a transient blip and acks
    -- RETRY_PENDING — overwriting the record of a delivery that really
    -- succeeded, and re-sending it if a worker ever acts on the ledger.
    -- This is NOT reachable sequentially: a clean success marks the queue row
    -- 'sent', and the processor only selects 'pending'.
    -- Enforcing it here keeps the SQL in agreement with the documented state
    -- machine (TERMINAL_DELIVERY_STATES), which the TS copy has always claimed.
    and state not in ('ACCEPTED', 'FAILED', 'SUPPRESSED', 'EXPIRED');

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$function$;

comment on function public.complete_notification_delivery is
  'Records a delivery outcome. Only moves a NON-terminal row: ACCEPTED/FAILED/SUPPRESSED/EXPIRED are final and a later ack returns false without writing, so a concurrently-dispatched second attempt (Defect C) cannot overwrite the record of a delivery that already succeeded. When a claim token is supplied it must match the row''s token, so one leased worker cannot overwrite another''s claim. A null token bypasses the token check: that is the deliberate non-leased sender path (the Edge Function acks without first claiming), and the function is service_role-only, so it is an internal convention rather than a security boundary.';

-- ── Suppress helpers ────────────────────────────────────────────────────
-- Mark every still-open delivery for a notification as suppressed
-- (preference off, no targets, notification missing).
create or replace function public.suppress_notification_deliveries(
  p_notification_id text,
  p_reason text
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_count integer;
begin
  with done as (
    update public.notification_deliveries
    set state = 'SUPPRESSED',
        final_failure_reason = left(coalesce(p_reason, 'suppressed'), 500),
        claim_token = null,
        claimed_at = null,
        lease_expires_at = null,
        updated_at = now()
    where notification_id = p_notification_id
      and state in ('PENDING', 'RETRY_PENDING', 'PROCESSING')
    returning 1
  )
  select count(*) into v_count from done;
  return v_count;
end;
$function$;

create or replace function public.expire_stale_notification_deliveries(p_max_age_hours integer default 72)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_count integer;
begin
  with done as (
    update public.notification_deliveries
    set state = 'EXPIRED',
        final_failure_reason = 'expired',
        claim_token = null,
        claimed_at = null,
        lease_expires_at = null,
        updated_at = now()
    where state in ('PENDING', 'RETRY_PENDING', 'PROCESSING')
      and created_at < now() - make_interval(hours => greatest(coalesce(p_max_age_hours, 72), 1))
    returning 1
  )
  select count(*) into v_count from done;
  return v_count;
end;
$function$;

-- ── Aggregates for the admin console ────────────────────────────────────
create or replace function public.notification_delivery_stats(p_hours integer default 24)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  with windowed as (
    select state
    from public.notification_deliveries
    where created_at > now() - make_interval(hours => greatest(coalesce(p_hours, 24), 1))
  )
  select jsonb_build_object(
    'windowHours', greatest(coalesce(p_hours, 24), 1),
    'total', (select count(*) from windowed),
    'byState', coalesce(
      (
        select jsonb_object_agg(s.state, s.n)
        from (select state, count(*) as n from windowed group by state) s
      ),
      '{}'::jsonb
    )
  );
$function$;

grant select, insert, update, delete on public.notification_deliveries to service_role;

revoke all on function public.ensure_notification_deliveries(text, text) from public, anon, authenticated;
grant execute on function public.ensure_notification_deliveries(text, text) to service_role;

revoke all on function public.claim_notification_deliveries(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_notification_deliveries(integer, integer) to service_role;

revoke all on function public.complete_notification_delivery(uuid, uuid, text, integer, text, text, timestamp with time zone) from public, anon, authenticated;
grant execute on function public.complete_notification_delivery(uuid, uuid, text, integer, text, text, timestamp with time zone) to service_role;

revoke all on function public.suppress_notification_deliveries(text, text) from public, anon, authenticated;
grant execute on function public.suppress_notification_deliveries(text, text) to service_role;

revoke all on function public.expire_stale_notification_deliveries(integer) from public, anon, authenticated;
grant execute on function public.expire_stale_notification_deliveries(integer) to service_role;

revoke all on function public.notification_delivery_stats(integer) from public, anon, authenticated;
grant execute on function public.notification_delivery_stats(integer) to service_role;
