-- 202610280007: PERFORMANCE — wrap bare auth.uid() in product_questions RLS.
--
-- The Security Advisor's SEC-018 fix (202610280003_product_questions_public_view)
-- created the "product_questions read own or creator" SELECT policy with bare
-- `auth.uid()` calls. Postgres evaluates a bare auth.uid() as an InitPlan once
-- per query, but the Performance Advisor still flags `auth_rls_initplan` for any
-- policy qual that references auth.uid() outside a scalar subselect, because the
-- recommended shape is `(SELECT auth.uid())` — evaluated once and cached as an
-- InitPlan parameter rather than re-inlined.
--
-- Wrapping auth.uid() in a scalar subselect is semantics-preserving: it returns
-- the same value, just materialised once. Both occurrences in this policy are
-- wrapped. Nothing else about the policy changes.

BEGIN;

DROP POLICY IF EXISTS "product_questions read own or creator" ON public.product_questions;

CREATE POLICY "product_questions read own or creator"
  ON public.product_questions FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid())::text = "userId"
    OR (SELECT auth.uid())::text = (
      SELECT v."creatorId"
      FROM public."ProductLink" pl
      JOIN public."Video" v ON v."id" = pl."videoId"
      WHERE pl."id" = "productId"
    )
  );

COMMIT;

-- POST-CHECK (expect 0 rows):
--   SELECT policyname FROM pg_policies
--     WHERE schemaname='public' AND tablename='product_questions'
--       AND qual ~ 'auth\.uid\(\)' AND qual !~ 'SELECT auth\.uid';
