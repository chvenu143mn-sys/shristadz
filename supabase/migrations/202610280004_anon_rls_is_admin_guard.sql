-- Performance Advisor remediation, part 2 (2026-10-28)
--
-- Follow-up to 202610280003: the merged anon-facing SELECT policies on "Video"
-- and "CmsPage" called is_admin() first. is_admin() is SECURITY DEFINER and anon
-- has no EXECUTE on it (locked down deliberately), while both tables are granted
-- to anon in full — so a guest browsing the feed hit "permission denied for
-- function is_admin" instead of simply not seeing unpublished rows.
--
-- CASE guarantees only the matching branch is evaluated, so anon (auth.uid()
-- null) never reaches the admin branch. authenticated keeps exactly the access
-- it had: is_admin() OR own rows OR published. 0003's file carries the same
-- fix so a database built from the migrations is correct on the first run.

DROP POLICY IF EXISTS "videos_select" ON public."Video";
CREATE POLICY "videos_select" ON public."Video"
  FOR SELECT TO anon, authenticated
  USING (CASE WHEN (SELECT auth.uid()) IS NULL
              THEN status = 'PUBLISHED'::text
              ELSE (SELECT is_admin())
                    OR "creatorId" = (SELECT auth.uid())::text
                    OR status = 'PUBLISHED'::text
         END);

DROP POLICY IF EXISTS "cms_pages_select_public" ON public."CmsPage";
CREATE POLICY "cms_pages_select_public" ON public."CmsPage"
  FOR SELECT TO anon, authenticated
  USING (CASE WHEN (SELECT auth.uid()) IS NULL
              THEN "isPublished" = true
              ELSE (SELECT is_admin()) OR "isPublished" = true
         END);
