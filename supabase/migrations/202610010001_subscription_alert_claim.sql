-- Atomic claim for subscription alert notifications (duplicate-email fix).
--
-- Symptom: payment_success emails sent twice, with duplicate Notification rows
-- created 3-25 ms apart — webhook retries (and the old verify-route path) race
-- the previous SELECT-then-INSERT dedup: both callers pass the existence check,
-- both insert, both email.
--
-- Fix: one SECURITY DEFINER function that takes a transaction-scoped advisory
-- lock keyed on user+kind, re-checks the dedup window AFTER acquiring the lock
-- (READ COMMITTED: the second caller waits for the first to commit, then sees
-- its row), and inserts only when the claim wins. The app emails only when the
-- claim returned true, so every window (24h payment / 1h cancelled / IST-day
-- expiring) keeps its exact rolling semantics with no schema change.
--
-- Executed with service_role only (the app claims via createAdminClient);
-- anon/authenticated can never call it.

create or replace function public.claim_subscription_alert(
  p_user_id text,
  p_kind text,
  p_window_start timestamptz,
  p_title text,
  p_body text,
  p_data jsonb
)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform pg_advisory_xact_lock(hashtext(p_user_id || ':' || p_kind));

  if exists (
    select 1
    from public."Notification"
    where type = 'SUBSCRIPTION'
      and "userId" = p_user_id
      and data->>'kind' = p_kind
      and "createdAt" >= (p_window_start at time zone 'UTC')
  ) then
    return false;
  end if;

  insert into public."Notification" (id, "userId", type, title, body, "isRead", data)
  values (gen_random_uuid()::text, p_user_id, 'SUBSCRIPTION', p_title, p_body, false, p_data);
  return true;
end;
$function$;

revoke execute on function public.claim_subscription_alert(text, text, timestamptz, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_subscription_alert(text, text, timestamptz, text, text, jsonb)
  to service_role;
