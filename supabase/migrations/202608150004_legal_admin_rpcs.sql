-- Getnayi legal/policy system — admin RPCs.
-- Invoked from apps/admin (service-role client). Identity validated via p_actor_id against User.admin_role.

-- Extend Notification.type to allow 'legal' policy-update rows.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'Notification_type_check' AND conrelid = '"Notification"'::regclass
      AND NOT pg_get_constraintdef(oid) LIKE '%legal%'
  ) THEN
    ALTER TABLE "Notification" DROP CONSTRAINT "Notification_type_check";
    ALTER TABLE "Notification" ADD CONSTRAINT "Notification_type_check"
      CHECK (type = ANY (ARRAY['LIKE','COMMENT','FOLLOW','broadcast','legal']));
  END IF;
END $$;

-- Guard: ensure actor is a real admin before any privileged legal action.
CREATE OR REPLACE FUNCTION public.legal_require_admin(p_actor_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_row record;
BEGIN
  IF p_actor_id IS NULL OR p_actor_id = '' THEN
    RAISE EXCEPTION 'actor required';
  END IF;
  SELECT u.id, u.role, u."isAdmin", u.admin_role INTO v_row FROM "User" u WHERE u.id = p_actor_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'unknown actor';
  END IF;
  IF NOT (
    v_row.admin_role IN ('SUPER_ADMIN','ADMIN','LEGAL_EDITOR')
    OR v_row.role = 'ADMIN'
    OR v_row."isAdmin"
  ) THEN
    RAISE EXCEPTION 'insufficient permissions';
  END IF;
END;
$$;

-- Admin: move a DRAFT version into IN_REVIEW.
CREATE OR REPLACE FUNCTION public.submit_review_legal_version(p_version_id uuid, p_actor_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_v record;
BEGIN
  PERFORM public.legal_require_admin(p_actor_id);
  SELECT * INTO v_v FROM legal_document_versions WHERE id = p_version_id;
  IF v_v.id IS NULL THEN RAISE EXCEPTION 'version not found'; END IF;
  IF v_v.status <> 'DRAFT' THEN RAISE EXCEPTION 'only DRAFT versions can be submitted for review'; END IF;

  UPDATE legal_document_versions SET status = 'IN_REVIEW', reviewed_by = p_actor_id, reviewed_at = now()
  WHERE id = p_version_id;

  INSERT INTO admin_audit_log (admin_id, action, resource_type, resource_id, before, after, request_id)
  VALUES (p_actor_id::uuid, 'SUBMIT_REVIEW_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('status', 'DRAFT'), jsonb_build_object('status', 'IN_REVIEW'), gen_random_uuid()::text);

  RETURN jsonb_build_object('ok', true, 'versionId', p_version_id, 'status', 'IN_REVIEW');
END;
$$;

-- Admin: approve an IN_REVIEW version (moves to APPROVED).
CREATE OR REPLACE FUNCTION public.approve_legal_version(p_version_id uuid, p_actor_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_v record;
BEGIN
  PERFORM public.legal_require_admin(p_actor_id);
  SELECT * INTO v_v FROM legal_document_versions WHERE id = p_version_id;
  IF v_v.id IS NULL THEN RAISE EXCEPTION 'version not found'; END IF;
  IF v_v.status <> 'IN_REVIEW' THEN RAISE EXCEPTION 'only IN_REVIEW versions can be approved'; END IF;

  UPDATE legal_document_versions SET status = 'APPROVED', approved_by = p_actor_id, approved_at = now()
  WHERE id = p_version_id;

  INSERT INTO admin_audit_log (admin_id, action, resource_type, resource_id, before, after, request_id)
  VALUES (p_actor_id::uuid, 'APPROVE_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('status', 'IN_REVIEW'), jsonb_build_object('status', 'APPROVED'), gen_random_uuid()::text);

  RETURN jsonb_build_object('ok', true, 'versionId', p_version_id, 'status', 'APPROVED');
END;
$$;

-- Admin: reject an IN_REVIEW version back to DRAFT.
CREATE OR REPLACE FUNCTION public.reject_legal_version(p_version_id uuid, p_actor_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_v record;
BEGIN
  PERFORM public.legal_require_admin(p_actor_id);
  SELECT * INTO v_v FROM legal_document_versions WHERE id = p_version_id;
  IF v_v.id IS NULL THEN RAISE EXCEPTION 'version not found'; END IF;
  IF v_v.status <> 'IN_REVIEW' THEN RAISE EXCEPTION 'only IN_REVIEW versions can be rejected'; END IF;

  UPDATE legal_document_versions SET status = 'DRAFT' WHERE id = p_version_id;

  INSERT INTO admin_audit_log (admin_id, action, resource_type, resource_id, before, after, request_id)
  VALUES (p_actor_id::uuid, 'REJECT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('status', 'IN_REVIEW'), jsonb_build_object('status', 'DRAFT'), gen_random_uuid()::text);

  RETURN jsonb_build_object('ok', true, 'versionId', p_version_id, 'status', 'DRAFT');
END;
$$;

-- Admin: archive a version that has never been published (DRAFT/IN_REVIEW/APPROVED).
CREATE OR REPLACE FUNCTION public.archive_legal_version(p_version_id uuid, p_actor_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_v record;
BEGIN
  PERFORM public.legal_require_admin(p_actor_id);
  SELECT * INTO v_v FROM legal_document_versions WHERE id = p_version_id;
  IF v_v.id IS NULL THEN RAISE EXCEPTION 'version not found'; END IF;
  IF v_v.status NOT IN ('DRAFT','IN_REVIEW','APPROVED') THEN
    RAISE EXCEPTION 'only never-published versions can be archived directly';
  END IF;

  UPDATE legal_document_versions SET status = 'ARCHIVED' WHERE id = p_version_id;

  INSERT INTO admin_audit_log (admin_id, action, resource_type, resource_id, before, after, request_id)
  VALUES (p_actor_id::uuid, 'ARCHIVE_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('status', v_v.status), jsonb_build_object('status', 'ARCHIVED'), gen_random_uuid()::text);

  RETURN jsonb_build_object('ok', true, 'versionId', p_version_id, 'status', 'ARCHIVED');
END;
$$;

-- Admin: atomic publish of an APPROVED version.
--   - marks version PUBLISHED (effective now or at p_effective_at)
--   - supersedes all other PUBLISHED versions of the same document
--   - if requires_reacceptance: creates PENDING requirements for users who accepted an older version
--   - if requires_notification: creates per-user legal_update_notifications + in-app Notification rows
--   - writes an admin audit trail
CREATE OR REPLACE FUNCTION public.publish_legal_version(
  p_version_id uuid,
  p_effective_at timestamptz DEFAULT NULL,
  p_actor_id text DEFAULT NULL,
  p_channels text[] DEFAULT ARRAY['IN_APP']::text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_v record;
  v_doc record;
  v_effective timestamptz := coalesce(p_effective_at, now());
  v_requirements int := 0;
  v_notifications int := 0;
  v_channels text[] := ARRAY(
    SELECT ch FROM unnest(coalesce(p_channels, ARRAY['IN_APP']::text[])) ch
    WHERE ch IN ('IN_APP','EMAIL','PUSH','SMS')
  );
BEGIN
  PERFORM public.legal_require_admin(p_actor_id);
  SELECT * INTO v_v FROM legal_document_versions WHERE id = p_version_id;
  IF v_v.id IS NULL THEN RAISE EXCEPTION 'version not found'; END IF;
  IF v_v.status <> 'APPROVED' THEN RAISE EXCEPTION 'only APPROVED versions can be published'; END IF;

  SELECT * INTO v_doc FROM legal_documents WHERE id = v_v.document_id;
  IF v_doc.id IS NULL OR NOT v_doc.is_active THEN RAISE EXCEPTION 'document is inactive'; END IF;

  -- Supersede all other currently-published versions of this document.
  UPDATE legal_document_versions SET status = 'SUPERSEDED', superseded_at = now()
  WHERE document_id = v_v.document_id AND id <> p_version_id AND status = 'PUBLISHED';

  -- Publish this version.
  UPDATE legal_document_versions
  SET status = 'PUBLISHED', effective_at = v_effective,
      published_at = now(), published_by = p_actor_id
  WHERE id = p_version_id;

  -- Re-acceptance requirements for users bound to an older version of this document.
  IF v_v.requires_reacceptance THEN
    INSERT INTO legal_reacceptance_requirements (user_id, required_version_id)
    SELECT DISTINCT a.user_id, p_version_id
    FROM user_agreement_acceptances a
    WHERE a.document_id = v_v.document_id
      AND a.document_version_id <> p_version_id
      AND NOT EXISTS (
        SELECT 1 FROM user_agreement_acceptances a2
        WHERE a2.user_id = a.user_id AND a2.document_version_id = p_version_id
      )
    ON CONFLICT (user_id, required_version_id) DO NOTHING;
    GET DIAGNOSTICS v_requirements = ROW_COUNT;
  END IF;

  -- Per-user notifications for audience-matched users who have not yet accepted this version.
  IF v_v.requires_notification AND array_length(v_channels, 1) IS NOT NULL THEN
    INSERT INTO legal_update_notifications (user_id, document_version_id, channel)
    SELECT u.id, p_version_id, ch.channel
    FROM "User" u
    CROSS JOIN unnest(v_channels) AS ch(channel)
    LEFT JOIN user_notification_preferences prefs ON prefs.user_id = u.id
    WHERE public.legal_audience_matches(v_doc.audience, u.role)
      AND NOT EXISTS (
        SELECT 1 FROM user_agreement_acceptances a
        WHERE a.user_id = u.id AND a.document_version_id = p_version_id
      )
      AND (ch.channel <> 'EMAIL' OR coalesce(prefs.legal_updates_email, true))
      AND (ch.channel <> 'PUSH' OR coalesce(prefs.legal_updates_push, true))
      AND (ch.channel <> 'SMS' OR coalesce(prefs.legal_updates_sms, false))
    ON CONFLICT (user_id, document_version_id, channel) DO NOTHING;
    GET DIAGNOSTICS v_notifications = ROW_COUNT;

    -- In-app bell rows.
    INSERT INTO "Notification" (id, "userId", type, title, body, "isRead", "createdAt")
    SELECT gen_random_uuid()::text, n.user_id, 'legal', 'Policy update: ' || v_doc.title,
           v_doc.title || ' — version ' || v_v.version || ' is now in effect.', false, CURRENT_TIMESTAMP
    FROM legal_update_notifications n
    WHERE n.document_version_id = p_version_id AND n.channel = 'IN_APP';
  END IF;

  INSERT INTO admin_audit_log (admin_id, action, resource_type, resource_id, before, after, request_id)
  VALUES (p_actor_id::uuid, 'PUBLISH_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('status', 'APPROVED'),
    jsonb_build_object('status', 'PUBLISHED', 'effectiveAt', v_effective, 'requiresReacceptance', v_v.requires_reacceptance,
      'requiresNotification', v_v.requires_notification, 'channels', v_channels),
    gen_random_uuid()::text);

  RETURN jsonb_build_object(
    'ok', true,
    'versionId', p_version_id,
    'status', 'PUBLISHED',
    'effectiveAt', v_effective,
    'superseded', (SELECT count(*) FROM legal_document_versions vv WHERE vv.document_id = v_v.document_id AND vv.status = 'SUPERSEDED'),
    'requirementsCreated', v_requirements,
    'notificationsCreated', v_notifications
  );
END;
$$;

REVOKE ALL ON FUNCTION public.legal_require_admin(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.legal_require_admin(text) TO service_role;

REVOKE ALL ON FUNCTION public.submit_review_legal_version(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_review_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.approve_legal_version(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.reject_legal_version(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.archive_legal_version(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.archive_legal_version(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.publish_legal_version(uuid, timestamptz, text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_legal_version(uuid, timestamptz, text, text[]) TO service_role;
