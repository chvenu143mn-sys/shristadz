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
          WHEN NOT coalesce(public.legal_audience_matches(d.audience, v_role), false) THEN 'NOT_APPLICABLE'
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
    'hasBlockingReacceptance', coalesce((
      SELECT EXISTS (
        SELECT 1 FROM legal_reacceptance_requirements req
        JOIN legal_document_versions vv ON vv.id = req.required_version_id
        JOIN legal_documents d ON d.id = vv.document_id
        WHERE req.user_id = v_uid AND req.status = 'PENDING'
          AND d.default_reacceptance_behavior = 'BLOCK'
      )
    ), false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_legal_status() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_legal_status() TO authenticated, service_role;
