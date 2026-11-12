-- 202611090005 — Legal/consent architecture v2 (hand-applied via SQL editor).
-- Rev 2 corrections: single user ledger (no trigger-based events), explicit
-- idempotency keys, notices are non-blocking, service enforcement is config-
-- gated via service_legal_enforcement.

-- 1. legal_documents: category -------------------------------------------------
ALTER TABLE public.legal_documents
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'CONTRACT'
    CHECK (category IN ('CONTRACT','NOTICE','OPTIONAL_CONSENT','TRANSACTIONAL'));

UPDATE public.legal_documents SET category = CASE document_type
  WHEN 'TERMS_OF_SERVICE' THEN 'CONTRACT'
  WHEN 'COMMERCIAL_CONTENT_POLICY' THEN 'CONTRACT'
  WHEN 'CREATOR_TERMS' THEN 'CONTRACT'
  WHEN 'INFLUENCER_TERMS' THEN 'CONTRACT'
  WHEN 'BRAND_SELLER_AGREEMENT' THEN 'CONTRACT'
  WHEN 'PRIVACY_POLICY' THEN 'NOTICE'
  WHEN 'COMMUNITY_GUIDELINES' THEN 'NOTICE'
  WHEN 'CONTENT_COPYRIGHT_POLICY' THEN 'NOTICE'
  WHEN 'GRIEVANCE_POLICY' THEN 'NOTICE'
  WHEN 'COOKIE_TRACKING_POLICY' THEN 'NOTICE'
  WHEN 'SUBSCRIPTION_REFUND_POLICY' THEN 'TRANSACTIONAL'
  WHEN 'PRODUCT_LISTING_COMMERCE_POLICY' THEN 'TRANSACTIONAL'
  ELSE 'CONTRACT'
END WHERE category = 'CONTRACT';

-- 2. legal_document_versions: content hash (core sha256, no pgcrypto) ----------
ALTER TABLE public.legal_document_versions ADD COLUMN IF NOT EXISTS content_hash text;

CREATE OR REPLACE FUNCTION public.legal_version_content_hash()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.content IS DISTINCT FROM OLD.content THEN
    NEW.content_hash := encode(sha256(convert_to(coalesce(NEW.content, ''), 'UTF8')), 'hex');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tr_legal_version_content_hash ON public.legal_document_versions;
CREATE TRIGGER tr_legal_version_content_hash
  BEFORE INSERT OR UPDATE ON public.legal_document_versions
  FOR EACH ROW EXECUTE FUNCTION public.legal_version_content_hash();

-- 3. user_consents: DENIED + policy-version stamp ------------------------------
ALTER TABLE public.user_consents
  ADD COLUMN IF NOT EXISTS denied_at timestamptz,
  ADD COLUMN IF NOT EXISTS policy_version_id uuid REFERENCES public.legal_document_versions(id);
-- Granted-at is now nullable: a DENIED row records no grant time.
ALTER TABLE public.user_consents ALTER COLUMN granted_at DROP NOT NULL;

DO $$
DECLARE v_con text;
BEGIN
  SELECT conname INTO v_con FROM pg_constraint
  WHERE conrelid = 'public.user_consents'::regclass
    AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%WITHDRAWN%';
  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.user_consents DROP CONSTRAINT %I', v_con);
  END IF;
END $$;
ALTER TABLE public.user_consents ADD CONSTRAINT user_consents_status_check
  CHECK (status IN ('GRANTED','WITHDRAWN','DENIED'));

CREATE OR REPLACE FUNCTION public.legal_consent_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'GRANTED' AND NEW.status = 'WITHDRAWN' THEN
      NEW.withdrawn_at := coalesce(NEW.withdrawn_at, now());
    ELSIF OLD.status = 'GRANTED' AND NEW.status = 'DENIED' THEN
      NEW.denied_at := now(); NEW.withdrawn_at := NULL;
    ELSIF OLD.status = 'WITHDRAWN' AND NEW.status = 'GRANTED' THEN
      NEW.granted_at := now(); NEW.withdrawn_at := NULL;
    ELSIF OLD.status = 'WITHDRAWN' AND NEW.status = 'DENIED' THEN
      NEW.denied_at := now(); NEW.withdrawn_at := NULL;
    ELSIF OLD.status = 'DENIED' AND NEW.status = 'GRANTED' THEN
      NEW.granted_at := now(); NEW.denied_at := NULL;
    ELSE
      RAISE EXCEPTION 'consent may only transition between GRANTED, WITHDRAWN and DENIED';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tr_legal_consent_guard ON public.user_consents;
CREATE TRIGGER tr_legal_consent_guard
  BEFORE UPDATE ON public.user_consents
  FOR EACH ROW EXECUTE FUNCTION public.legal_consent_guard();

-- 4. user_legal_history — the single user-facing ledger -------------------------
-- Written exclusively inside RPC transactions (never by triggers). Immutable:
-- UPDATE always rejected; DELETE service-role only. No backfill (no fabricated
-- history). Idempotency: unique (user_id, request_key) when request_key given.
CREATE TABLE IF NOT EXISTS public.user_legal_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
  record_type text NOT NULL CHECK (record_type IN ('DECISION','CONSENT')),
  request_key text,
  -- decision fields (record_type='DECISION')
  document_id uuid REFERENCES public.legal_documents(id),
  document_version_id uuid REFERENCES public.legal_document_versions(id),
  content_hash text,
  decision text CHECK (decision IN
    ('ACCEPTED','DECLINED','PRESENTED','ACKNOWLEDGED','NOT_APPLICABLE')),
  category text CHECK (category IN ('CONTRACT','NOTICE','OPTIONAL_CONSENT','TRANSACTIONAL')),
  -- consent fields (record_type='CONSENT')
  purpose text,
  status text CHECK (status IN ('GRANTED','WITHDRAWN','DENIED')),
  policy_version_id uuid REFERENCES public.legal_document_versions(id),
  event_scope text GENERATED ALWAYS AS (
    CASE WHEN record_type = 'CONSENT' THEN 'consent:' || purpose || ':' || status
         ELSE 'decision:' || document_version_id::text || ':' || decision END
  ) STORED,
  -- provenance
  source text NOT NULL,
  acceptance_method text NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_legal_history_decision_shape CHECK (
    (record_type = 'DECISION' AND document_id IS NOT NULL AND document_version_id IS NOT NULL
      AND decision IS NOT NULL AND purpose IS NULL AND status IS NULL)
    OR
    (record_type = 'CONSENT' AND purpose IS NOT NULL AND status IS NOT NULL
      AND document_id IS NULL AND document_version_id IS NULL AND decision IS NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS user_legal_history_request_key_uniq
  ON public.user_legal_history (user_id, request_key, event_scope) WHERE request_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS user_legal_history_presented_uniq
  ON public.user_legal_history (user_id, document_version_id)
  WHERE record_type = 'DECISION' AND decision = 'PRESENTED';
CREATE INDEX IF NOT EXISTS user_legal_history_user_created_idx
  ON public.user_legal_history (user_id, created_at DESC);

-- 4b. user_notice_acknowledgements — notice presentation/acknowledgment state --
-- NOT a ledger: one row per user+version with presentation and acknowledgment
-- timestamps. History for notices lives in user_legal_history. Legacy
-- user_agreement_acceptances rows for documents that became NOTICE are
-- intentionally left untouched (no backfill — they remain history only).
CREATE TABLE IF NOT EXISTS public.user_notice_acknowledgements (
  user_id text NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.legal_documents(id),
  document_version_id uuid NOT NULL REFERENCES public.legal_document_versions(id),
  first_presented_at timestamptz,
  last_presented_at timestamptz,
  acknowledged_at timestamptz,
  ack_source text,
  ack_method text,
  PRIMARY KEY (user_id, document_version_id)
);

ALTER TABLE public.user_notice_acknowledgements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_notice_acknowledgements_read_own ON public.user_notice_acknowledgements;
CREATE POLICY user_notice_acknowledgements_read_own ON public.user_notice_acknowledgements
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
REVOKE ALL ON public.user_notice_acknowledgements FROM anon, authenticated;
GRANT SELECT ON public.user_notice_acknowledgements TO authenticated;
GRANT ALL ON public.user_notice_acknowledgements TO service_role;

-- 5. service_legal_enforcement — explicit enforcement config --------------------
-- Enforcement happens ONLY for rows here with enabled = true. Missing row or
-- disabled => no gating (missing config can never silently enable). Admin
-- changes here are audited via admin_audit_log (Task 10/11).
CREATE TABLE IF NOT EXISTS public.service_legal_enforcement (
  service text NOT NULL CHECK (service IN ('SUBSCRIPTION','BRAND_ONBOARDING','CREATOR_ONBOARDING')),
  document_id uuid NOT NULL REFERENCES public.legal_documents(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  created_by text REFERENCES public."User"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by text REFERENCES public."User"(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (service, document_id)
);
-- Guard: enabling a service requirement requires the document to have a
-- PUBLISHED, effective version — otherwise enforcement would be a silent no-op
-- today and a surprise lockout after publication.
CREATE OR REPLACE FUNCTION public.service_enforcement_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF NEW.enabled THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.legal_document_versions vv
      WHERE vv.document_id = NEW.document_id
        AND vv.status = 'PUBLISHED'
        AND (vv.effective_at IS NULL OR vv.effective_at <= now())
    ) THEN
      RAISE EXCEPTION 'cannot enable enforcement: document has no published effective version';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.legal_documents d
      WHERE d.id = NEW.document_id AND d.category = 'NOTICE'
    ) THEN
      RAISE EXCEPTION 'cannot enable enforcement for a notice document';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tr_service_enforcement_guard ON public.service_legal_enforcement;
CREATE TRIGGER tr_service_enforcement_guard
  BEFORE INSERT OR UPDATE ON public.service_legal_enforcement
  FOR EACH ROW EXECUTE FUNCTION public.service_enforcement_guard();

-- 6. RLS/grants for new tables ---------------------------------------------------
ALTER TABLE public.user_legal_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_legal_enforcement ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_legal_history_read_own ON public.user_legal_history;
CREATE POLICY user_legal_history_read_own ON public.user_legal_history
  FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
-- service_legal_enforcement: no user-facing policy at all (admin service-role only).
DROP POLICY IF EXISTS service_legal_enforcement_read ON public.service_legal_enforcement;
CREATE POLICY service_legal_enforcement_read ON public.service_legal_enforcement
  FOR SELECT TO service_role USING (true);

REVOKE ALL ON public.user_legal_history, public.service_legal_enforcement FROM anon, authenticated;
GRANT SELECT ON public.user_legal_history TO authenticated;
GRANT ALL ON public.user_legal_history, public.service_legal_enforcement TO service_role;
-- Defense-in-depth: explicit privilege denial (beyond RLS) for writes.
REVOKE UPDATE, DELETE ON public.user_legal_history, public.service_legal_enforcement FROM anon, authenticated;

-- Append-only guard (UPDATE always rejected; DELETE service-role only).
CREATE OR REPLACE FUNCTION public.append_only_event_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'legal history is append-only';
  END IF;
  IF TG_OP = 'DELETE' AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'legal history may only be removed by an administrator';
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS tr_user_legal_history_guard ON public.user_legal_history;
CREATE TRIGGER tr_user_legal_history_guard
  BEFORE UPDATE OR DELETE ON public.user_legal_history
  FOR EACH ROW EXECUTE FUNCTION public.append_only_event_guard();

-- 7. Consent RPCs: policy-version-aware, idempotent, ledger-writing --------------
CREATE OR REPLACE FUNCTION public.current_cookie_policy_version()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
  SELECT vv.id FROM public.legal_document_versions vv
  JOIN public.legal_documents d ON d.id = vv.document_id
  WHERE d.document_type = 'COOKIE_TRACKING_POLICY'
    AND vv.status = 'PUBLISHED'
    AND (vv.effective_at IS NULL OR vv.effective_at <= now())
  ORDER BY vv.major_version DESC, vv.minor_version DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.grant_consent(
  p_purpose text, p_policy_version_id uuid DEFAULT NULL, p_request_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_policy uuid := coalesce(p_policy_version_id, public.current_cookie_policy_version());
  v_updated int;
  v_birth date;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  SELECT "birthDate" INTO v_birth FROM "User" WHERE id = v_uid;
  IF v_birth IS NOT NULL AND age(v_birth) < interval '18 years' THEN
    RAISE EXCEPTION 'minors cannot grant consent';
  END IF;
  IF p_purpose IS NULL OR p_purpose NOT IN (
    'PERSONALIZED_RECOMMENDATIONS','MARKETING_EMAIL','MARKETING_SMS','MARKETING_PUSH',
    'ANALYTICS','OPTIONAL_TRACKING','OTHER'
  ) THEN RAISE EXCEPTION 'invalid consent purpose'; END IF;

  -- Idempotency: same request key + same operation already recorded => replay.
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'consent:' || p_purpose || ':GRANTED'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'GRANTED', 'replayed', true);
  END IF;

  INSERT INTO user_consents (user_id, purpose, status, granted_at, withdrawn_at, denied_at, policy_version_id)
  VALUES (v_uid, p_purpose, 'GRANTED', now(), NULL, NULL, v_policy)
  ON CONFLICT (user_id, purpose) DO UPDATE
    SET status = 'GRANTED', granted_at = now(), withdrawn_at = NULL, denied_at = NULL,
        policy_version_id = coalesce(EXCLUDED.policy_version_id, user_consents.policy_version_id)
    WHERE user_consents.status IN ('WITHDRAWN','DENIED');
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  -- Ledger write in the same transaction, ONLY on a real transition into
  -- GRANTED (v_updated > 0). No-op upserts record nothing. Replays are
  -- deduped by the request_key short-circuit above.
  IF v_updated > 0 THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, purpose, status, policy_version_id, source, acceptance_method)
    VALUES (v_uid, 'CONSENT', p_request_id, p_purpose, 'GRANTED', v_policy, 'API', 'BUTTON')
    ON CONFLICT (user_id, request_key, event_scope) WHERE request_key IS NOT NULL DO NOTHING;
  END IF;

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'GRANT_CONSENT', 'user_consents', p_purpose,
    jsonb_build_object('policyVersionId', v_policy, 'requestId', p_request_id), CURRENT_TIMESTAMP);

  RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'GRANTED');
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_consent(
  p_purpose text, p_policy_version_id uuid DEFAULT NULL, p_request_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_updated int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'consent:' || p_purpose || ':WITHDRAWN'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'WITHDRAWN', 'replayed', true);
  END IF;

  UPDATE user_consents
  SET status = 'WITHDRAWN', withdrawn_at = now()
  WHERE user_id = v_uid AND purpose = p_purpose AND status = 'GRANTED';
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated > 0 THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, purpose, status, policy_version_id, source, acceptance_method)
    VALUES (v_uid, 'CONSENT', p_request_id, p_purpose, 'WITHDRAWN',
      coalesce(p_policy_version_id, public.current_cookie_policy_version()), 'API', 'BUTTON');
  END IF;

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'WITHDRAW_CONSENT', 'user_consents', p_purpose,
    jsonb_build_object('policyVersionId', coalesce(p_policy_version_id, public.current_cookie_policy_version()), 'requestId', p_request_id),
    CURRENT_TIMESTAMP);
  RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'WITHDRAWN');
END;
$$;

CREATE OR REPLACE FUNCTION public.deny_consent(
  p_purpose text, p_policy_version_id uuid DEFAULT NULL, p_request_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_policy uuid := coalesce(p_policy_version_id, public.current_cookie_policy_version());
  v_updated int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_purpose IS NULL OR p_purpose NOT IN (
    'PERSONALIZED_RECOMMENDATIONS','MARKETING_EMAIL','MARKETING_SMS','MARKETING_PUSH',
    'ANALYTICS','OPTIONAL_TRACKING','OTHER'
  ) THEN RAISE EXCEPTION 'invalid consent purpose'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'consent:' || p_purpose || ':DENIED'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'DENIED', 'replayed', true);
  END IF;

  INSERT INTO user_consents (user_id, purpose, status, granted_at, withdrawn_at, denied_at, policy_version_id)
  VALUES (v_uid, p_purpose, 'DENIED', NULL, NULL, now(), v_policy)
  ON CONFLICT (user_id, purpose) DO UPDATE
    SET status = 'DENIED', denied_at = now(), granted_at = NULL, withdrawn_at = NULL,
        policy_version_id = coalesce(EXCLUDED.policy_version_id, user_consents.policy_version_id)
    WHERE user_consents.status IN ('GRANTED','WITHDRAWN')
       OR user_consents.status = 'DENIED' AND user_consents.denied_at IS NULL;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated > 0 THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, purpose, status, policy_version_id, source, acceptance_method)
    VALUES (v_uid, 'CONSENT', p_request_id, p_purpose, 'DENIED', v_policy, 'API', 'BUTTON')
    ON CONFLICT (user_id, request_key, event_scope) WHERE request_key IS NOT NULL DO NOTHING;
  END IF;

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'DENY_CONSENT', 'user_consents', p_purpose,
    jsonb_build_object('policyVersionId', v_policy, 'requestId', p_request_id), CURRENT_TIMESTAMP);
  RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'DENIED');
END;
$$;

-- 8. Contract RPCs: ledger + idempotency (accept/reject) ------------------------
CREATE OR REPLACE FUNCTION public.accept_legal_version(
  p_document_id uuid, p_version_id uuid,
  p_source text DEFAULT 'OTHER', p_acceptance_method text DEFAULT 'BUTTON',
  p_request_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text; v_doc record; v_version record; v_result boolean; v_changed boolean := false;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'decision:' || p_version_id::text || ':ACCEPTED'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id,
      'decision', 'ACCEPTED', 'replayed', true);
  END IF;

  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  SELECT * INTO v_version FROM public.legal_document_versions WHERE id = p_version_id;
  IF v_version.id IS NULL OR v_version.document_id IS DISTINCT FROM p_document_id THEN
    RAISE EXCEPTION 'invalid version';
  END IF;
  IF v_version.status <> 'PUBLISHED' OR (v_version.effective_at IS NOT NULL AND v_version.effective_at > now()) THEN
    RAISE EXCEPTION 'version is not in effect';
  END IF;
  SELECT * INTO v_doc FROM public.legal_documents WHERE id = p_document_id;
  IF v_doc.id IS NULL OR NOT v_doc.is_active OR NOT v_doc.requires_acceptance THEN
    RAISE EXCEPTION 'document is not accepting agreements';
  END IF;
  IF v_doc.category = 'NOTICE' THEN RAISE EXCEPTION 'document is a notice; use acknowledge_notice'; END IF;
  IF NOT public.legal_audience_matches(v_doc.audience, v_role) THEN
    RAISE EXCEPTION 'document does not apply to this account';
  END IF;

  INSERT INTO user_agreement_acceptances
    (user_id, document_id, document_version_id, source, acceptance_method, ip_address, decision, decided_at)
  VALUES (v_uid, p_document_id, p_version_id,
    CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) THEN p_source ELSE 'OTHER' END,
    CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END,
    NULLIF(current_setting('request.headers', true), ''),
    'ACCEPTED', now())
  ON CONFLICT (user_id, document_version_id) DO UPDATE
    SET decision = 'ACCEPTED', source = excluded.source, acceptance_method = excluded.acceptance_method,
        ip_address = excluded.ip_address, decided_at = excluded.decided_at
    WHERE user_agreement_acceptances.decision IS DISTINCT FROM 'ACCEPTED'
  RETURNING true INTO v_result;
  v_changed := found;

  IF v_changed THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, document_id, document_version_id, content_hash,
       decision, category, source, acceptance_method, ip_address)
    VALUES (v_uid, 'DECISION', p_request_id, p_document_id, p_version_id, v_version.content_hash,
      'ACCEPTED', v_doc.category, p_source, p_acceptance_method,
      NULLIF(current_setting('request.headers', true), ''))
    ON CONFLICT (user_id, request_key, event_scope) WHERE request_key IS NOT NULL DO NOTHING;
  END IF;

  UPDATE public.legal_reacceptance_requirements
  SET status = 'COMPLETED', completed_at = now()
  WHERE user_id = v_uid AND required_version_id = p_version_id AND status = 'PENDING';
  UPDATE public.legal_update_notifications
  SET status = 'OPENED', opened_at = now()
  WHERE user_id = v_uid AND document_version_id = p_version_id
    AND channel = 'IN_APP' AND status IN ('PENDING','SENT','DELIVERED');

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'ACCEPT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version,
      'source', p_source, 'requestId', p_request_id), CURRENT_TIMESTAMP);
  RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'decision', 'ACCEPTED');
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_legal_policy(
  p_document_id uuid, p_version_id uuid,
  p_source text DEFAULT 'OTHER', p_acceptance_method text DEFAULT 'BUTTON',
  p_request_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text; v_doc record; v_version record; v_changed boolean := false;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'decision:' || p_version_id::text || ':DECLINED'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id,
      'decision', 'REJECTED', 'replayed', true);
  END IF;
  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  SELECT * INTO v_version FROM public.legal_document_versions WHERE id = p_version_id;
  IF v_version.id IS NULL OR v_version.document_id IS DISTINCT FROM p_document_id THEN
    RAISE EXCEPTION 'invalid version';
  END IF;
  IF v_version.status <> 'PUBLISHED' OR (v_version.effective_at IS NOT NULL AND v_version.effective_at > now()) THEN
    RAISE EXCEPTION 'version is not in effect';
  END IF;
  SELECT * INTO v_doc FROM public.legal_documents WHERE id = p_document_id;
  IF v_doc.id IS NULL OR NOT v_doc.is_active OR NOT v_doc.requires_acceptance THEN
    RAISE EXCEPTION 'document is not accepting agreements';
  END IF;
  IF v_doc.category = 'NOTICE' THEN RAISE EXCEPTION 'document is a notice; notices cannot be rejected'; END IF;
  IF NOT public.legal_audience_matches(v_doc.audience, v_role) THEN
    RAISE EXCEPTION 'document does not apply to this account';
  END IF;

  INSERT INTO user_agreement_acceptances
    (user_id, document_id, document_version_id, source, acceptance_method, ip_address, decision, decided_at)
  VALUES (v_uid, p_document_id, p_version_id,
    CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) THEN p_source ELSE 'OTHER' END,
    CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END,
    NULLIF(current_setting('request.headers', true), ''),
    'REJECTED', now())
  ON CONFLICT (user_id, document_version_id) DO UPDATE
    SET decision = 'REJECTED', source = excluded.source, acceptance_method = excluded.acceptance_method,
        ip_address = excluded.ip_address, decided_at = excluded.decided_at
    WHERE user_agreement_acceptances.decision IS DISTINCT FROM 'REJECTED';
  v_changed := found;

  IF v_changed THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, document_id, document_version_id, content_hash,
       decision, category, source, acceptance_method, ip_address)
    VALUES (v_uid, 'DECISION', p_request_id, p_document_id, p_version_id, v_version.content_hash,
      'DECLINED', v_doc.category, p_source, p_acceptance_method,
      NULLIF(current_setting('request.headers', true), ''))
    ON CONFLICT (user_id, request_key, event_scope) WHERE request_key IS NOT NULL DO NOTHING;
  END IF;

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'REJECT_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version,
      'source', p_source, 'requestId', p_request_id), CURRENT_TIMESTAMP);
  RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'decision', 'REJECTED');
END;
$$;

-- 9. Notice RPCs: presentation + acknowledgment (never blocking, never consent) --
CREATE OR REPLACE FUNCTION public.mark_notice_presented(p_version_id uuid, p_request_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_version record;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  SELECT vv.*, d.id AS doc_id, d.category INTO v_version
  FROM public.legal_document_versions vv
  JOIN public.legal_documents d ON d.id = vv.document_id
  WHERE vv.id = p_version_id;
  IF v_version.id IS NULL OR v_version.status <> 'PUBLISHED'
     OR (v_version.effective_at IS NOT NULL AND v_version.effective_at > now()) THEN
    RAISE EXCEPTION 'version is not in effect';
  END IF;
  IF v_version.category <> 'NOTICE' THEN RAISE EXCEPTION 'document is not a notice'; END IF;

  INSERT INTO public.user_notice_acknowledgements
    (user_id, document_id, document_version_id, first_presented_at, last_presented_at)
  VALUES (v_uid, v_version.doc_id, p_version_id, now(), now())
  ON CONFLICT (user_id, document_version_id) DO UPDATE SET last_presented_at = now();

  INSERT INTO public.user_legal_history
    (user_id, record_type, request_key, document_id, document_version_id, content_hash,
     decision, category, source, acceptance_method)
  VALUES (v_uid, 'DECISION', p_request_id, v_version.doc_id, p_version_id, v_version.content_hash,
    'PRESENTED', 'NOTICE', 'OTHER', 'LINK')
  ON CONFLICT (user_id, document_version_id) WHERE record_type = 'DECISION' AND decision = 'PRESENTED'
  DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'versionId', p_version_id, 'presented', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.acknowledge_notice(
  p_document_id uuid, p_version_id uuid,
  p_source text DEFAULT 'OTHER', p_acceptance_method text DEFAULT 'BUTTON',
  p_request_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text; v_doc record; v_version record;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
      AND event_scope = 'decision:' || p_version_id::text || ':ACKNOWLEDGED'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id,
      'decision', 'ACKNOWLEDGED', 'replayed', true);
  END IF;
  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  SELECT * INTO v_version FROM public.legal_document_versions WHERE id = p_version_id;
  IF v_version.id IS NULL OR v_version.document_id IS DISTINCT FROM p_document_id THEN
    RAISE EXCEPTION 'invalid version';
  END IF;
  IF v_version.status <> 'PUBLISHED' OR (v_version.effective_at IS NOT NULL AND v_version.effective_at > now()) THEN
    RAISE EXCEPTION 'version is not in effect';
  END IF;
  SELECT * INTO v_doc FROM public.legal_documents WHERE id = p_document_id;
  IF v_doc.id IS NULL OR NOT v_doc.is_active OR NOT v_doc.requires_acceptance THEN
    RAISE EXCEPTION 'document is not accepting agreements';
  END IF;
  IF v_doc.category <> 'NOTICE' THEN RAISE EXCEPTION 'document is not a notice'; END IF;
  IF NOT public.legal_audience_matches(v_doc.audience, v_role) THEN
    RAISE EXCEPTION 'document does not apply to this account';
  END IF;

  INSERT INTO public.user_notice_acknowledgements
    (user_id, document_id, document_version_id, first_presented_at, last_presented_at, acknowledged_at, ack_source, ack_method)
  VALUES (v_uid, p_document_id, p_version_id, now(), now(), now(),
    CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER']) THEN p_source ELSE 'OTHER' END,
    CASE WHEN p_acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER']) THEN p_acceptance_method ELSE 'BUTTON' END)
  ON CONFLICT (user_id, document_version_id) DO UPDATE
    SET acknowledged_at = now(), last_presented_at = now(),
        ack_source = EXCLUDED.ack_source, ack_method = EXCLUDED.ack_method;

  INSERT INTO public.user_legal_history
    (user_id, record_type, request_key, document_id, document_version_id, content_hash,
     decision, category, source, acceptance_method)
  VALUES (v_uid, 'DECISION', p_request_id, p_document_id, p_version_id, v_version.content_hash,
    'ACKNOWLEDGED', 'NOTICE', p_source, p_acceptance_method)
  ON CONFLICT (user_id, request_key, event_scope) WHERE request_key IS NOT NULL DO NOTHING;

  UPDATE public.legal_reacceptance_requirements
  SET status = 'COMPLETED', completed_at = now()
  WHERE user_id = v_uid AND required_version_id = p_version_id AND status = 'PENDING';
  UPDATE public.legal_update_notifications
  SET status = 'OPENED', opened_at = now()
  WHERE user_id = v_uid AND document_version_id = p_version_id
    AND channel = 'IN_APP' AND status IN ('PENDING','SENT','DELIVERED');

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'ACKNOWLEDGE_LEGAL', 'legal_document_versions', p_version_id::text,
    jsonb_build_object('documentId', p_document_id, 'slug', v_doc.slug, 'version', v_version.version,
      'source', p_source, 'requestId', p_request_id), CURRENT_TIMESTAMP);
  RETURN jsonb_build_object('ok', true, 'documentId', p_document_id, 'versionId', p_version_id, 'decision', 'ACKNOWLEDGED');
END;
$$;

-- 10. get_my_legal_status: additive keys; notices never blocking ------------------
CREATE OR REPLACE FUNCTION public.get_my_legal_status()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text;
  v_docs jsonb;
  v_reqs jsonb;
  v_notifs jsonb;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RETURN NULL; END IF;
  SELECT role INTO v_role FROM "User" WHERE id = v_uid;
  IF v_role IS NULL THEN RETURN NULL; END IF;

  SELECT coalesce(jsonb_agg(q.doc ORDER BY q.order_by), '[]'::jsonb)
  INTO v_docs
  FROM (
    SELECT jsonb_build_object(
      'documentId', d.id,
      'slug', d.slug,
      'title', d.title,
      'documentType', d.document_type,
      'category', d.category,
      'audience', d.audience,
      'isRequired', d.is_required,
      'requiresAcceptance', d.requires_acceptance,
      'defaultReacceptanceBehavior', d.default_reacceptance_behavior,
      'latestVersionId', v.id,
      'latestVersion', v.version,
      'latestSeverity', v.change_severity,
      'effectiveAt', v.effective_at,
      'noticeStatus', CASE
        WHEN d.category <> 'NOTICE' OR v.id IS NULL THEN NULL
        WHEN EXISTS (SELECT 1 FROM public.user_notice_acknowledgements na
                     WHERE na.user_id = v_uid AND na.document_version_id = v.id AND na.acknowledged_at IS NOT NULL)
          THEN 'ACKNOWLEDGED'
        WHEN EXISTS (SELECT 1 FROM public.user_notice_acknowledgements na
                     WHERE na.user_id = v_uid AND na.document_version_id = v.id)
          THEN 'PRESENTED'
        ELSE 'UNSEEN'
      END,
      'status', CASE
        WHEN NOT coalesce(public.legal_audience_matches(d.audience, v_role), false) THEN 'NOT_APPLICABLE'
        WHEN v.id IS NULL THEN 'NOT_ACCEPTED'
        WHEN d.category = 'NOTICE' THEN
          CASE
            WHEN EXISTS (SELECT 1 FROM public.user_notice_acknowledgements na
                         WHERE na.user_id = v_uid AND na.document_version_id = v.id AND na.acknowledged_at IS NOT NULL)
              THEN 'CURRENT'
            WHEN EXISTS (SELECT 1 FROM public.user_notice_acknowledgements na
                         WHERE na.user_id = v_uid AND na.document_version_id = v.id)
              THEN 'PRESENTED'
            ELSE 'NOT_ACCEPTED'
          END
        WHEN EXISTS (SELECT 1 FROM public.user_agreement_acceptances a
                     WHERE a.user_id = v_uid AND a.document_version_id = v.id AND a.decision = 'ACCEPTED')
          THEN 'CURRENT'
        WHEN EXISTS (SELECT 1 FROM public.legal_reacceptance_requirements r
                     WHERE r.user_id = v_uid AND r.required_version_id = v.id AND r.status = 'PENDING')
          THEN 'REACCEPTANCE_REQUIRED'
        WHEN EXISTS (SELECT 1 FROM public.user_agreement_acceptances a
                     WHERE a.user_id = v_uid AND a.document_version_id = v.id AND a.decision = 'REJECTED')
          THEN 'REJECTED'
        ELSE 'NOT_ACCEPTED'
      END,
      'actionRequired', CASE
        WHEN d.category = 'NOTICE' THEN false
        WHEN NOT coalesce(public.legal_audience_matches(d.audience, v_role), false) THEN false
        WHEN v.id IS NULL THEN d.is_required
        ELSE NOT EXISTS (SELECT 1 FROM public.user_agreement_acceptances a
                         WHERE a.user_id = v_uid AND a.document_version_id = v.id AND a.decision = 'ACCEPTED')
          AND d.is_required
      END
    ) doc,
    row_number() OVER (ORDER BY d.slug) AS order_by
    FROM public.legal_documents d
    LEFT JOIN LATERAL (
      SELECT vv.id, vv.version, vv.change_severity, vv.effective_at
      FROM public.legal_document_versions vv
      WHERE vv.document_id = d.id
        AND vv.status = 'PUBLISHED'
        AND (vv.effective_at IS NULL OR vv.effective_at <= now())
      ORDER BY vv.major_version DESC, vv.minor_version DESC LIMIT 1
    ) v ON true
    WHERE d.is_active = true AND d.requires_acceptance = true
  ) q;

  SELECT coalesce(jsonb_agg(q.r ORDER BY q.created_at), '[]'::jsonb)
  INTO v_reqs
  FROM (
    SELECT jsonb_build_object(
      'id', req.id, 'versionId', req.required_version_id,
      'documentId', d.id, 'slug', d.slug, 'title', d.title,
      'category', d.category,
      'version', vv.version, 'changeSeverity', vv.change_severity,
      'status', req.status, 'createdAt', req.created_at
    ) r, req.created_at
    FROM public.legal_reacceptance_requirements req
    JOIN public.legal_document_versions vv ON vv.id = req.required_version_id
    JOIN public.legal_documents d ON d.id = vv.document_id
    WHERE req.user_id = v_uid AND req.status = 'PENDING'
      AND vv.status = 'PUBLISHED'
      AND (vv.effective_at IS NULL OR vv.effective_at <= now())
      AND EXISTS (
        SELECT 1 FROM public.user_agreement_acceptances pa
        JOIN public.legal_document_versions pv ON pv.id = pa.document_version_id
        WHERE pa.user_id = v_uid AND pv.document_id = d.id AND pa.decision = 'ACCEPTED'
      )
    ORDER BY req.created_at
  ) q;

  SELECT coalesce(jsonb_agg(q.n ORDER BY q.created_at), '[]'::jsonb)
  INTO v_notifs
  FROM (
    SELECT jsonb_build_object(
      'id', n.id, 'versionId', n.document_version_id,
      'documentId', d.id, 'slug', d.slug, 'title', d.title,
      'channel', n.channel, 'status', n.status, 'createdAt', n.created_at
    ) n, n.created_at
    FROM public.legal_update_notifications n
    JOIN public.legal_document_versions vv ON vv.id = n.document_version_id
    JOIN public.legal_documents d ON d.id = vv.document_id
    WHERE n.user_id = v_uid AND n.channel = 'IN_APP' AND n.status IN ('PENDING','SENT','DELIVERED')
      AND vv.status = 'PUBLISHED'
      AND (vv.effective_at IS NULL OR vv.effective_at <= now())
      AND EXISTS (
        SELECT 1 FROM public.user_agreement_acceptances pa
        JOIN public.legal_document_versions pv ON pv.id = pa.document_version_id
        WHERE pa.user_id = v_uid AND pv.document_id = d.id
      )
    ORDER BY n.created_at
  ) q;

  RETURN jsonb_build_object(
    'documents', v_docs,
    'pendingRequirements', v_reqs,
    'pendingNotifications', v_notifs,
    'hasBlockingReacceptance', coalesce((
      SELECT EXISTS (
        SELECT 1 FROM public.legal_reacceptance_requirements req
        JOIN public.legal_document_versions vv ON vv.id = req.required_version_id
        JOIN public.legal_documents d ON d.id = vv.document_id
        WHERE req.user_id = v_uid AND req.status = 'PENDING'
          AND d.default_reacceptance_behavior = 'BLOCK'
          AND d.category <> 'NOTICE'
          AND vv.status = 'PUBLISHED'
          AND (vv.effective_at IS NULL OR vv.effective_at <= now())
      )
    ), false),
    'hasDeclinedRequiredContract', coalesce((
      SELECT EXISTS (
        SELECT 1 FROM public.legal_documents d
        JOIN LATERAL (
          SELECT vv.id FROM public.legal_document_versions vv
          WHERE vv.document_id = d.id
            AND vv.status = 'PUBLISHED'
            AND (vv.effective_at IS NULL OR vv.effective_at <= now())
          ORDER BY vv.major_version DESC, vv.minor_version DESC LIMIT 1
        ) v ON true
        WHERE d.is_active = true
          AND d.requires_acceptance = true
          AND d.is_required = true
          AND d.category <> 'NOTICE'
          AND public.legal_audience_matches(d.audience, v_role)
          AND EXISTS (
            SELECT 1 FROM public.user_agreement_acceptances a
            WHERE a.user_id = v_uid AND a.document_version_id = v.id AND a.decision = 'REJECTED'
          )
          AND NOT EXISTS (
            SELECT 1 FROM public.user_agreement_acceptances a2
            WHERE a2.user_id = v_uid AND a2.document_version_id = v.id AND a2.decision = 'ACCEPTED'
          )
      )
    ), false)
  );
END;
$$;

-- 11. History + service requirements RPCs ----------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_legal_history(p_limit int DEFAULT 50, p_offset int DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RETURN NULL; END IF;
  SELECT coalesce(jsonb_agg(q.h ORDER BY q.created_at DESC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'id', h.id, 'type', lower(h.record_type),
      'requestKey', h.request_key,
      'documentId', h.document_id, 'documentVersionId', h.document_version_id,
      'slug', d.slug, 'title', d.title, 'version', vv.version,
      'category', h.category,
      'decision', h.decision,
      'purpose', h.purpose, 'status', h.status,
      'policyVersionId', h.policy_version_id,
      'source', h.source, 'acceptanceMethod', h.acceptance_method,
      'createdAt', h.created_at
    ) h, h.created_at
    FROM public.user_legal_history h
    LEFT JOIN public.legal_documents d ON d.id = h.document_id
    LEFT JOIN public.legal_document_versions vv ON vv.id = h.document_version_id
    WHERE h.user_id = v_uid
    ORDER BY h.created_at DESC
    LIMIT greatest(least(p_limit, 200), 1) OFFSET greatest(p_offset, 0)
  ) q;
  RETURN jsonb_build_object('history', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_service_legal_requirements(p_service text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_role text;
  v_docs jsonb;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_service IS NULL OR p_service NOT IN ('SUBSCRIPTION','BRAND_ONBOARDING','CREATOR_ONBOARDING') THEN
    RAISE EXCEPTION 'invalid service';
  END IF;
  SELECT role INTO v_role FROM "User" WHERE id = v_uid;

  SELECT coalesce(jsonb_agg(q.doc ORDER BY q.slug), '[]'::jsonb)
  INTO v_docs
  FROM (
    SELECT jsonb_build_object(
      'documentId', d.id, 'slug', d.slug, 'title', d.title,
      'category', d.category, 'latestVersionId', v.id,
      'latestVersion', v.version, 'status',
        CASE
          WHEN NOT coalesce(public.legal_audience_matches(d.audience, v_role), false) THEN 'NOT_APPLICABLE'
          WHEN d.category = 'NOTICE' THEN
            CASE WHEN EXISTS (SELECT 1 FROM public.user_notice_acknowledgements na
                              WHERE na.user_id = v_uid AND na.document_version_id = v.id
                                AND na.acknowledged_at IS NOT NULL)
              THEN 'CURRENT' ELSE 'NOT_ACCEPTED' END
          WHEN EXISTS (SELECT 1 FROM public.user_agreement_acceptances a
                       WHERE a.user_id = v_uid AND a.document_version_id = v.id AND a.decision = 'ACCEPTED')
            THEN 'CURRENT'
          ELSE 'NOT_ACCEPTED'
        END
    ) doc, d.slug
    FROM public.legal_documents d
    JOIN public.service_legal_enforcement e
      ON e.document_id = d.id AND e.service = p_service AND e.enabled
    LEFT JOIN LATERAL (
      SELECT vv.id, vv.version FROM public.legal_document_versions vv
      WHERE vv.document_id = d.id
        AND vv.status = 'PUBLISHED'
        AND (vv.effective_at IS NULL OR vv.effective_at <= now())
      ORDER BY vv.major_version DESC, vv.minor_version DESC LIMIT 1
    ) v ON true
    WHERE d.is_active = true AND d.requires_acceptance = true
      AND v.id IS NOT NULL
  ) q;

  RETURN v_docs;
END;
$$;

-- 12. Grants ---------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.grant_consent(text, uuid, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.grant_consent(text, uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.withdraw_consent(text, uuid, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.withdraw_consent(text, uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.deny_consent(text, uuid, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.deny_consent(text, uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.mark_notice_presented(uuid, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_notice_presented(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.acknowledge_notice(uuid, uuid, text, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.acknowledge_notice(uuid, uuid, text, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_my_legal_history(int, int) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_legal_history(int, int) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_service_legal_requirements(text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_service_legal_requirements(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.accept_legal_version(uuid, uuid, text, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_legal_version(uuid, uuid, text, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.reject_legal_policy(uuid, uuid, text, text, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.reject_legal_policy(uuid, uuid, text, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_my_legal_status() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_legal_status() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.current_cookie_policy_version() FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_cookie_policy_version() TO service_role;
