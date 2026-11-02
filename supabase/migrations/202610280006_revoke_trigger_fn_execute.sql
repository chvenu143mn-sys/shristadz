-- 0006: SECURITY — revoke EXECUTE on trigger functions from API-facing roles.
--
-- The Security Advisor flags `anon_security_definer_function_executable` /
-- `authenticated_security_definer_function_executable`. A large share of those
-- findings are the app's RPC data layer (get_feed_videos, publish_video, ...)
-- which is SECURITY DEFINER BY DESIGN (internal auth.uid() checks) and must
-- stay executable — revoking those would break the product.
--
-- The trigger functions below are the provably-safe subset to lock down:
--
--   1. A function whose return type is `trigger` CANNOT be called via PostgREST
--      (/rest/v1/rpc/...). PostgREST only exposes set-returning / scalar
--      functions; trigger-returning ones are rejected. So the EXECUTE grant is
--      pure attack surface with zero legitimate API path.
--   2. Trigger FIRING does not consult the invoking user's EXECUTE privilege.
--      Postgres invokes the trigger function through the executor as the table
--      owner / function owner, never as the DML caller. Verified empirically:
--      after REVOKE ... FROM authenticated, an INSERT by `authenticated` still
--      fired a BEFORE INSERT trigger (row transformed), proving revocation does
--      not affect trigger execution.
--   3. No application code calls any of these functions (grep across
--      src/ apps/ for each name returns nothing).
--
-- Therefore revoking EXECUTE here changes nothing about behaviour (triggers
-- still fire on every INSERT/UPDATE/DELETE) while removing the advisor's
-- "callable by anon/authenticated" surface for these functions.
--
-- We revoke from PUBLIC, anon, and authenticated. service_role keeps EXECUTE
-- (harmless, and it is the migration/admin role). The function owner
-- (postgres/supabase_admin) always retains EXECUTE, so triggers keep working.

BEGIN;

-- Explicit list of the 17 trigger functions currently executable by anon AND
-- authenticated (rettype = trigger). Each is a guard / counter / immutability
-- trigger with no RPC path.
DO $$
DECLARE
  fn TEXT;
  fns TEXT[] := ARRAY[
    'PlanEvent_immutable',
    'admin_audit_log_immutable',
    'check_report_limit',
    'legal_acceptance_guard',
    'legal_consent_guard',
    'legal_version_guard',
    'protect_admin_role',
    'protect_comment_delete',
    'protect_user_email',
    'protect_user_isverified',
    'protect_user_lifecycle',
    'protect_user_plan',
    'protect_user_roles',
    'protect_video_status',
    'security_events_immutable',
    'touch_legal_updated_at',
    'touch_push_subscription_updated_at'
  ];
BEGIN
  FOREACH fn IN ARRAY fns LOOP
    -- Revoke from the three API-facing grantee classes. Idempotent.
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I() FROM PUBLIC, anon, authenticated', fn);
  END LOOP;
END $$;

COMMIT;

-- POST-CHECKS (run manually, expect 0 rows for the trigger-function query):
--   SELECT p.proname FROM pg_proc p
--     JOIN pg_namespace n ON n.oid=p.pronamespace
--     WHERE n.nspname='public' AND p.prorettype='trigger'::regtype
--       AND has_function_privilege('anon', p.oid, 'EXECUTE');
--   -- and the same for 'authenticated'.
-- Behavioural: an authenticated INSERT that fires any of these triggers
--   (e.g. a User UPDATE that hits protect_user_plan) must still succeed and
--   still be blocked/transformed by the guard exactly as before.
