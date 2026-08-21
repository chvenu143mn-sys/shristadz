-- 202608200005 — Extend security_events allowed event types
--
-- The original check constraint (create_security_events, applied 2026-08-17)
-- allowed only rate_limit_blocked / gate_failed / admin_login_failed / admin_login.
-- The app already logs new_device_login (it was silently failing the constraint),
-- and the change-password flow adds password_changed. Rebuild the constraint
-- with the full set. Idempotent.

ALTER TABLE public.security_events DROP CONSTRAINT IF EXISTS security_events_type_check;

ALTER TABLE public.security_events
  ADD CONSTRAINT security_events_type_check
  CHECK (event_type = ANY (ARRAY[
    'rate_limit_blocked'::text,
    'gate_failed'::text,
    'admin_login_failed'::text,
    'admin_login'::text,
    'new_device_login'::text,
    'password_changed'::text
  ]));
