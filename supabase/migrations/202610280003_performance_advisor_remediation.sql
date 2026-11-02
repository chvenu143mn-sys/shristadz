-- Performance Advisor remediation (2026-10-28)
--
-- Clears Supabase Performance Advisor findings:
--   * auth_rls_initplan             (WARN) auth.uid() re-evaluated per row in 53 policies
--   * multiple_permissive_policies  (WARN) several permissive policies per (table, role, action)
--   * unindexed_foreign_keys        (INFO) 23 foreign keys without a covering index
--   * no_primary_key                (INFO) 3 tables
--   * unused_index                  (INFO) 27 dropped, 19 kept deliberately (see §5)
--
-- §1/§2 rewrite RLS without changing behaviour. Permissive policies are ORed
-- together per (role, action), so collapsing `*_admin_all` + `*_own` into ONE
-- policy per action is exactly equivalent — and it is also what makes the
-- planner evaluate `auth.uid()`/`is_admin()` once per statement instead of
-- once per row. Every `auth.uid()` is wrapped in a scalar subselect, per
-- https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select
--
-- The `*_own` semantics are unchanged: admins keep the access the old
-- `*_admin_all` policy gave them, everyone else keeps exactly the rows they
-- had before. service_role bypasses RLS entirely, so the admin app is
-- unaffected by any of this.
--
-- Policy renames introduced here (nothing in the repo references policy names):
--   Video          videos_select_{admin,own,public} -> videos_select
--   Report         reports_select_{admin,own}       -> reports_select
--   Product        products_admin_all (FOR ALL)     -> products_admin_{insert,update,delete}
--   Category/CmsPage/Follow/Like/Report/Save/User   -> *_admin_update / *_admin_delete
--                                                      for the actions only the
--                                                      FOR ALL admin policy covered

-- ---------------------------------------------------------------------------
-- §1. multiple_permissive_policies: one policy per (table, action).
-- ---------------------------------------------------------------------------

-- BrandProfile: admin_all(ALL) + select_public(true) + insert/update/delete_own
DROP POLICY IF EXISTS "brand_profiles_admin_all" ON public."BrandProfile";
DROP POLICY IF EXISTS "brand_profiles_select_public" ON public."BrandProfile";
DROP POLICY IF EXISTS "brand_profiles_insert_own" ON public."BrandProfile";
DROP POLICY IF EXISTS "brand_profiles_update_own" ON public."BrandProfile";
DROP POLICY IF EXISTS "brand_profiles_delete_own" ON public."BrandProfile";
CREATE POLICY "brand_profiles_select_public" ON public."BrandProfile"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "brand_profiles_insert_own" ON public."BrandProfile"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "brand_profiles_update_own" ON public."BrandProfile"
  FOR UPDATE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text)
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "brand_profiles_delete_own" ON public."BrandProfile"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);

-- Category: admin_all(ALL) + select_public(true)
DROP POLICY IF EXISTS "categories_admin_all" ON public."Category";
DROP POLICY IF EXISTS "categories_select_public" ON public."Category";
CREATE POLICY "categories_select_public" ON public."Category"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "categories_admin_insert" ON public."Category"
  FOR INSERT TO authenticated WITH CHECK ((SELECT is_admin()));
CREATE POLICY "categories_admin_update" ON public."Category"
  FOR UPDATE TO authenticated USING ((SELECT is_admin())) WITH CHECK ((SELECT is_admin()));
CREATE POLICY "categories_admin_delete" ON public."Category"
  FOR DELETE TO authenticated USING ((SELECT is_admin()));

-- CmsPage: admin_all(ALL) + select_public(isPublished)
DROP POLICY IF EXISTS "cms_pages_admin_all" ON public."CmsPage";
DROP POLICY IF EXISTS "cms_pages_select_public" ON public."CmsPage";
-- CASE, not OR-first: is_admin() is SECURITY DEFINER and anon has no EXECUTE on
-- it, so a guest must never reach that branch. CASE guarantees only the matching
-- branch is evaluated; a plain `is_admin() OR ...` would raise permission denied
-- for anon on every unpublished row.
-- UPDATE (0005): CASE is NOT sufficient — an uncorrelated `(SELECT is_admin())`
-- becomes an InitPlan that Postgres evaluates at executor startup regardless of
-- branch, so anon still hit "permission denied". Split by role instead:
CREATE POLICY "cms_pages_select_public" ON public."CmsPage"
  FOR SELECT TO anon
  USING ("isPublished" = true);
CREATE POLICY "cms_pages_select_auth" ON public."CmsPage"
  FOR SELECT TO authenticated
  USING ((SELECT is_admin()) OR "isPublished" = true);
CREATE POLICY "cms_pages_admin_insert" ON public."CmsPage"
  FOR INSERT TO authenticated WITH CHECK ((SELECT is_admin()));
CREATE POLICY "cms_pages_admin_update" ON public."CmsPage"
  FOR UPDATE TO authenticated USING ((SELECT is_admin())) WITH CHECK ((SELECT is_admin()));
CREATE POLICY "cms_pages_admin_delete" ON public."CmsPage"
  FOR DELETE TO authenticated USING ((SELECT is_admin()));

-- Comment: admin_all(ALL) + select_public(true) + insert/update/delete_own
DROP POLICY IF EXISTS "comments_admin_all" ON public."Comment";
DROP POLICY IF EXISTS "comments_select_public" ON public."Comment";
DROP POLICY IF EXISTS "comments_insert_own" ON public."Comment";
DROP POLICY IF EXISTS "comments_update_own" ON public."Comment";
DROP POLICY IF EXISTS "comments_delete_own" ON public."Comment";
CREATE POLICY "comments_select_public" ON public."Comment"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "comments_insert_own" ON public."Comment"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "comments_update_own" ON public."Comment"
  FOR UPDATE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text)
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "comments_delete_own" ON public."Comment"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);

-- CreatorProfile: admin_all(ALL) + select_public(true) + insert/update/delete_own
DROP POLICY IF EXISTS "creator_profiles_admin_all" ON public."CreatorProfile";
DROP POLICY IF EXISTS "creator_profiles_select_public" ON public."CreatorProfile";
DROP POLICY IF EXISTS "creator_profiles_insert_own" ON public."CreatorProfile";
DROP POLICY IF EXISTS "creator_profiles_update_own" ON public."CreatorProfile";
DROP POLICY IF EXISTS "creator_profiles_delete_own" ON public."CreatorProfile";
CREATE POLICY "creator_profiles_select_public" ON public."CreatorProfile"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "creator_profiles_insert_own" ON public."CreatorProfile"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "creator_profiles_update_own" ON public."CreatorProfile"
  FOR UPDATE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text)
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "creator_profiles_delete_own" ON public."CreatorProfile"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);

-- Deal: read_active + read_own were two SELECT policies for the same roles.
DROP POLICY IF EXISTS "Deal_read_active" ON public."Deal";
DROP POLICY IF EXISTS "Deal_read_own" ON public."Deal";
CREATE POLICY "Deal_read_active_or_own" ON public."Deal"
  FOR SELECT TO public
  USING (deal_in_window(status, "startsAt", "endsAt")
         OR ((SELECT auth.uid())::text = "brandId"));

-- Follow: admin_all(ALL) + select_auth(true) + insert/delete_own
DROP POLICY IF EXISTS "follows_admin_all" ON public."Follow";
DROP POLICY IF EXISTS "follows_select_auth" ON public."Follow";
DROP POLICY IF EXISTS "follows_insert_own" ON public."Follow";
DROP POLICY IF EXISTS "follows_delete_own" ON public."Follow";
CREATE POLICY "follows_select_auth" ON public."Follow"
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "follows_insert_own" ON public."Follow"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR "followerId" = (SELECT auth.uid())::text);
CREATE POLICY "follows_delete_own" ON public."Follow"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "followerId" = (SELECT auth.uid())::text);
CREATE POLICY "follows_admin_update" ON public."Follow"
  FOR UPDATE TO authenticated USING ((SELECT is_admin())) WITH CHECK ((SELECT is_admin()));

-- Like: admin_all(ALL) + select_auth(true) + insert/delete_own
DROP POLICY IF EXISTS "likes_admin_all" ON public."Like";
DROP POLICY IF EXISTS "likes_select_auth" ON public."Like";
DROP POLICY IF EXISTS "likes_insert_own" ON public."Like";
DROP POLICY IF EXISTS "likes_delete_own" ON public."Like";
CREATE POLICY "likes_select_auth" ON public."Like"
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "likes_insert_own" ON public."Like"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "likes_delete_own" ON public."Like"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "likes_admin_update" ON public."Like"
  FOR UPDATE TO authenticated USING ((SELECT is_admin())) WITH CHECK ((SELECT is_admin()));

-- Notification: admin_all(ALL) + select/insert_system/update/delete_own
DROP POLICY IF EXISTS "notifications_admin_all" ON public."Notification";
DROP POLICY IF EXISTS "notifications_select_own" ON public."Notification";
DROP POLICY IF EXISTS "notifications_insert_system" ON public."Notification";
DROP POLICY IF EXISTS "notifications_update_own" ON public."Notification";
DROP POLICY IF EXISTS "notifications_delete_own" ON public."Notification";
CREATE POLICY "notifications_select_own" ON public."Notification"
  FOR SELECT TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "notifications_insert_system" ON public."Notification"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin())
              OR ("userId" <> (SELECT auth.uid())::text
                  AND type = ANY (ARRAY['LIKE'::text, 'COMMENT'::text, 'FOLLOW'::text,
                    'MENTION'::text, 'PRODUCT_UPDATE'::text, 'PRICE_DROP'::text,
                    'CREATOR_UPDATE'::text, 'BRAND_OPPORTUNITY'::text,
                    'POLICY_UPDATE'::text, 'SECURITY'::text, 'broadcast'::text,
                    'legal'::text])));
CREATE POLICY "notifications_update_own" ON public."Notification"
  FOR UPDATE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text)
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "notifications_delete_own" ON public."Notification"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);

-- Product: admin_all(ALL) + select_published(true), both TO PUBLIC
DROP POLICY IF EXISTS "products_admin_all" ON public."Product";
DROP POLICY IF EXISTS "products_select_published" ON public."Product";
CREATE POLICY "products_select_published" ON public."Product"
  FOR SELECT TO public USING (true);
CREATE POLICY "products_admin_insert" ON public."Product"
  FOR INSERT TO public WITH CHECK ((SELECT is_admin()));
CREATE POLICY "products_admin_update" ON public."Product"
  FOR UPDATE TO public USING ((SELECT is_admin())) WITH CHECK ((SELECT is_admin()));
CREATE POLICY "products_admin_delete" ON public."Product"
  FOR DELETE TO public USING ((SELECT is_admin()));

-- ProductLink: admin_all(ALL) + select_public(true) + insert/update/delete_own
DROP POLICY IF EXISTS "product_links_admin_all" ON public."ProductLink";
DROP POLICY IF EXISTS "product_links_select_public" ON public."ProductLink";
DROP POLICY IF EXISTS "product_links_insert_own" ON public."ProductLink";
DROP POLICY IF EXISTS "product_links_update_own" ON public."ProductLink";
DROP POLICY IF EXISTS "product_links_delete_own" ON public."ProductLink";
CREATE POLICY "product_links_select_public" ON public."ProductLink"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "product_links_insert_own" ON public."ProductLink"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin())
              OR EXISTS (SELECT 1 FROM public."Video" v
                         WHERE v.id = "ProductLink"."videoId"
                           AND v."creatorId" = (SELECT auth.uid())::text));
CREATE POLICY "product_links_update_own" ON public."ProductLink"
  FOR UPDATE TO authenticated
  USING ((SELECT is_admin())
         OR EXISTS (SELECT 1 FROM public."Video" v
                    WHERE v.id = "ProductLink"."videoId"
                      AND v."creatorId" = (SELECT auth.uid())::text))
  WITH CHECK ((SELECT is_admin())
              OR EXISTS (SELECT 1 FROM public."Video" v
                         WHERE v.id = "ProductLink"."videoId"
                           AND v."creatorId" = (SELECT auth.uid())::text));
CREATE POLICY "product_links_delete_own" ON public."ProductLink"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin())
         OR EXISTS (SELECT 1 FROM public."Video" v
                    WHERE v.id = "ProductLink"."videoId"
                      AND v."creatorId" = (SELECT auth.uid())::text));

-- Report: admin_all(ALL) + select_admin(is_admin()) + select_own + insert_own
DROP POLICY IF EXISTS "reports_admin_all" ON public."Report";
DROP POLICY IF EXISTS "reports_select_admin" ON public."Report";
DROP POLICY IF EXISTS "reports_select_own" ON public."Report";
DROP POLICY IF EXISTS "reports_insert_own" ON public."Report";
CREATE POLICY "reports_select" ON public."Report"
  FOR SELECT TO authenticated
  USING ((SELECT is_admin()) OR "reporterId" = (SELECT auth.uid())::text);
CREATE POLICY "reports_insert" ON public."Report"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR "reporterId" = (SELECT auth.uid())::text);
CREATE POLICY "reports_admin_update" ON public."Report"
  FOR UPDATE TO authenticated USING ((SELECT is_admin())) WITH CHECK ((SELECT is_admin()));
CREATE POLICY "reports_admin_delete" ON public."Report"
  FOR DELETE TO authenticated USING ((SELECT is_admin()));

-- Save: admin_all(ALL) + select/insert/delete_own
DROP POLICY IF EXISTS "saves_admin_all" ON public."Save";
DROP POLICY IF EXISTS "saves_select_own" ON public."Save";
DROP POLICY IF EXISTS "saves_insert_own" ON public."Save";
DROP POLICY IF EXISTS "saves_delete_own" ON public."Save";
CREATE POLICY "saves_select_own" ON public."Save"
  FOR SELECT TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "saves_insert_own" ON public."Save"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "saves_delete_own" ON public."Save"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "userId" = (SELECT auth.uid())::text);
CREATE POLICY "saves_admin_update" ON public."Save"
  FOR UPDATE TO authenticated USING ((SELECT is_admin())) WITH CHECK ((SELECT is_admin()));

-- User: admin_all(ALL) + select/insert/update_own
DROP POLICY IF EXISTS "users_admin_all" ON public."User";
DROP POLICY IF EXISTS "users_select_own" ON public."User";
DROP POLICY IF EXISTS "users_insert_own" ON public."User";
DROP POLICY IF EXISTS "users_update_own" ON public."User";
CREATE POLICY "users_select_own" ON public."User"
  FOR SELECT TO authenticated
  USING ((SELECT is_admin()) OR id = (SELECT auth.uid())::text);
CREATE POLICY "users_insert_own" ON public."User"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin()) OR id = (SELECT auth.uid())::text);
CREATE POLICY "users_update_own" ON public."User"
  FOR UPDATE TO authenticated
  USING ((SELECT is_admin()) OR id = (SELECT auth.uid())::text)
  WITH CHECK ((SELECT is_admin()) OR id = (SELECT auth.uid())::text);
CREATE POLICY "users_admin_delete" ON public."User"
  FOR DELETE TO authenticated USING ((SELECT is_admin()));

-- Video: admin_all(ALL) + select_{admin,own,public} + insert/update/delete_own
DROP POLICY IF EXISTS "videos_admin_all" ON public."Video";
DROP POLICY IF EXISTS "videos_select_admin" ON public."Video";
DROP POLICY IF EXISTS "videos_select_own" ON public."Video";
DROP POLICY IF EXISTS "videos_select_public" ON public."Video";
DROP POLICY IF EXISTS "videos_insert_own" ON public."Video";
DROP POLICY IF EXISTS "videos_update_own" ON public."Video";
DROP POLICY IF EXISTS "videos_delete_own" ON public."Video";
-- ROLE SPLIT, not CASE: is_admin() is SECURITY DEFINER and anon has no EXECUTE
-- on it. An uncorrelated `(SELECT is_admin())` in a policy qual becomes an
-- InitPlan — Postgres evaluates it once at executor STARTUP, regardless of which
-- CASE branch a row would take. So even `CASE WHEN anon THEN ... ELSE is_admin()` 
-- throws "permission denied for function is_admin" for every guest SELECT.
-- The only safe shape is a policy with NO reference to is_admin() for the anon
-- role. Splitting by role keeps exactly one permissive policy per
-- (table, role, cmd), so the Performance Advisor stays clean.
CREATE POLICY "videos_select" ON public."Video"
  FOR SELECT TO anon
  USING (status = 'PUBLISHED'::text);
CREATE POLICY "videos_select_auth" ON public."Video"
  FOR SELECT TO authenticated
  USING ((SELECT is_admin())
         OR "creatorId" = (SELECT auth.uid())::text
         OR status = 'PUBLISHED'::text);
CREATE POLICY "videos_insert" ON public."Video"
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_admin())
              OR ("creatorId" = (SELECT auth.uid())::text AND status = 'PENDING'::text));
CREATE POLICY "videos_update" ON public."Video"
  FOR UPDATE TO authenticated
  USING ((SELECT is_admin()) OR "creatorId" = (SELECT auth.uid())::text)
  WITH CHECK ((SELECT is_admin()) OR "creatorId" = (SELECT auth.uid())::text);
CREATE POLICY "videos_delete" ON public."Video"
  FOR DELETE TO authenticated
  USING ((SELECT is_admin()) OR "creatorId" = (SELECT auth.uid())::text);

-- ---------------------------------------------------------------------------
-- §2. auth_rls_initplan: wrap every remaining bare auth.uid() in a scalar
--     subselect so it is evaluated once per statement, not once per row.
--     Already-wrapped calls are protected by a placeholder, so nothing is
--     double-wrapped. Covers the tables §1 did not touch: Deal (insert/update/
--     delete), product_questions, CreatorApplication, BrandApplication,
--     commercial_disclosures, legal_*, user_*, saved_product_alerts.
-- ---------------------------------------------------------------------------

DO $$
DECLARE pol record; q text; wc text; roles_sql text;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, permissive, cmd, roles, qual, with_check
      FROM pg_policies
     WHERE schemaname = 'public'
       AND permissive = 'PERMISSIVE'
       AND (qual ~ 'auth\.uid\(\)' OR with_check ~ 'auth\.uid\(\)')
  LOOP
    q  := pol.qual;
    wc := pol.with_check;

    IF q IS NOT NULL THEN
      q := regexp_replace(q, 'SELECT auth\.uid\(\)', 'zzKeepAuthUidzz', 'gi');
      q := replace(q, 'auth.uid()', '(SELECT auth.uid())');
      q := replace(q, 'zzKeepAuthUidzz', 'SELECT auth.uid()');
    END IF;
    IF wc IS NOT NULL THEN
      wc := regexp_replace(wc, 'SELECT auth\.uid\(\)', 'zzKeepAuthUidzz', 'gi');
      wc := replace(wc, 'auth.uid()', '(SELECT auth.uid())');
      wc := replace(wc, 'zzKeepAuthUidzz', 'SELECT auth.uid()');
    END IF;

    IF pol.roles = ARRAY['public']::name[] THEN
      roles_sql := 'PUBLIC';
    ELSE
      SELECT string_agg(quote_ident(r), ', ') INTO roles_sql FROM unnest(pol.roles) AS r;
    END IF;

    EXECUTE format('DROP POLICY %I ON public.%I', pol.policyname, pol.tablename);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS %s FOR %s TO %s%s%s',
      pol.policyname, pol.tablename, pol.permissive, pol.cmd, roles_sql,
      CASE WHEN q  IS NOT NULL THEN format(' USING (%s)', q)      ELSE '' END,
      CASE WHEN wc IS NOT NULL THEN format(' WITH CHECK (%s)', wc) ELSE '' END
    );
    RAISE NOTICE 'rewrote policy %.% (initplan)', pol.tablename, pol.policyname;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- §3. unindexed_foreign_keys: covering index per flagged FK column. These are
--     what Postgres walks on UPDATE/DELETE of the parent row and on any join
--     back to the child, so they matter most as the tables grow.
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS "AdminPromotionRequest_decidedBy_idx"
  ON public."AdminPromotionRequest" ("decidedBy");
CREATE INDEX IF NOT EXISTS "AdminPromotionRequest_requestedBy_idx"
  ON public."AdminPromotionRequest" ("requestedBy");
CREATE INDEX IF NOT EXISTS "BrandApplication_reviewedById_idx"
  ON public."BrandApplication" ("reviewedById");
CREATE INDEX IF NOT EXISTS "CreatorApplication_categoryId_idx"
  ON public."CreatorApplication" ("categoryId");
CREATE INDEX IF NOT EXISTS "CreatorApplication_reviewedById_idx"
  ON public."CreatorApplication" ("reviewedById");
CREATE INDEX IF NOT EXISTS "Deal_videoId_idx" ON public."Deal" ("videoId");
CREATE INDEX IF NOT EXISTS "EliteGrant_grantedById_idx" ON public."EliteGrant" ("grantedById");
CREATE INDEX IF NOT EXISTS "ProductLink_isDupeOf_idx" ON public."ProductLink" ("isDupeOf");
CREATE INDEX IF NOT EXISTS "Report_reviewed_by_idx" ON public."Report" ("reviewed_by");
CREATE INDEX IF NOT EXISTS "brand_pilot_products_pilot_id_idx"
  ON public.brand_pilot_products (pilot_id);
CREATE INDEX IF NOT EXISTS "commercial_disclosures_brand_id_idx"
  ON public.commercial_disclosures (brand_id);
CREATE INDEX IF NOT EXISTS "commercial_disclosures_policy_version_id_idx"
  ON public.commercial_disclosures (policy_version_id);
CREATE INDEX IF NOT EXISTS "legal_document_versions_created_by_idx"
  ON public.legal_document_versions (created_by);
CREATE INDEX IF NOT EXISTS "legal_document_versions_reviewed_by_idx"
  ON public.legal_document_versions (reviewed_by);
CREATE INDEX IF NOT EXISTS "legal_document_versions_published_by_idx"
  ON public.legal_document_versions (published_by);
CREATE INDEX IF NOT EXISTS "legal_document_versions_approved_by_idx"
  ON public.legal_document_versions (approved_by);
CREATE INDEX IF NOT EXISTS "legal_documents_created_by_idx"
  ON public.legal_documents (created_by);
CREATE INDEX IF NOT EXISTS "legal_documents_updated_by_idx"
  ON public.legal_documents (updated_by);
CREATE INDEX IF NOT EXISTS "legal_reacceptance_requirements_required_version_id_idx"
  ON public.legal_reacceptance_requirements (required_version_id);
CREATE INDEX IF NOT EXISTS "legal_update_notifications_document_version_id_idx"
  ON public.legal_update_notifications (document_version_id);
CREATE INDEX IF NOT EXISTS "product_questions_userId_idx" ON public.product_questions ("userId");
CREATE INDEX IF NOT EXISTS "saved_product_alerts_product_link_id_idx"
  ON public.saved_product_alerts (product_link_id);
CREATE INDEX IF NOT EXISTS "user_agreement_acceptances_document_version_id_idx"
  ON public.user_agreement_acceptances (document_version_id);

-- ---------------------------------------------------------------------------
-- §4. no_primary_key: give the three flagged tables a primary key.
--     VerificationToken has zero rows and already carries the unique index on
--     (identifier, token), so the PK adopts it without a rebuild. The two
--     2026-09-26 orphan backups are static snapshots with no natural key, so
--     they get a surrogate identity key (single small rewrite, then frozen).
-- ---------------------------------------------------------------------------

ALTER TABLE public."VerificationToken"
  ADD CONSTRAINT "VerificationToken_pkey" PRIMARY KEY USING INDEX "VerificationToken_identifier_token_key";

ALTER TABLE public.notification_orphan_backup_20260926
  ADD COLUMN IF NOT EXISTS id bigint GENERATED ALWAYS AS IDENTITY;
ALTER TABLE public.notification_orphan_backup_20260926
  ADD CONSTRAINT notification_orphan_backup_20260926_pkey PRIMARY KEY (id);

ALTER TABLE public.user_orphan_backup_20260926
  ADD COLUMN IF NOT EXISTS id bigint GENERATED ALWAYS AS IDENTITY;
ALTER TABLE public.user_orphan_backup_20260926
  ADD CONSTRAINT user_orphan_backup_20260926_pkey PRIMARY KEY (id);

-- ---------------------------------------------------------------------------
-- §5. unused_index: idx_scan = 0 since the 2026-07-24 stats reset, AND no live
--     consumer in the repo. Dropped here. Every one is recreatable from the
--     original migration if a query path appears.
--
--     Report_*        reporterId is covered by idx_report_reporter; the other
--                     four are denormalised text columns with no query.
--     Block_blockedId_idx  Block has no FK constraints; lookups are by
--                     blockerId (covered by the leading-column pair in queries).
--     DealCategory_active_idx / DealSlot_status_idx / DealSlot_categoryId_status_idx
--                     DealSlot's categoryId+AVAILABLE path is already covered by
--                     the partial unique DealSlot_available_unique.
--     idx_push_subscriptions_endpoint  covered by the unique
--                     idx_push_subscriptions_user_endpoint for the upsert path.
--     idx_interaction_events_ref  referral code resolution reads
--                     User."referralCode", never interaction_events.ref_code.
--     idx_interaction_events_created_at_brin  redundant: the plain btree
--                     idx_interaction_events_created_at already serves the
--                     90-day retention delete.
--     idx_cmspage_published  published-page lookups use idx_cmspage_slug.
--     idx_search_misses_unresolved / csp_reports_directive_idx /
--     idx_platform_events_route_level  ops tables read by service role, small,
--                     and the date index on each table is the one in use.
--     idx_saved_alerts_user  partial (WHERE active) duplicate of
--                     idx_saved_alerts_user_created, which the list query uses.
--     idx_category_slug_trgm  search_all matches Category by name, not slug.
--     idx_video_price_band  4-value column; equality filter never wins over the
--                     surrounding indexes.
--     idx_video_scheduled_due  scheduled posting does not exist yet (TODO-001):
--                     nothing can write scheduledAt, so nothing can read it.
--     idx_referral_events_code / idx_referral_events_referrer  claim_referral
--                     resolves codes on User."referralCode"; referral_events is
--                     append-only telemetry read by service role.
--     Hashtag_videoCount_idx / Hashtag_createdAt_idx /
--     Hashtag_videoCount_createdAt_idx  get_trending_hashtags aggregates over a
--                     join, so these single-column orders are unusable there.
--     PlanEvent_provider_ref_idx  no query filters on providerRef.
-- ---------------------------------------------------------------------------

DROP INDEX IF EXISTS public."Report_reviewed_at_idx";
DROP INDEX IF EXISTS public."Report_reporter_created_idx";
DROP INDEX IF EXISTS public."Report_profileId_idx";
DROP INDEX IF EXISTS public."Report_creatorId_idx";
DROP INDEX IF EXISTS public."Report_commentId_idx";
DROP INDEX IF EXISTS public."Report_messageId_idx";
DROP INDEX IF EXISTS public."Block_blockedId_idx";
DROP INDEX IF EXISTS public."DealCategory_active_idx";
DROP INDEX IF EXISTS public."DealSlot_status_idx";
DROP INDEX IF EXISTS public."DealSlot_categoryId_status_idx";
DROP INDEX IF EXISTS public."idx_push_subscriptions_endpoint";
DROP INDEX IF EXISTS public."idx_interaction_events_ref";
DROP INDEX IF EXISTS public."idx_interaction_events_created_at_brin";
DROP INDEX IF EXISTS public."idx_cmspage_published";
DROP INDEX IF EXISTS public."idx_search_misses_unresolved";
DROP INDEX IF EXISTS public."csp_reports_directive_idx";
DROP INDEX IF EXISTS public."idx_platform_events_route_level";
DROP INDEX IF EXISTS public."idx_saved_alerts_user";
DROP INDEX IF EXISTS public."idx_category_slug_trgm";
DROP INDEX IF EXISTS public."idx_video_price_band";
DROP INDEX IF EXISTS public."idx_video_scheduled_due";
DROP INDEX IF EXISTS public."idx_referral_events_code";
DROP INDEX IF EXISTS public."idx_referral_events_referrer";
DROP INDEX IF EXISTS public."Hashtag_videoCount_idx";
DROP INDEX IF EXISTS public."Hashtag_createdAt_idx";
DROP INDEX IF EXISTS public."Hashtag_videoCount_createdAt_idx";
DROP INDEX IF EXISTS public."PlanEvent_provider_ref_idx";

-- KEPT deliberately (advisor will still list these as unused_index INFO):
--   idx_video_title_trgm / idx_video_desc_trgm / idx_user_username_trgm /
--   idx_user_name_trgm / idx_creatorprofile_displayname_trgm /
--   idx_brandprofile_brandname_trgm / idx_product_title_trgm /
--   idx_category_name_trgm / Hashtag_tag_trgm_idx
--       back the `ilike '%'||q||'%'` / `similarity()` branches of search_all and
--       get_trending_hashtags. They read as unused only because every table is
--       still small enough for the planner to prefer a seq scan; dropping them
--       makes substring search O(n) the day the tables are not.
--   idx_video_skin_types / idx_video_concerns
--       GIN array_ops indexes backing `v_skin = any("skinTypes")` in search_all.
--   idx_product_link_product / Deal_categoryId_idx / ProductLink_dealId_idx
--       the sole covering index for those foreign keys — dropping them would
--       re-introduce unindexed_foreign_keys findings.
--   VideoUpload_pending_created_idx / VideoUpload_user_created_idx
--       the GF-06 stale-session cron and the per-upload quota/idempotency gate.
--   Video_bunny_pending_idx  the GF-07 Bunny deletion sweep.
--   CreatorApplication_status_idx  the admin applications queue.
--   idx_interaction_events_profile_visit  creator-analytics profile_visit
--       lookups (partial on event_type, added for exactly that query).
