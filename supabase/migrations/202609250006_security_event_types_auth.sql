-- 202609250006 — Extend security_events allowed types for account-auth changes
--
-- Phase 1 account controls add email change and linked-account link/unlink, plus
-- user-facing 2FA enable/disable. These are security-relevant account mutations
-- and must be auditable, so widen the check constraint (mirrors 202608200005).
-- Idempotent.

ALTER TABLE public.security_events DROP CONSTRAINT IF EXISTS security_events_type_check;

ALTER TABLE public.security_events
  ADD CONSTRAINT security_events_type_check
  CHECK (event_type = ANY (ARRAY[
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
    'webhook_signature_invalid'::text,
    'payment_mismatch'::text,
    'plan_transition_rejected'::text,
    'subscription_activated'::text,
    'subscription_denied'::text,
    'subscription_reconciled'::text
  ]));