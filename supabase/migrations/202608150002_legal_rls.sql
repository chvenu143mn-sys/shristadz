-- Getnayi legal/policy system — RLS + grants.
-- Reads: anon/authenticated may read only active docs + published/effective versions.
-- User-owned rows: authenticated may read their own rows only.
-- All writes happen through SECURITY DEFINER RPCs (see legal_rpcs.sql). service_role bypasses RLS.

ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_agreement_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_update_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_reacceptance_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_disclosures ENABLE ROW LEVEL SECURITY;

-- legal_documents: public read of active documents.
DROP POLICY IF EXISTS legal_documents_read_active ON public.legal_documents;
CREATE POLICY legal_documents_read_active ON public.legal_documents
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

-- legal_document_versions: public read of published + effective versions only.
DROP POLICY IF EXISTS legal_document_versions_read_published ON public.legal_document_versions;
CREATE POLICY legal_document_versions_read_published ON public.legal_document_versions
  FOR SELECT TO anon, authenticated
  USING (
    status = 'PUBLISHED'
    AND (effective_at IS NULL OR effective_at <= now())
  );

-- user_agreement_acceptances: own rows only.
DROP POLICY IF EXISTS user_agreement_acceptances_read_own ON public.user_agreement_acceptances;
CREATE POLICY user_agreement_acceptances_read_own ON public.user_agreement_acceptances
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);

-- user_consents: own rows only.
DROP POLICY IF EXISTS user_consents_read_own ON public.user_consents;
CREATE POLICY user_consents_read_own ON public.user_consents
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);

-- user_notification_preferences: own row only.
DROP POLICY IF EXISTS user_notification_preferences_read_own ON public.user_notification_preferences;
CREATE POLICY user_notification_preferences_read_own ON public.user_notification_preferences
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);

-- legal_update_notifications: own rows only.
DROP POLICY IF EXISTS legal_update_notifications_read_own ON public.legal_update_notifications;
CREATE POLICY legal_update_notifications_read_own ON public.legal_update_notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);

-- legal_reacceptance_requirements: own rows only.
DROP POLICY IF EXISTS legal_reacceptance_requirements_read_own ON public.legal_reacceptance_requirements;
CREATE POLICY legal_reacceptance_requirements_read_own ON public.legal_reacceptance_requirements
  FOR SELECT TO authenticated
  USING (user_id = auth.uid()::text);

-- commercial_disclosures: creator reads own disclosures.
DROP POLICY IF EXISTS commercial_disclosures_read_own ON public.commercial_disclosures;
CREATE POLICY commercial_disclosures_read_own ON public.commercial_disclosures
  FOR SELECT TO authenticated
  USING (creator_id = auth.uid()::text);

-- Column grants: default-deny on the new tables, explicit SELECT only.
REVOKE ALL ON public.legal_documents, public.legal_document_versions,
  public.user_agreement_acceptances, public.user_consents,
  public.user_notification_preferences, public.legal_update_notifications,
  public.legal_reacceptance_requirements, public.commercial_disclosures
  FROM anon, authenticated;

GRANT SELECT ON public.legal_documents TO anon, authenticated;
GRANT SELECT ON public.legal_document_versions TO anon, authenticated;
GRANT SELECT ON public.user_agreement_acceptances TO authenticated;
GRANT SELECT ON public.user_consents TO authenticated;
GRANT SELECT ON public.user_notification_preferences TO authenticated;
GRANT SELECT ON public.legal_update_notifications TO authenticated;
GRANT SELECT ON public.legal_reacceptance_requirements TO authenticated;
GRANT SELECT ON public.commercial_disclosures TO authenticated;

GRANT ALL ON public.legal_documents, public.legal_document_versions,
  public.user_agreement_acceptances, public.user_consents,
  public.user_notification_preferences, public.legal_update_notifications,
  public.legal_reacceptance_requirements, public.commercial_disclosures
  TO service_role;

-- admin_role column is service-role only (never exposed to users).
REVOKE SELECT (admin_role), UPDATE (admin_role) ON "User" FROM anon, authenticated;
