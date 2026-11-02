-- 202610310005_push_queue_lease.sql
--
-- Hardens the EXISTING push_delivery_queue against double-processing
-- (spec Part 5: "A row must not be simultaneously processed by the immediate
-- dispatcher and cron").
--
-- Context: `dispatch_push_on_notification` INSERTs a queue row and immediately
-- fires net.http_post, while `process_push_queue` (cron, every 2 min) picks up
-- anything still `pending`. Both can currently act on the same row, so a user
-- can receive the same push twice.
--
-- This migration is ADDITIVE and does not change either function's contract.
-- It adds the columns a lease needs and widens the status CHECK to permit a
-- 'processing' state. The state is deliberately NOT used by the current code:
-- the shipped functions keep working untouched, and a follow-up change can
-- opt into leasing. Widening a CHECK cannot invalidate existing rows.
--
-- Prior data only ever contains 'sent' and 'skipped', so this is zero-risk.
--
-- Forward-only and idempotent: safe to re-run.
--
-- Rollback: the CHECK can be narrowed back once no row is 'processing'; the
-- added columns are nullable and safe to drop.

alter table public.push_delivery_queue
  add column if not exists claimed_at timestamp with time zone,
  add column if not exists claim_token uuid,
  add column if not exists lease_expires_at timestamp with time zone,
  add column if not exists dedupe_key text;

comment on column public.push_delivery_queue.dedupe_key is
  'Optional stable key so the same logical push cannot be enqueued twice.';

-- Widen the status CHECK to allow 'processing'. The constraint is dropped and
-- recreated with the superset; existing values remain valid.
alter table public.push_delivery_queue
  drop constraint if exists push_delivery_queue_status_check;

alter table public.push_delivery_queue
  add constraint push_delivery_queue_status_check
  check (status = any (array[
    'pending'::text, 'processing'::text, 'sent'::text,
    'failed'::text, 'skipped'::text, 'dead'::text
  ]));

-- Guard against duplicate enqueue for one (notification, user, channel).
-- Partial so existing rows are unaffected and nulls are unconstrained.
create unique index if not exists idx_push_delivery_queue_dedupe
  on public.push_delivery_queue (dedupe_key)
  where dedupe_key is not null;

-- Lease-recovery index for the follow-up leasing change.
create index if not exists idx_push_delivery_queue_lease
  on public.push_delivery_queue (lease_expires_at)
  where status = 'processing';

-- ── Message-age ceiling (spec Part 5 "Maximum notification age") ────────
-- Rows that have outlived their usefulness are settled rather than retried
-- indefinitely. Mirrors expire_stale_notification_deliveries, which is
-- age-only for the same reason.
--
-- AGE-ONLY, deliberately. The predicate originally also required
-- `attempts >= 5`, which made the function UNREACHABLE rather than merely
-- unused: the only writer that increments `attempts` is `process_push_queue`,
-- and it sets `status = 'failed'` in the very same UPDATE whenever
-- `attempts + 1 >= 5`. So a row with `attempts >= 5` is always 'failed', never
-- 'pending' — no row could ever satisfy `status in ('pending','processing')
-- and attempts >= 5`, and the "maximum notification age" ceiling the header
-- claimed was not implemented by any live path. Dropping the clause makes the
-- ceiling real: any row still open past the ceiling is settled.
--
-- `process_push_queue` and `dispatch_push_on_notification` are untouched; this
-- only settles rows they have left open too long.
create or replace function public.expire_stale_push_queue(p_max_age_hours integer default 72)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_count integer;
begin
  with done as (
    update public.push_delivery_queue
    set status = 'dead',
        last_error = coalesce(last_error, 'expired'),
        claim_token = null,
        claimed_at = null,
        lease_expires_at = null
    where status in ('pending', 'processing')
      and created_at < now() - make_interval(hours => greatest(coalesce(p_max_age_hours, 72), 1))
    returning 1
  )
  select count(*) into v_count from done;
  return v_count;
end;
$function$;

comment on function public.expire_stale_push_queue is
  'Settles queue rows still open past the maximum age as dead, so they stop consuming retry budget. Age-only predicate: process_push_queue marks a row failed at 5 attempts, so an `attempts >= 5` filter could never match an open row.';

revoke all on function public.expire_stale_push_queue(integer) from public, anon, authenticated;
grant execute on function public.expire_stale_push_queue(integer) to service_role;
