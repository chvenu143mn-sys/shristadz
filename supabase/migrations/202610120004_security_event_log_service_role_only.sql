-- 202610120004_security_event_log_service_role_only.sql
-- Security audit 2026-10-11 — SEC-012.
--
-- public.security_event_log(...) is SECURITY DEFINER and was executable by the
-- anon key, with the event_type CHECK as the only thing limiting what an
-- unauthenticated caller could write (the admission in
-- 202609300003_security_events_telemetry_fix.sql:14-17). That let anyone with
-- the public anon key POST /rest/v1/rpc/security_event_log with an arbitrary
-- p_key / p_detail and write rows into the table the admin /security console
-- renders — including the admin_login_failed / gate_failed / rate_limit_blocked
-- counters that drive incident triage. Telemetry poisoning, not privilege gain,
-- but the console is evidence.
--
-- Fix: the RPC is a server-side telemetry sink, so EXECUTE moves to
-- service_role only — the same treatment increment_views_batch already got
-- (202609160001_tier0_security_fixes.sql:105-116). This changes who may call
-- it, not what it does; no RLS policy is touched and the vocabulary CHECK is
-- left exactly as the telemetry-fix migration rebuilt it.
--
-- Matching code change (this commit): src/lib/security-log.ts no longer falls
-- back to the anon key when SUPABASE_SERVICE_ROLE_KEY is absent — it drops the
-- event instead of making a call that is now denied. apps/admin/src/lib/
-- security-log.ts already required the service key.
--
-- The revocation is written as a pg_proc sweep rather than a literal signature
-- because the function is NOT in supabase/migrations/ (it was applied out of
-- band), so its exact argument list cannot be read from source. Dropping the
-- anon-reachable overloads entirely, by proname, also removes any stray PUBLIC
-- grant left by `grant execute ... to public`.
--
-- Operational note: the main-app Edge middleware logs `rate_limit_blocked`
-- BEFORE any session exists, which is why anon EXECUTE was granted in the first
-- place. With the anon path gone that write only lands when
-- SUPABASE_SERVICE_ROLE_KEY is present in the environment (it already was, for
-- the maintenance-mode AppSetting read in the same file). Fully removing the
-- privileged key from the Edge bundle requires moving that telemetry hop to a
-- Node runtime and is tracked separately — see SEC-016.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

do $$
declare
  v_sig text;
begin
  for v_sig in
    select format('%s(%s)', p.proname, pg_get_function_identity_arguments(p.oid))
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'security_event_log'
  loop
    execute format('revoke all on function public.%s from public', v_sig);
    execute format('revoke all on function public.%s from anon', v_sig);
    execute format('revoke all on function public.%s from authenticated', v_sig);
    execute format('grant execute on function public.%s to service_role', v_sig);
  end loop;
end;
$$;

-- Rollback:
--   grant execute on function public.security_event_log(<signature>)
--     to anon, authenticated;
--   (signatures can be listed with
--    SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n
--    ON n.oid = p.pronamespace
--    WHERE n.nspname = 'public' AND p.proname = 'security_event_log';)