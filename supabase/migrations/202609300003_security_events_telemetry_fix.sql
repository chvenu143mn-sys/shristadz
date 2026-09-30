-- security_events telemetry repair — three defects, one table.
--
-- (1) TWO CHECK constraints were enforced simultaneously, so the effective
--     vocabulary was their INTERSECTION = the older 12-type list
--     (security_events_event_type_check). The newer, explicitly-named
--     security_events_type_check (18 types, kept in sync with the TypeScript
--     unions) looked authoritative but was half-dead: logSecurityEvent swallows
--     DB errors, so every mfa_enabled / mfa_disabled / email_changed /
--     identity_linked / identity_unlinked insert has failed invisibly since
--     those features shipped (the table has 0 such rows).
--     → drop the fossil; rebuild the newer constraint as the single source of
--       truth, extended with mfa_verify_failed (new failed-second-factor
--       telemetry in src/lib/supabase/mfa-actions.ts).
--     The constraint itself is deliberately KEPT: security_event_log is
--     SECURITY DEFINER and must stay executable by the anon key (the proxy
--     logs rate_limit_blocked before any session exists), so the vocabulary
--     guard is the only thing limiting what an unauthenticated caller writes.
--
-- (2) tr_security_events_immutable fires BEFORE DELETE OR UPDATE and raises
--     unconditionally — but security_event_log's upsert resolves collisions
--     with `do update set count = count + 1`. Every duplicate event inside a
--     60-second bucket threw, was swallowed by the logger, and was lost;
--     evidence: 0 of 326 rows have count > 1, i.e. the ×N counter never worked.
--     → the trigger keeps blocking DELETE and identity-column rewrites
--       (append-only in spirit) while allowing the counter/detail increment
--       the RPC exists to perform.
--
-- (3) adds mfa_verify_failed (see (1)).
--
-- Both re-checks re-validate the existing rows (all are old-12 types, which
-- are a subset of the new list).

-- 1. Drop the fossil constraint.
alter table public.security_events
  drop constraint if exists security_events_event_type_check;

-- 2. Rebuild the single vocabulary guard with mfa_verify_failed.
alter table public.security_events
  drop constraint if exists security_events_type_check;

alter table public.security_events
  add constraint security_events_type_check check (event_type = any (array[
    'rate_limit_blocked'::text,
    'gate_failed'::text,
    'admin_login_failed'::text,
    'admin_login'::text,
    'new_device_login'::text,
    'password_changed'::text,
    'email_changed'::text,
    'identity_linked'::text,
    'identity_unlinked'::text,
    'mfa_enabled'::text,
    'mfa_disabled'::text,
    'mfa_verify_failed'::text,
    'webhook_signature_invalid'::text,
    'payment_mismatch'::text,
    'plan_transition_rejected'::text,
    'subscription_activated'::text,
    'subscription_denied'::text,
    'subscription_reconciled'::text
  ]));

-- 3. Append-only for identity, mutable for counters.
create or replace function public.security_events_immutable()
returns trigger
language plpgsql
as $function$
begin
  if tg_op = 'DELETE' then
    raise exception 'security events are append-only';
    return null;
  end if;
  if old.id is distinct from new.id
     or old.event_type is distinct from new.event_type
     or old.scope is distinct from new.scope
     or old.key is distinct from new.key
     or old.window_start is distinct from new.window_start
     or old.created_at is distinct from new.created_at then
    raise exception 'security events are append-only';
    return null;
  end if;
  return new;
end;
$function$;
