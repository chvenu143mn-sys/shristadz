-- SP2 CTRL-BUG-010: accept_legal_version stopped persisting request-header
-- blobs (JWT-bearing) into user_agreement_acceptances.ip_address.
-- Pre-validated (read-only, safe runner): 6 blob rows (all JSON objects,
-- key names cf-connecting-ip / x-forwarded-for / user-agent confirmed),
-- 0 non-object rows; user_agent column exists; live body = 202608150008
-- (last CREATE OR REPLACE wins, leak at its :48, no user_agent write).
-- Function replace + one-time scrub apply in ONE execution (both or neither).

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
  v_headers text;
  v_ip text;
  v_ua text;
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

  BEGIN
    v_headers := NULLIF(current_setting('request.headers', true), '');
    v_ip := coalesce(nullif(v_headers::jsonb->>'cf-connecting-ip', ''),
                     nullif(split_part(v_headers::jsonb->>'x-forwarded-for', ',', 1), ''));
    v_ua := nullif(v_headers::jsonb->>'user-agent', '');
  EXCEPTION WHEN others THEN
    v_ip := NULL;
    v_ua := NULL;
  END;

  INSERT INTO user_agreement_acceptances (user_id, document_id, document_version_id, source, acceptance_method, ip_address, user_agent)
  SELECT v_uid, p_document_id, p_version_id,
         CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) THEN p_source ELSE 'OTHER' END,
         CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END,
         v_ip,
         v_ua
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

-- One-time scrub (logged exception to additive-only: touches ONLY these two
-- columns, deletes nothing, no schema change). Pre-validated: every LIKE '{%'
-- row is a JSON object (0 non-object), so the casts cannot fail mid-UPDATE.
-- tr_legal_acceptance_guard makes acceptances immutable on UPDATE (by design),
-- so the guard is disabled and re-enabled inside the SAME transaction as the
-- scrub — zero window, DDL rolls back with the batch if the scrub fails.
ALTER TABLE public.user_agreement_acceptances DISABLE TRIGGER tr_legal_acceptance_guard;

UPDATE public.user_agreement_acceptances a
SET ip_address = CASE
       WHEN a.ip_address::jsonb->>'cf-connecting-ip' IS NOT NULL
         THEN a.ip_address::jsonb->>'cf-connecting-ip'
       WHEN a.ip_address::jsonb->>'x-forwarded-for' IS NOT NULL
         THEN split_part(a.ip_address::jsonb->>'x-forwarded-for', ',', 1)
       ELSE NULL END,
    user_agent = coalesce(a.user_agent, a.ip_address::jsonb->>'user-agent')
WHERE a.ip_address LIKE '{%';

ALTER TABLE public.user_agreement_acceptances ENABLE TRIGGER tr_legal_acceptance_guard;
