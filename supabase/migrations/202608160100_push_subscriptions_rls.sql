-- push_subscriptions RLS hardening.
-- The table was created in 202608160001 without ENABLE ROW LEVEL SECURITY.
-- All authenticated access flows through SECURITY DEFINER RPCs owned by the
-- table owner (upsert_push_subscription, revoke_push_subscription,
-- get_my_push_subscriptions, touch_push_subscription), and service access via
-- get_user_push_subscriptions / mark_push_subscription_expired. Supabase's
-- service_role bypasses RLS, so no direct user-facing policies are created:
-- PostgREST direct access is fully denied, RPC access remains functional.
-- FORCE ROW LEVEL SECURITY is deliberately NOT used — it would subject the
-- table owner (which runs all SECURITY DEFINER RPCs) to policies and break
-- every push RPC.

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Defense in depth: even if a future direct table GRANT is added for anon /
-- authenticated, no policy exists, so all direct PostgREST access denies.
REVOKE ALL ON push_subscriptions FROM anon;
REVOKE ALL ON push_subscriptions FROM authenticated;
