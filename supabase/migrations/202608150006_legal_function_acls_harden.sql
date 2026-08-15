-- Tighten function ACLs: Supabase default privileges auto-grant EXECUTE to
-- anon/authenticated at CREATE time. Explicitly revoke so only intended roles
-- can invoke.

REVOKE ALL ON FUNCTION public.accept_legal_version(uuid, uuid, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_legal_version(uuid, uuid, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.acknowledge_legal_update(uuid) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.acknowledge_legal_update(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.withdraw_consent(text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.withdraw_consent(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.set_notification_preferences(jsonb) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_notification_preferences(jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_commercial_disclosure(text, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_commercial_disclosure(text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_my_legal_status() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_legal_status() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.legal_require_admin(text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.legal_require_admin(text) TO service_role;

REVOKE ALL ON FUNCTION public.submit_review_legal_version(uuid, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_review_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.approve_legal_version(uuid, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.reject_legal_version(uuid, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.archive_legal_version(uuid, text) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.archive_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.publish_legal_version(uuid, timestamptz, text, text[]) FROM anon, authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_legal_version(uuid, timestamptz, text, text[]) TO service_role;

REVOKE ALL ON FUNCTION public.legal_audience_matches(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.legal_audience_matches(text, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_legal_document(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_legal_document(text) TO anon, authenticated, service_role;
