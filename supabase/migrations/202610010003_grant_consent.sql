-- 202610010003 — grant_consent RPC + two-way consent guard
--
-- The original invariant treated consent as one-way (GRANTED -> WITHDRAWN only).
-- The analytics consent banner and the settings toggles need both directions:
-- consent must be as easy to give as to withdraw, and re-granting after a
-- withdrawal is a legitimate, explicit user action. The guard is therefore
-- relaxed to exactly the two legal transitions — every other status change
-- still raises.

CREATE OR REPLACE FUNCTION public.legal_consent_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'GRANTED' AND NEW.status = 'WITHDRAWN' THEN
      NEW.withdrawn_at := coalesce(NEW.withdrawn_at, now());
    ELSIF OLD.status = 'WITHDRAWN' AND NEW.status = 'GRANTED' THEN
      NEW.granted_at := now();
      NEW.withdrawn_at := NULL;
    ELSE
      RAISE EXCEPTION 'consent may only transition between GRANTED and WITHDRAWN';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Authenticated: grant or re-grant a consent. Idempotent; mirrors withdraw_consent.
CREATE OR REPLACE FUNCTION public.grant_consent(p_purpose text)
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
  IF p_purpose IS NULL OR p_purpose NOT IN (
    'PERSONALIZED_RECOMMENDATIONS','MARKETING_EMAIL','MARKETING_SMS','MARKETING_PUSH',
    'ANALYTICS','OPTIONAL_TRACKING','OTHER'
  ) THEN
    RAISE EXCEPTION 'invalid consent purpose';
  END IF;

  INSERT INTO user_consents (user_id, purpose, status, granted_at, withdrawn_at)
  VALUES (v_uid, p_purpose, 'GRANTED', now(), NULL)
  ON CONFLICT (user_id, purpose) DO UPDATE
    SET status = 'GRANTED', granted_at = now(), withdrawn_at = NULL
    WHERE user_consents.status = 'WITHDRAWN';

  INSERT INTO "AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
  VALUES (gen_random_uuid()::text, v_uid, 'GRANT_CONSENT', 'user_consents', p_purpose, NULL, CURRENT_TIMESTAMP);

  RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'GRANTED');
END;
$$;

REVOKE ALL ON FUNCTION public.grant_consent(text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.grant_consent(text) TO authenticated, service_role;
