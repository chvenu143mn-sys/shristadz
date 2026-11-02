-- Security Advisor remediation (2026-10-28)
--
-- Clears Supabase Security Advisor findings:
--   * function_search_path_mutable        (14 functions)
--   * extension_in_public                 (unaccent)
--   * anon_security_definer_function_executable        (internal/admin/trigger fns)
--   * authenticated_security_definer_function_executable (admin/cron/trigger fns)
--   * rls_enabled_no_policy               (19 internal tables)
--
-- Deliberately KEPT (by design, logged-out browsing depends on them):
--   guest-facing SECURITY DEFINER read RPCs remain executable by anon/authenticated.
--   auth_leaked_password_protection is toggled in the Supabase Dashboard (Auth > Settings).

-- ---------------------------------------------------------------------------
-- 1. function_search_path_mutable: pin search_path on the 14 flagged functions.
--    'public','pg_temp' is the Supabase-recommended value; it keeps every public
--    table resolvable and drops the mutable-search_path risk.
-- ---------------------------------------------------------------------------

ALTER FUNCTION public."deal_in_window"(text, timestamptz, timestamptz) SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."admin_total_view_count"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."admin_brand_event_counts"(text[]) SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."admin_dau_by_day"(timestamptz) SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."admin_funnel_events"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."admin_watch_avg"(text[]) SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."protect_comment_delete"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."touch_push_subscription_updated_at"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."PlanEvent_immutable"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."plan_status_next"(text) SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."security_events_immutable"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."admin_audit_log_immutable"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."protect_user_isverified"() SET search_path = 'public', 'pg_temp';
ALTER FUNCTION public."protect_user_email"() SET search_path = 'public', 'pg_temp';

-- ---------------------------------------------------------------------------
-- 2. Drop leftover probe/test functions (only referenced in generated types).
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public."__tmp_probe"(integer);
DROP FUNCTION IF EXISTS public."_test_agg"(integer);

-- ---------------------------------------------------------------------------
-- 3. extension_in_public: move unaccent out of public into extensions.
--    Relocatable=true, no indexes depend on it, and its sole consumer
--    (search_all) already has 'extensions' in its search_path, so this is safe.
-- ---------------------------------------------------------------------------

ALTER EXTENSION "unaccent" SET SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 4. anon_security_definer_function_executable:
--    Revoke anon from internal / admin / cron / trigger-only functions.
--    These have no guest caller. Trigger functions run as the table owner, so
--    revoking API-role EXECUTE does not affect their firing.
-- ---------------------------------------------------------------------------

REVOKE EXECUTE ON FUNCTION public."cleanup_interaction_events_90d"() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."get_connection_stats"() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."get_retention_cohorts"(integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."get_scaling_stats"() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."get_storage_stats"() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."purge_telemetry_90d"() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."record_product_click"(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."refresh_trending_snapshot"() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."upsert_product_from_link"(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."on_store_click_increment"() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."get_creator_analytics"(integer, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public."get_video_analytics"(text) FROM PUBLIC, anon;

-- ---------------------------------------------------------------------------
-- 5. authenticated_security_definer_function_executable:
--    Revoke authenticated from admin / cron / trigger-only functions.
--    Admin console uses the service-role client (bypasses these grants) and
--    cron/trigger functions run as owner, so this is safe.
-- ---------------------------------------------------------------------------

REVOKE EXECUTE ON FUNCTION public."cleanup_interaction_events_90d"() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."get_connection_stats"() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."get_retention_cohorts"(integer) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."get_scaling_stats"() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."get_storage_stats"() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."purge_telemetry_90d"() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."record_product_click"(text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."refresh_trending_snapshot"() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."upsert_product_from_link"(text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public."on_store_click_increment"() FROM authenticated;

-- ---------------------------------------------------------------------------
-- 6. rls_enabled_no_policy: add explicit deny-all policies to the 19 internal
--    tables. service_role and postgres bypass RLS, so admin/cron writes are
--    unaffected; this only documents that API roles are intentionally denied.
-- ---------------------------------------------------------------------------

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Block','DealCategory','DealSlot','Hashtag','PlanEvent','UsageCounter','VideoHashtag',
    'media_cleanup_queue','metrics_snapshot','metrics_state','notification_archive',
    'notification_events','notification_orphan_backup_20260926','platform_events',
    'push_delivery_queue','push_subscriptions','security_events','trending_snapshot',
    'user_orphan_backup_20260926'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      t || '_deny_api', t
    );
  END LOOP;
END $$;
