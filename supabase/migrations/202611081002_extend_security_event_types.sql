-- 202611081002_extend_security_event_types.sql
--
-- Security events vocabulary (audit 2026-11-08): the main app emits
-- 'payment_disputed' (Razorpay webhook) and 'subscription_cancelled'
-- (billing cancel) but the CHECK constraint does not list them, so those
-- inserts fail and the events are silently swallowed by logSecurityEvent
-- (no DB row, no alert). Extend the single vocabulary guard with the two
-- missing types, preserving all existing 18.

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
    'subscription_reconciled'::text,
    'payment_disputed'::text,
    'subscription_cancelled'::text
  ]));
