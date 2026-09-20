-- 202609200008 — harden User.admin_role column privileges
-- The REVOKE in 202608150002_legal_rls.sql was not applied to the live database
-- (verified via information_schema.column_privileges on 2026-09-20):
--   admin_role still has SELECT + UPDATE granted to anon and authenticated.
--
-- While the users_update_own RLS policy restricts UPDATE to the user's own row,
-- and no current code path sets admin_role via the anon/authenticated client,
-- this is a defense-in-depth gap: any future code doing
--   supabase.from("User").update({ "admin_role": "ADMIN" }).eq("id", user.id)
-- would succeed because the column-level UPDATE is still granted.
--
-- This migration re-applies the column-level REVOKE and confirms it sticks.
-- Rollback: GRANT SELECT, UPDATE ON TABLE public."User" TO anonn, authenticated;
-- (but do NOT restore column-level admin_role grants.)

REVOKE SELECT, UPDATE ON TABLE public."User" FROM anon;
REVOKE SELECT, UPDATE ON TABLE public."User" FROM authenticated;

-- Column-level: explicitly revoke admin_role from anon/authenticated.
-- The column-level REVOKE in 202608150002 was not reflected in the live DB.
REVOKE SELECT ("admin_role") ON public."User" FROM anon;
REVOKE SELECT ("admin_role") ON public."User" FROM authenticated;
REVOKE UPDATE ("admin_role") ON public."User" FROM anon;
REVOKE UPDATE ("admin_role") ON public."User" FROM authenticated;

-- service_role retains full access (admin panel, account lifecycle, etc.)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."User" TO service_role;

-- Verify via: SELECT column_name, privilege_type, grantee FROM information_schema.column_privileges WHERE table_name = 'User' AND column_name = 'admin_role'
