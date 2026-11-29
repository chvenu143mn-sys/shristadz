-- 202611290001_admin_client_error_event.sql
-- Audit 2026-11-29 — L-1.
--
-- The admin panel reported a failed fetch or render only to the operator's own
-- browser console, so a screen that broke for one admin left no trace anywhere
-- the team looks. The panel now beacons those failures to
-- `POST /api/security-events`, which writes them through the existing
-- service-role sink as `admin_client_error`.
--
-- That type is new, and `security_events_type_check` is the vocabulary guard,
-- so the type has to be admitted here before the code can write it. The
-- constraint is rebuilt as the FULL `SecurityEventType` union from
-- `src/lib/security-log.ts` — it had silently drifted behind the TypeScript
-- union by two members, which meant `payment_disputed` and
-- `subscription_cancelled` were also being rejected (and swallowed by
-- logSecurityEvent) since they were added to the union. Rebuilding from the
-- union makes the two lists agree again instead of adding a 21st type to a
-- 18-item list.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.
-- Rollback: re-add the constraint without 'admin_client_error',
-- 'payment_disputed' and 'subscription_cancelled'.

alter table public.security_events
  drop constraint if exists security_events_type_check;

alter table public.security_events
  add constraint security_events_type_check check (event_type = any (array[
    'rate_limit_blocked'::text,
    'gate_failed'::text,
    'admin_login_failed'::text,
    'admin_client_error'::text,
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
    'payment_disputed'::text,
    'plan_transition_rejected'::text,
    'subscription_activated'::text,
    'subscription_denied'::text,
    'subscription_cancelled'::text,
    'subscription_reconciled'::text
  ]));
