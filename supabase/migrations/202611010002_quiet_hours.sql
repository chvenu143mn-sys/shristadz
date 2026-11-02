-- 202611010002_quiet_hours.sql
--
-- User-configurable quiet hours (spec Part 10D).
--
-- Model: one row per user. Times are stored as minute-of-day in the user's
-- own timezone; the enforcement function does the timezone conversion, so the
-- stored values never depend on the server's clock.
--
-- Enforcement is a DEFERRAL, not a suppression: the sender checks
-- notification_quiet_hours_next_allowed(); when it returns a future timestamp,
-- the queue/ledger rows are left PENDING with next_attempt_at set to that
-- timestamp, so process_push_queue picks them up after quiet hours end.
--
-- Security/account types are never deferred (policy), plus an optional
-- per-user exempt list.
--
-- Forward-only and idempotent: safe to re-run.

create table if not exists public.notification_quiet_hours (
  user_id       text primary key references public."User"(id) on delete cascade,
  enabled       boolean not null default false,
  timezone      text not null default 'UTC',
  start_minute  integer not null default 22 * 60,   -- 22:00
  end_minute    integer not null default 8 * 60,    -- 08:00 (overnight)
  days          integer[] not null default array[0,1,2,3,4,5,6], -- 0=Sun..6=Sat
  exempt_types  text[] not null default '{}',
  updated_at    timestamp with time zone not null default now(),
  constraint notification_quiet_hours_minute_check
    check (start_minute between 0 and 1439 and end_minute between 0 and 1439),
  constraint notification_quiet_hours_days_check
    check (array_length(days, 1) between 1 and 7),
  constraint notification_quiet_hours_tz_check
    check (char_length(timezone) between 1 and 64)
);

comment on table public.notification_quiet_hours is
  'Quiet hours per user. Enforcement defers delivery to after the window.';
comment on column public.notification_quiet_hours.days is
  'Days of week the window applies to (0=Sunday..6=Saturday).';
comment on column public.notification_quiet_hours.exempt_types is
  'Notification types that are never deferred (in addition to SECURITY/ACCOUNT_UPDATE).';

-- ── Enforcement function ────────────────────────────────────────────────
-- Returns the next instant the user may receive a push of the given type,
-- or NULL if now is outside the quiet window (deliver immediately).
create or replace function public.notification_quiet_hours_next_allowed(
  p_user_id text,
  p_type text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_enabled boolean;
  v_tz text;
  v_start integer;
  v_end integer;
  v_days integer[];
  v_exempt text[];
  v_now timestamptz := now();
  v_local timestamp;
  v_minute integer;
  v_dow integer;
  v_within boolean;
  v_cursor timestamptz := v_now;
  v_cursor_local timestamp;
  v_cursor_dow integer;
  v_allowed boolean;
begin
  select enabled, timezone, start_minute, end_minute, days, exempt_types
    into v_enabled, v_tz, v_start, v_end, v_days, v_exempt
    from public.notification_quiet_hours
    where user_id = p_user_id;

  if not coalesce(v_enabled, false) then
    return jsonb_build_object('nextAllowedAt', null);
  end if;

  -- Security/account types are never deferred.
  if coalesce(p_type, '') in ('SECURITY', 'ACCOUNT_UPDATE') then
    return jsonb_build_object('nextAllowedAt', null);
  end if;
  if p_type is not null and p_type = any(coalesce(v_exempt, '{}')) then
    return jsonb_build_object('nextAllowedAt', null);
  end if;

  v_local := (v_now at time zone v_tz);
  v_minute := extract(hour from v_local)::int * 60 + extract(minute from v_local)::int;
  v_dow := extract(isodow from v_local)::int % 7;  -- 0=Sun..6=Sat

  if v_start < v_end then
    v_within := v_minute >= v_start and v_minute < v_end;
  else
    -- Overnight window: wraps at midnight.
    v_within := v_minute >= v_start or v_minute < v_end;
  end if;

  if not v_within then
    return jsonb_build_object('nextAllowedAt', null);
  end if;

  -- We are INSIDE the window. Compute the moment it ends (the next allowed
  -- instant), then roll forward to the first enabled day.
  --   - Non-wrap [start, end): window ends today at `end`.
  --   - Wrap [start, 1440) + [0, end): if we are in the evening segment
  --     (minute >= start) the window ends tomorrow at `end`; otherwise it
  --     ends today at `end`.
  if v_start < v_end then
    v_cursor := (v_local::date + make_interval(mins => v_end)) at time zone v_tz;
  else
    if v_minute >= v_start then
      v_cursor := (v_local::date + interval '1 day' + make_interval(mins => v_end)) at time zone v_tz;
    else
      v_cursor := (v_local::date + make_interval(mins => v_end)) at time zone v_tz;
    end if;
  end if;

  -- Roll forward until the target day is enabled (also guarantees future).
  for i in 1..8 loop
    v_cursor_local := (v_cursor at time zone v_tz);
    v_cursor_dow := extract(isodow from v_cursor_local)::int % 7;
    if v_cursor_dow = any(v_days) then
      return jsonb_build_object('nextAllowedAt', v_cursor);
    end if;
    v_cursor := v_cursor + interval '1 day';
  end loop;

  -- Safety net (days non-empty, should not be reached).
  return jsonb_build_object('nextAllowedAt', v_now + interval '7 days');
end;
$function$;

comment on function public.notification_quiet_hours_next_allowed is
  'Returns {"nextAllowedAt": <timestamptz>} when the user is inside quiet hours for this type, else {"nextAllowedAt": null}.';

-- ── Owner-scoped RPCs ──────────────────────────────────────────────────
create or replace function public.get_my_quiet_hours()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_user_id text := auth.uid()::text;
  v_row public.notification_quiet_hours;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_row from public.notification_quiet_hours where user_id = v_user_id;
  if v_row.user_id is null then
    return jsonb_build_object('enabled', false, 'timezone', 'UTC', 'startMinute', 1320, 'endMinute', 480, 'days', '[0,1,2,3,4,5,6]'::jsonb, 'exemptTypes', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'enabled', v_row.enabled,
    'timezone', v_row.timezone,
    'startMinute', v_row.start_minute,
    'endMinute', v_row.end_minute,
    'days', to_jsonb(v_row.days),
    'exemptTypes', to_jsonb(v_row.exempt_types)
  );
end;
$function$;

create or replace function public.set_my_quiet_hours(
  p_enabled boolean,
  p_timezone text default 'UTC',
  p_start_minute integer default 1320,
  p_end_minute integer default 480,
  p_days integer[] default array[0,1,2,3,4,5,6],
  p_exempt_types text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id text := auth.uid()::text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_start_minute < 0 or p_start_minute > 1439 or p_end_minute < 0 or p_end_minute > 1439 then
    raise exception 'Invalid minute range';
  end if;
  insert into public.notification_quiet_hours (user_id, enabled, timezone, start_minute, end_minute, days, exempt_types, updated_at)
  values (v_user_id, p_enabled, p_timezone, p_start_minute, p_end_minute, p_days, p_exempt_types, now())
  on conflict (user_id) do update set
    enabled = excluded.enabled,
    timezone = excluded.timezone,
    start_minute = excluded.start_minute,
    end_minute = excluded.end_minute,
    days = excluded.days,
    exempt_types = excluded.exempt_types,
    updated_at = now();
  return jsonb_build_object('ok', true);
end;
$function$;

-- Grants
revoke all on function public.notification_quiet_hours_next_allowed(text, text) from public, anon, authenticated;
grant execute on function public.notification_quiet_hours_next_allowed(text, text) to service_role;

revoke all on function public.get_my_quiet_hours() from public, anon;
grant execute on function public.get_my_quiet_hours() to authenticated;

revoke all on function public.set_my_quiet_hours(boolean, text, integer, integer, integer[], text[]) from public, anon;
grant execute on function public.set_my_quiet_hours(boolean, text, integer, integer, integer[], text[]) to authenticated;

grant select, insert, update, delete on public.notification_quiet_hours to service_role;
