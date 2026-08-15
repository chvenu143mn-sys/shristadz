CREATE OR REPLACE FUNCTION public.accept_legal_version(
  p_document_id uuid,
  p_version_id uuid,
  p_source text DEFAULT 'OTHER',
  p_acceptance_method text DEFAULT 'BUTTON'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text;
  v_doc record;
  v_version record;
  v_already boolean;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION 'unauthenticated';
  END IF;

  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'account not found';
  END IF;

  SELECT * INTO v_version FROM legal_document_versions WHERE id = p_version_id;
  IF v_version.id IS NULL OR v_version.document_id IS DISTINCT FROM p_document_id THEN
    RAISE EXCEPTION 'invalid version';
  END IF;
  IF v_version.status <> 'PUBLISHED' OR (v_version.effective_at IS NOT NULL AND v_version.effective_at > now()) THEN
    RAISE EXCEPTION 'version is not in effect';
  END IF;

  SELECT * INTO v_doc FROM legal_documents WHERE id = p_document_id;
  IF v_doc.id IS NULL OR NOT v_doc.is_active OR NOT v_doc.requires_acceptance THEN
    RAISE EXCEPTION 'document is not accepting agreements';
  END IF;
  IF NOT coalesce(public.legal_audience_matches(v_doc.audience, v_role), false) THEN
    RAISE EXCEPTION 'document does not apply to this account';
  END IF;

  INSERT INTO user_agreement_acceptances (user_id, document_id, document_version_id, source, acceptance_method, ip_address)
  SELECT v_uid, p_document_id, p_version_id,
         CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) THEN p_source ELSE 'OTHER' END,
         CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END,
         NULLIF(current_setting('request.headers', true), '')
  ON CONFLICT (user_id, document_version_id) DO NOTHING
  RETURNING true INTO v_already;

  UPDATE legal_reacceptance_requirements
  SET status = 'COMPLETED', completed_at = now()
  WHERE user_id = v_uid AND required_version_id = p_version_id AND status = 'PENDING';

  UPDATE legal_update_notifications
  SET status = 'OPENED', opened_at = now()
  WHERE user_id = v_uid AND document_version_id = p_version_id
    AND channel = 'IN_APP' AND status IN ('PENDING','SENT','DELIVERED');

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'ACCEPT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version, 'source', p_source),
    CURRENT_TIMESTAMP);

  RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'accepted', true);
END;
$$;

REVOKE ALL ON FUNCTION public.accept_legal_version(uuid, uuid, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_legal_version(uuid, uuid, text, text) TO authenticated, service_role;
