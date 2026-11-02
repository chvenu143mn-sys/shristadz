-- 0005: RLS — split anon/authenticated SELECT policies for Video + CmsPage.
--
-- WHY (learned the hard way in 0003/0004): the anon-facing SELECT policies on
-- "Video" (videos_select) and "CmsPage" (cms_pages_select_public) were rewritten
-- to use a CASE guard:
--
--   CASE WHEN (SELECT auth.uid()) IS NULL THEN <public rows>
--        ELSE (SELECT is_admin()) OR ... END
--
-- This STILL raised `permission denied for function is_admin` for guests. Cause:
-- `is_admin()` is SECURITY DEFINER and anon has no EXECUTE grant on it. An
-- uncorrelated scalar sublink `(SELECT is_admin())` is turned by the planner into
-- an InitPlan node, and Postgres evaluates InitPlans once at executor STARTUP —
-- BEFORE any row-level CASE logic runs. So the ELSE branch's is_admin() call
-- executes for anon too, regardless of the CASE guard. Verified empirically:
-- `SELECT CASE WHEN (SELECT auth.uid()) IS NULL THEN ... ELSE (SELECT is_admin()) ...`
-- throws for role anon.
--
-- FIX: give anon a policy that never references is_admin() at all, and put the
-- admin branch in a separate authenticated-only policy. Permissive policies OR
-- together per (table, role, cmd), so:
--   - anon      -> sees only PUBLISHED videos / isPublished pages (no is_admin)
--   - authenticated -> sees own + PUBLISHED + admin sees all (is_admin safe here)
-- Splitting by role still leaves exactly ONE permissive policy per
-- (table, role, action), so the Performance Advisor's
-- multiple_permissive_policies check stays clean.
--
-- This migration is idempotent and re-points the two policies; it supersedes the
-- CASE-guard shapes that 0003/0004 left in the database.

BEGIN;

-- ---- Video -------------------------------------------------------------
DROP POLICY IF EXISTS "videos_select" ON public."Video";
DROP POLICY IF EXISTS "videos_select_auth" ON public."Video";
-- anon: published only. No is_admin() anywhere in this qual.
CREATE POLICY "videos_select" ON public."Video"
  FOR SELECT TO anon
  USING (status = 'PUBLISHED'::text);
-- authenticated: own + published + admin. is_admin() is safe (EXECUTE granted).
CREATE POLICY "videos_select_auth" ON public."Video"
  FOR SELECT TO authenticated
  USING (
    (SELECT is_admin())
    OR "creatorId" = (SELECT auth.uid())::text
    OR status = 'PUBLISHED'::text
  );

-- ---- CmsPage -----------------------------------------------------------
DROP POLICY IF EXISTS "cms_pages_select_public" ON public."CmsPage";
DROP POLICY IF EXISTS "cms_pages_select_auth" ON public."CmsPage";
CREATE POLICY "cms_pages_select_public" ON public."CmsPage"
  FOR SELECT TO anon
  USING ("isPublished" = true);
CREATE POLICY "cms_pages_select_auth" ON public."CmsPage"
  FOR SELECT TO authenticated
  USING ((SELECT is_admin()) OR "isPublished" = true);

COMMIT;

-- POST-CHECKS (run manually, expect all to pass):
-- 1) anon must be able to SELECT both tables with no permission error:
--      SET LOCAL ROLE anon; SELECT count(*) FROM public."Video";
--                                        FROM public."CmsPage";
-- 2) exactly one permissive SELECT policy per role per table:
--      SELECT tablename, roles, count(*) FROM pg_policies
--        WHERE schemaname='public' AND cmd='SELECT'
--          AND tablename IN ('Video','CmsPage')
--        GROUP BY tablename, roles;   -- each row = 1
-- 3) anon-visible SELECT policies contain no is_admin():
--      SELECT policyname, qual FROM pg_policies
--        WHERE schemaname='public' AND cmd='SELECT'
--          AND 'anon' IN (SELECT unnest(roles::text[]))
--          AND qual ~ 'is_admin';      -- expect 0 rows
