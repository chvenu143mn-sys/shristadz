-- Getnayi legal/policy system — user-facing RPCs (SECURITY DEFINER).
-- Identity always derived from auth.uid() inside the function (never trusted from params).

-- Helper: audience <=> role matching. ADMIN sees everything.
CREATE OR REPLACE FUNCTION public.legal_audience_matches(p_audience text, p_role text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    p_role = 'ADMIN'
    OR p_audience = 'ALL_USERS'
    OR p_audience = 'USER'
    OR (p_audience IN ('CREATOR','INFLUENCER') AND p_role = 'CREATOR')
    OR (p_audience IN ('BRAND','SELLER','AFFILIATE') AND p_role = 'BRAND')
$$;

-- Public: fetch one active document + its current published (effective) version.
CREATE OR REPLACE FUNCTION public.get_legal_document(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF p_slug IS NULL OR length(p_slug) < 1 OR length(p_slug) > 100 THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'document', jsonb_build_object(
      'id', d.id,
      'slug', d.slug,
      'title', d.title,
      'documentType', d.document_type,
      'audience', d.audience,
      'description', d.description,
      'isRequired', d.is_required,
      'requiresAcceptance', d.requires_acceptance,
      'defaultReacceptanceBehavior', d.default_reacceptance_behavior
    ),
    'version', CASE WHEN v.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', v.id,
      'version', v.version,
      'majorVersion', v.major_version,
      'minorVersion', v.minor_version,
      'content', v.content,
      'changeSummary', v.change_summary,
      'changeSeverity', v.change_severity,
      'effectiveAt', v.effective_at,
      'publishedAt', v.published_at
    ) END
  )
  INTO v_result
  FROM legal_documents d
  LEFT JOIN LATERAL (
    SELECT vv.* FROM legal_document_versions vv
    WHERE vv.document_id = d.id
      AND vv.status = 'PUBLISHED'
      AND (vv.effective_at IS NULL OR vv.effective_at <= now())
    ORDER BY vv.major_version DESC, vv.minor_version DESC
    LIMIT 1
  ) v ON true
  WHERE d.slug = p_slug AND d.is_active = true;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_legal_document(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_legal_document(text) TO anon, authenticated, service_role;

-- Authenticated: the current user's legal status across all active required documents.
-- Returns per-document: CURRENT | REACCEPTANCE_REQUIRED | NOT_ACCEPTED | NOT_APPLICABLE
-- plus pending re-acceptance requirements and unread in-app legal notifications.
CREATE OR REPLACE FUNCTION public.get_my_legal_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text;
  v_docs jsonb;
  v_reqs jsonb;
  v_notifs jsonb;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RETURN NULL;
  END IF;

  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  IF v_role IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(jsonb_agg(q.doc ORDER BY q.order_by), '[]'::jsonb)
  INTO v_docs
  FROM (
    SELECT jsonb_build_object(
      'documentId', d.id,
      'slug', d.slug,
      'title', d.title,
      'documentType', d.document_type,
      'audience', d.audience,
      'isRequired', d.is_required,
      'requiresAcceptance', d.requires_acceptance,
      'defaultReacceptanceBehavior', d.default_reacceptance_behavior,
      'latestVersionId', v.id,
      'latestVersion', v.version,
      'latestSeverity', v.change_severity,
      'status',
        CASE
          WHEN NOT public.legal_audience_matches(d.audience, v_role) THEN 'NOT_APPLICABLE'
          WHEN v.id IS NULL THEN 'NOT_ACCEPTED'
          WHEN EXISTS (
            SELECT 1 FROM user_agreement_acceptances a
            WHERE a.user_id = v_uid AND a.document_version_id = v.id
          ) THEN 'CURRENT'
          WHEN EXISTS (
            SELECT 1 FROM legal_reacceptance_requirements r
            WHERE r.user_id = v_uid AND r.required_version_id = v.id AND r.status = 'PENDING'
          ) THEN 'REACCEPTANCE_REQUIRED'
          ELSE 'NOT_ACCEPTED'
        END
    ) doc,
    row_number() OVER (ORDER BY d.slug) AS order_by
    FROM legal_documents d
    LEFT JOIN LATERAL (
      SELECT vv.id, vv.version, vv.change_severity FROM legal_document_versions vv
      WHERE vv.document_id = d.id
        AND vv.status = 'PUBLISHED'
        AND (vv.effective_at IS NULL OR vv.effective_at <= now())
      ORDER BY vv.major_version DESC, vv.minor_version DESC
      LIMIT 1
    ) v ON true
    WHERE d.is_active = true AND d.requires_acceptance = true
  ) q;

  SELECT coalesce(jsonb_agg(q.r ORDER BY q.created_at), '[]'::jsonb)
  INTO v_reqs
  FROM (
    SELECT jsonb_build_object(
      'id', req.id,
      'versionId', req.required_version_id,
      'documentId', d.id,
      'slug', d.slug,
      'title', d.title,
      'version', vv.version,
      'changeSeverity', vv.change_severity,
      'status', req.status,
      'createdAt', req.created_at
    ) r,
    req.created_at
    FROM legal_reacceptance_requirements req
    JOIN legal_document_versions vv ON vv.id = req.required_version_id
    JOIN legal_documents d ON d.id = vv.document_id
    WHERE req.user_id = v_uid AND req.status = 'PENDING'
    ORDER BY req.created_at
  ) q;

  SELECT coalesce(jsonb_agg(q.n ORDER BY q.created_at), '[]'::jsonb)
  INTO v_notifs
  FROM (
    SELECT jsonb_build_object(
      'id', n.id,
      'versionId', n.document_version_id,
      'documentId', d.id,
      'slug', d.slug,
      'title', d.title,
      'channel', n.channel,
      'status', n.status,
      'createdAt', n.created_at
    ) n,
    n.created_at
    FROM legal_update_notifications n
    JOIN legal_document_versions vv ON vv.id = n.document_version_id
    JOIN legal_documents d ON d.id = vv.document_id
    WHERE n.user_id = v_uid AND n.channel = 'IN_APP' AND n.status IN ('PENDING','SENT','DELIVERED')
    ORDER BY n.created_at
  ) q;

  RETURN jsonb_build_object(
    'documents', v_docs,
    'pendingRequirements', v_reqs,
    'pendingNotifications', v_notifs,
    'hasBlockingReacceptance', EXISTS (
      SELECT 1 FROM legal_reacceptance_requirements req
      JOIN legal_document_versions vv ON vv.id = req.required_version_id
      JOIN legal_documents d ON d.id = vv.document_id
      WHERE req.user_id = v_uid AND req.status = 'PENDING'
        AND d.default_reacceptance_behavior = 'BLOCK'
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_legal_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_legal_status() TO authenticated, service_role;

-- Authenticated: accept a specific published version (idempotent).
-- p_source: SIGNUP|ONBOARDING|POPUP|SETTINGS|UPLOAD|ADMIN|OTHER
-- p_acceptance_method: CHECKBOX|BUTTON|LINK|API|OTHER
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
  IF NOT public.legal_audience_matches(v_doc.audience, v_role) THEN
    RAISE EXCEPTION 'document does not apply to this account';
  END IF;

  INSERT INTO user_agreement_acceptances (user_id, document_id, document_version_id, source, acceptance_method, ip_address)
  SELECT v_uid, p_document_id, p_version_id,
         CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) THEN p_source ELSE 'OTHER' END,
         CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END,
         NULLIF(current_setting('request.headers', true), '')
  ON CONFLICT (user_id, document_version_id) DO NOTHING
  RETURNING true INTO v_already;

  -- Resolve matching pending re-acceptance requirement.
  UPDATE legal_reacceptance_requirements
  SET status = 'COMPLETED', completed_at = now()
  WHERE user_id = v_uid AND required_version_id = p_version_id AND status = 'PENDING';

  -- Acknowledge in-app notifications for this version.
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

REVOKE ALL ON FUNCTION public.accept_legal_version(uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_legal_version(uuid, uuid, text, text) TO authenticated, service_role;

-- Authenticated: acknowledge an in-app legal update notification.
CREATE OR REPLACE FUNCTION public.acknowledge_legal_update(p_notification_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid text := auth.uid()::text;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION 'unauthenticated';
  END IF;

  UPDATE legal_update_notifications
  SET status = 'OPENED', opened_at = now()
  WHERE id = p_notification_id AND user_id = v_uid
    AND channel = 'IN_APP' AND status IN ('PENDING','SENT','DELIVERED');

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.acknowledge_legal_update(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.acknowledge_legal_update(uuid) TO authenticated, service_role;

-- Authenticated: withdraw a previously granted consent.
CREATE OR REPLACE FUNCTION public.withdraw_consent(p_purpose text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid text := auth.uid()::text;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION 'unauthenticated';
  END IF;

  UPDATE user_consents
  SET status = 'WITHDRAWN'
  WHERE user_id = v_uid AND purpose = p_purpose AND status = 'GRANTED';

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'WITHDRAW_CONSENT', 'user_consents', p_purpose, NULL, CURRENT_TIMESTAMP);

  RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'WITHDRAWN');
END;
$$;

REVOKE ALL ON FUNCTION public.withdraw_consent(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.withdraw_consent(text) TO authenticated, service_role;

-- Authenticated: upsert own notification preferences (key allowlist enforced).
CREATE OR REPLACE FUNCTION public.set_notification_preferences(p_prefs jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_legal_email boolean;
  v_legal_push boolean;
  v_legal_sms boolean;
  v_product_email boolean;
  v_marketing_email boolean;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION 'unauthenticated';
  END IF;

  v_legal_email    := coalesce(NULLIF(p_prefs->>'legal_updates_email', ''), 'true') = 'true';
  v_legal_push     := coalesce(NULLIF(p_prefs->>'legal_updates_push', ''), 'true') = 'true';
  v_legal_sms      := coalesce(NULLIF(p_prefs->>'legal_updates_sms', ''), 'false') = 'true';
  v_product_email  := coalesce(NULLIF(p_prefs->>'product_updates_email', ''), 'true') = 'true';
  v_marketing_email:= coalesce(NULLIF(p_prefs->>'marketing_email', ''), 'false') = 'true';

  INSERT INTO user_notification_preferences (user_id, legal_updates_email, legal_updates_push, legal_updates_sms, product_updates_email, marketing_email)
  VALUES (v_uid, v_legal_email, v_legal_push, v_legal_sms, v_product_email, v_marketing_email)
  ON CONFLICT (user_id) DO UPDATE SET
    legal_updates_email = EXCLUDED.legal_updates_email,
    legal_updates_push = EXCLUDED.legal_updates_push,
    legal_updates_sms = EXCLUDED.legal_updates_sms,
    product_updates_email = EXCLUDED.product_updates_email,
    marketing_email = EXCLUDED.marketing_email;

  RETURN jsonb_build_object('ok', true, 'preferences', jsonb_build_object(
    'legal_updates_email', v_legal_email,
    'legal_updates_push', v_legal_push,
    'legal_updates_sms', v_legal_sms,
    'product_updates_email', v_product_email,
    'marketing_email', v_marketing_email
  ));
END;
$$;

REVOKE ALL ON FUNCTION public.set_notification_preferences(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_notification_preferences(jsonb) TO authenticated, service_role;

-- Authenticated creator: record a commercial disclosure for a video they own.
CREATE OR REPLACE FUNCTION public.record_commercial_disclosure(
  p_video_id text,
  p_disclosure_type text,
  p_brand_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_creator text;
  v_doc_ver uuid;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION 'unauthenticated';
  END IF;

  IF p_disclosure_type IS NULL OR p_disclosure_type NOT IN ('PAID_PARTNERSHIP','SPONSORED','AFFILIATE','FREE_PRODUCT','PARTNERSHIP','OTHER') THEN
    RAISE EXCEPTION 'invalid disclosure type';
  END IF;

  SELECT "creatorId" INTO v_creator FROM "Video" WHERE id = p_video_id;
  IF v_creator IS NULL OR v_creator <> v_uid THEN
    RAISE EXCEPTION 'video not owned by current user';
  END IF;

  SELECT id INTO v_doc_ver FROM legal_document_versions vv
  JOIN legal_documents d ON d.id = vv.document_id
  WHERE d.document_type = 'COMMERCIAL_CONTENT_POLICY' AND vv.status = 'PUBLISHED'
    AND (vv.effective_at IS NULL OR vv.effective_at <= now())
  ORDER BY vv.major_version DESC, vv.minor_version DESC LIMIT 1;

  INSERT INTO commercial_disclosures (video_id, creator_id, brand_id, disclosure_type, policy_version_id)
  VALUES (p_video_id, v_uid, NULLIF(p_brand_id, ''), p_disclosure_type, v_doc_ver);

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'RECORD_DISCLOSURE', 'commercial_disclosures', p_video_id,
    jsonb_build_object('disclosureType', p_disclosure_type, 'brandId', p_brand_id), CURRENT_TIMESTAMP);

  RETURN jsonb_build_object('ok', true, 'videoId', p_video_id, 'disclosureType', p_disclosure_type);
END;
$$;

REVOKE ALL ON FUNCTION public.record_commercial_disclosure(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_commercial_disclosure(text, text, text) TO authenticated, service_role;
