-- 202610310002_device_registrations.sql
--
-- Native (FCM) device registry — kept SEPARATE from push_subscriptions by
-- design (spec Part 4B: "Do not use browser Web Push fields to store FCM
-- tokens"). push_subscriptions stays exactly as it is for the live PWA path.
--
-- Forward-only and idempotent: safe to re-run.
--
-- Rollback: drop table public.device_registrations (cascade drops its policies).
--
-- Security posture mirrors the existing push tables: RLS enabled, and a
-- deny-all policy for anon/authenticated. All reads and writes go through
-- SECURITY DEFINER functions that derive the user from auth.uid(). Raw tokens
-- are never exposed to a client.

create table if not exists public.device_registrations (
  id                  uuid primary key default gen_random_uuid(),
  user_id             text not null references public."User"(id) on delete cascade,
  platform            text not null,
  provider            text not null default 'fcm',
  -- Raw provider token. Never returned to a client; see the deny-all policy.
  token               text not null,
  -- Stable hash of the token, used for uniqueness/dedupe without comparing
  -- the raw secret in indexes and logs.
  token_hash          text not null,
  installation_id     text,
  app_version         text,
  os_version          text,
  device_name         text,
  locale              text,
  time_zone           text,
  permission_state    text not null default 'unknown',
  status              text not null default 'active',
  last_token_refresh_at   timestamp with time zone,
  last_seen_at            timestamp with time zone default now(),
  last_provider_ok_at     timestamp with time zone,
  last_provider_error     text,
  revoked_at              timestamp with time zone,
  created_at              timestamp with time zone not null default now(),
  updated_at              timestamp with time zone not null default now(),
  constraint device_registrations_platform_check
    check (platform in ('ANDROID', 'IOS')),
  constraint device_registrations_provider_check
    check (provider in ('fcm')),
  constraint device_registrations_status_check
    check (status in ('active', 'inactive', 'revoked')),
  constraint device_registrations_permission_check
    check (permission_state in ('unknown', 'granted', 'denied', 'provisional', 'not_determined')),
  -- The token may be EMPTY on a revoked row: every revoke path (revoke_device_
  -- registration, revoke_all_device_registrations, mark_device_registration_
  -- expired) deliberately blanks the raw token, and the table comment says so.
  -- Requiring >= 16 unconditionally made all three revocations fail with
  -- "violates check constraint device_registrations_token_len" — so logout and
  -- account-switch were broken. A blanked token is never sent anywhere: the
  -- provider read (get_user_device_registrations) filters to
  -- `revoked_at is null and status = 'active'`, and the sender additionally
  -- drops empty tokens. Verified against a real database.
  constraint device_registrations_token_len
    check (token = '' or char_length(token) between 16 and 4096)
);

-- Re-assert the token-length constraint idempotently, so a database that
-- already carries the stricter version converges on re-apply. The inline
-- definition above only takes effect on a fresh CREATE (the statement is
-- `create table if not exists`), so without this block an already-applied
-- environment would keep the broken constraint.
alter table public.device_registrations
  drop constraint if exists device_registrations_token_len;
alter table public.device_registrations
  add constraint device_registrations_token_len
  check (token = '' or char_length(token) between 16 and 4096);

comment on table public.device_registrations is
  'Native push device registrations (FCM). Distinct from push_subscriptions, which holds browser Web Push endpoints.';
comment on column public.device_registrations.token is
  'Raw FCM registration token. Server-only; never exposed through an API response.';
comment on column public.device_registrations.token_hash is
  'SHA-256 hex of the token, for uniqueness and safe identification in logs/admin views.';

-- One row per (platform, token_hash) per user. A token is device-unique, so a
-- re-registration refreshes the existing row instead of duplicating it.
create unique index if not exists idx_device_registrations_user_token
  on public.device_registrations (user_id, token_hash);

-- Delivery resolution: active devices for a user.
create index if not exists idx_device_registrations_active
  on public.device_registrations (user_id, platform)
  where revoked_at is null and status = 'active';

-- Admin console: find registrations bearing a given token without exposing it.
create index if not exists idx_device_registrations_token_hash
  on public.device_registrations (token_hash);

alter table public.device_registrations enable row level security;

-- Deny-all for API roles, matching push_subscriptions/push_delivery_queue.
-- Service role and SECURITY DEFINER functions bypass RLS.
--
-- RESTRICTIVE, not permissive. Postgres ORs permissive policies together and
-- ANDs restrictive ones in. A `permissive ... using (false)` policy therefore
-- contributes NOTHING: `false OR true` is still true, so the row is exposed the
-- moment any later permissive policy is added to this table (verified against a
-- real database: shipped form + an added permissive policy -> rows visible;
-- restrictive form + the same policy -> still 0 rows). Only RLS being enabled
-- with no permissive policy protects the table today. Declaring this
-- restrictive makes it a real backstop rather than decoration.
drop policy if exists device_registrations_deny_api on public.device_registrations;
create policy device_registrations_deny_api
  on public.device_registrations
  as restrictive for all
  to anon, authenticated
  using (false)
  with check (false);

-- ── updated_at maintenance (mirrors touch_push_subscription_updated_at) ──
create or replace function public.touch_device_registration_updated_at()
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

drop trigger if exists trg_device_registrations_updated_at on public.device_registrations;
create trigger trg_device_registrations_updated_at
  before update on public.device_registrations
  for each row execute function public.touch_device_registration_updated_at();

-- ── Owner-scoped RPCs ───────────────────────────────────────────────────
-- The server derives the user from auth.uid(). A client-supplied user id is
-- never trusted (spec Part 8: "Never trust a client-supplied user ID").

create or replace function public.upsert_device_registration(
  p_platform text,
  p_token text,
  p_installation_id text default null,
  p_app_version text default null,
  p_os_version text default null,
  p_device_name text default null,
  p_locale text default null,
  p_time_zone text default null,
  p_permission_state text default 'unknown'
)
returns uuid
language plpgsql
security definer
-- 'extensions' is REQUIRED: digest() lives there (pgcrypto), not in 'public' or
-- pg_catalog. With a bare 'public' path the call fails at runtime with
-- 42883 "function digest(text, unknown) does not exist" — verified against a
-- real database. encode() is in pg_catalog and gen_random_uuid() is in both, so
-- digest is the only call here that needs it.
set search_path to 'public', 'extensions'
as $function$
declare
  v_user_id text;
  v_id uuid;
  v_platform text;
  v_hash text;
begin
  v_user_id := auth.uid()::text;
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  v_platform := upper(trim(coalesce(p_platform, '')));
  if v_platform not in ('ANDROID', 'IOS') then
    raise exception 'Unsupported platform';
  end if;

  if p_token is null or char_length(p_token) < 16 or char_length(p_token) > 4096 then
    raise exception 'Invalid token';
  end if;

  v_hash := encode(digest(p_token, 'sha256'), 'hex');

  insert into public.device_registrations (
    user_id, platform, provider, token, token_hash, installation_id,
    app_version, os_version, device_name, locale, time_zone, permission_state,
    status, last_token_refresh_at, last_seen_at
  )
  values (
    v_user_id, v_platform, 'fcm', p_token, v_hash, p_installation_id,
    p_app_version, p_os_version, p_device_name, p_locale, p_time_zone,
    coalesce(p_permission_state, 'unknown'),
    'active', now(), now()
  )
  on conflict (user_id, token_hash) do update set
    token = excluded.token,
    platform = excluded.platform,
    installation_id = coalesce(excluded.installation_id, public.device_registrations.installation_id),
    app_version = coalesce(excluded.app_version, public.device_registrations.app_version),
    os_version = coalesce(excluded.os_version, public.device_registrations.os_version),
    device_name = coalesce(excluded.device_name, public.device_registrations.device_name),
    locale = coalesce(excluded.locale, public.device_registrations.locale),
    time_zone = coalesce(excluded.time_zone, public.device_registrations.time_zone),
    permission_state = excluded.permission_state,
    status = 'active',
    revoked_at = null,
    last_token_refresh_at = now(),
    last_seen_at = now(),
    updated_at = now()
  returning id into v_id;

  return v_id;
end;
$function$;

comment on function public.upsert_device_registration is
  'Registers or refreshes an FCM device for the authenticated user. Token is stored raw but its hash is the uniqueness key.';

create or replace function public.revoke_device_registration(p_token text)
returns void
language plpgsql
security definer
-- 'extensions' required for digest() — see upsert_device_registration above.
set search_path to 'public', 'extensions'
as $function$
declare
  v_user_id text;
  v_hash text;
begin
  v_user_id := auth.uid()::text;
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_token is null or p_token = '' then
    return;
  end if;

  v_hash := encode(digest(p_token, 'sha256'), 'hex');

  update public.device_registrations
  set status = 'revoked',
      revoked_at = now(),
      token = '',
      updated_at = now()
  where user_id = v_user_id
    and token_hash = v_hash
    and revoked_at is null;
end;
$function$;

comment on function public.revoke_device_registration is
  'Revokes (and blanks the token of) a device owned by the caller. Ownership is enforced by auth.uid().';

-- Logout / account-switch: revoke every device for the caller.
create or replace function public.revoke_all_device_registrations()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id text;
  v_count integer;
begin
  v_user_id := auth.uid()::text;
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  with done as (
    update public.device_registrations
    set status = 'revoked',
        revoked_at = now(),
        token = '',
        updated_at = now()
    where user_id = v_user_id
      and revoked_at is null
    returning 1
  )
  select count(*) into v_count from done;

  return v_count;
end;
$function$;

comment on function public.revoke_all_device_registrations is
  'Revokes all of the caller''s devices. Used on logout and account switch.';

-- Provider-side use (service role only): resolve active devices for delivery.
create or replace function public.get_user_device_registrations(p_user_id text)
returns setof public.device_registrations
language sql
stable
security definer
set search_path to 'public'
as $function$
  select * from public.device_registrations
  where user_id = p_user_id
    and revoked_at is null
    and status = 'active'
  order by last_seen_at desc nulls last;
$function$;

comment on function public.get_user_device_registrations is
  'Active FCM devices for a user. Called by the sender with the service role.';

-- Provider-side use: invalidate a token FCM reported as gone (404/410).
create or replace function public.mark_device_registration_expired(p_token_hash text)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.device_registrations
  set status = 'revoked',
      revoked_at = now(),
      token = '',
      last_provider_error = 'provider_gone',
      updated_at = now()
  where token_hash = p_token_hash
    and revoked_at is null;
$function$;

comment on function public.mark_device_registration_expired is
  'Revokes a device whose token the provider reported as permanently gone.';

-- Grants: owner-scoped RPCs to authenticated; provider RPCs to service_role only.
revoke all on function public.upsert_device_registration(text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.upsert_device_registration(text, text, text, text, text, text, text, text, text) to authenticated;

revoke all on function public.revoke_device_registration(text) from public, anon;
grant execute on function public.revoke_device_registration(text) to authenticated;

revoke all on function public.revoke_all_device_registrations() from public, anon;
grant execute on function public.revoke_all_device_registrations() to authenticated;

revoke all on function public.get_user_device_registrations(text) from public, anon, authenticated;
grant execute on function public.get_user_device_registrations(text) to service_role;

revoke all on function public.mark_device_registration_expired(text) from public, anon, authenticated;
grant execute on function public.mark_device_registration_expired(text) to service_role;

-- The table itself was created by this migration; the admin app uses the
-- service role, which bypasses RLS. Grant explicitly for completeness.
grant select, insert, update, delete on public.device_registrations to service_role;
