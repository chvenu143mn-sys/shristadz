-- 202611140001 — Privacy/consent updates (hand-applied via SQL editor).
-- 1. User.saveWatchHistory (default on) — the watch-history control for
--    Settings → Privacy. Off stops SAVING new history; existing rows stay
--    until the user clears them (separate control).
-- 2. record_events_batch v4: the 'progress' branch respects saveWatchHistory.
--    Same contract as v3 (2026-09-28-0009): one heartbeat credits at most 15s,
--    viewer rows upsert on (video_id, viewer_id). The pref check only gates the
--    watch_progress write; interaction_events 'progress' rows still land (the
--    product-analytics stack is separate from the user-facing watch history).
-- 3. clear_watch_history() — owner-scoped, audited deletion of the user's
--    watch_progress rows (DPDP right to erasure for this data class).
-- 4. get/update_my_privacy gain saveWatchHistory.
-- 5. accept/reject legal RPC source allowlists gain 'CHECKOUT' (inline
--    commercial-terms acceptance on the billing checkout).

-- 1. User.saveWatchHistory -----------------------------------------------------
ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS "saveWatchHistory" boolean NOT NULL DEFAULT true;

-- 2. record_events_batch v4 (watch-history-gated + minor/anonymous-aware progress)
-- Same contract as v3 (2026-09-28-0009): one heartbeat credits at most 15s,
-- viewer rows upsert on (video_id, viewer_id). Additions since v3:
--   - The watch_progress write is skipped when the viewer disabled watch history
--     OR is a minor (DPDP §9 — behavioral monitoring of children is
--     prohibited; accounts under 18 never accumulate watch history).
--   - interaction_events 'progress' rows are stored WITHOUT viewer_id when the
--     viewer has not granted analytics consent or is a minor — strictly
--     anonymous aggregate telemetry (analytics consumers coalesce NULL viewer_id
--     to 'anon' already).
CREATE OR REPLACE FUNCTION public.record_events_batch(p_events jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text;
  v_count integer := 0;
  ev jsonb;
  v_type text;
  v_video text;
  v_product text;
  v_target text;
  v_ref text;
  v_pct integer;
  v_sec integer;
  v_meta jsonb;
  v_save_history boolean;
  v_is_minor boolean;
  v_analytics_granted boolean;
BEGIN
  IF p_events IS NULL OR jsonb_typeof(p_events) <> 'array' THEN
    RETURN 0;
  END IF;

  BEGIN
    v_uid := auth.uid()::text;
  EXCEPTION WHEN others THEN
    v_uid := NULL;
  END;

  -- Read once per batch (NULL for guests → the save path is skipped below).
  IF v_uid IS NOT NULL THEN
    SELECT u."saveWatchHistory",
           CASE WHEN u."birthDate" IS NOT NULL AND age(u."birthDate") < interval '18 years'
                THEN true ELSE false END,
           EXISTS (
             SELECT 1 FROM public.user_consents c
             WHERE c.user_id = v_uid AND c.purpose = 'ANALYTICS' AND c.status = 'GRANTED'
           )
    INTO v_save_history, v_is_minor, v_analytics_granted
    FROM public."User" u WHERE u.id = v_uid;
  END IF;

  FOR ev IN SELECT * FROM jsonb_array_elements(p_events) LOOP
    v_type := nullif(ev->>'type', '');
    IF v_type IS NULL OR v_type NOT IN (
      'view','like','save','share','comment','follow','product_open','store_click',
      'referral_visit','progress','profile_visit','product_impression','coupon_copy'
    ) THEN
      CONTINUE;
    END IF;

    v_video := nullif(ev->>'videoId', '');
    v_product := nullif(ev->>'productLinkId', '');
    v_target := nullif(ev->>'targetId', '');
    v_ref := nullif(ev->>'refCode', '');

    IF v_type = 'progress' THEN
      v_pct := coalesce((ev->'meta'->>'pct')::integer, 0);
      v_pct := greatest(0, least(100, v_pct));
      v_sec := CASE WHEN (ev->'meta'->>'sec') ~ '^[0-9]+$'
                    THEN (ev->'meta'->>'sec')::integer ELSE 0 END;
      v_sec := greatest(0, least(15, v_sec));
      IF v_video IS NOT NULL AND v_uid IS NOT NULL THEN
        -- User watch history is a preference, not an analytics need: when the
        -- viewer turned it off, or is a minor (DPDP §9), progress no longer
        -- accumulates. The interaction_events row still records the view
        -- (product analytics), so a "stop saving" choice never blinds the
        -- platform's aggregate metrics to the watch itself.
        IF v_save_history IS NOT FALSE AND NOT coalesce(v_is_minor, false) THEN
          INSERT INTO public.watch_progress (video_id, viewer_id, pct, updated_at, seconds_watched)
          VALUES (v_video, v_uid, v_pct, now(), v_sec)
          ON CONFLICT (video_id, viewer_id)
          DO UPDATE SET pct = greatest(public.watch_progress.pct, excluded.pct),
                        seconds_watched = public.watch_progress.seconds_watched + excluded.seconds_watched,
                        updated_at = now();
        END IF;
        v_meta := jsonb_strip_nulls(jsonb_build_object(
          'pct', v_pct,
          'sec', v_sec,
          'dur', CASE WHEN (ev->'meta'->>'dur') ~ '^[0-9]+$'
                      THEN (ev->'meta'->>'dur')::integer END
        ));
        -- Anonymous aggregate telemetry: without analytics consent (or for
        -- minors), the progress row carries no viewer id.
        INSERT INTO public.interaction_events (viewer_id, event_type, video_id, meta)
        VALUES (
          CASE WHEN v_analytics_granted AND NOT coalesce(v_is_minor, false) THEN v_uid ELSE NULL END,
          'progress', v_video, v_meta);
        v_count := v_count + 1;
      END IF;
      CONTINUE;
    END IF;

    INSERT INTO public.interaction_events
      (viewer_id, event_type, video_id, product_link_id, target_id, ref_code, meta)
    VALUES
      (v_uid, v_type, v_video, v_product, v_target, v_ref, coalesce(ev->'meta', '{}'::jsonb));
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_events_batch(jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.record_events_batch(jsonb) TO anon, authenticated, service_role;

-- 3. clear_watch_history --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.clear_watch_history()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_deleted int;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  DELETE FROM public.watch_progress WHERE viewer_id = v_uid;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted > 0 THEN
    INSERT INTO public."AuditLog" (id, "userId", action, entity, "entityId", metadata, "createdAt")
    VALUES (gen_random_uuid()::text, v_uid, 'CLEAR_WATCH_HISTORY', 'watch_progress', v_uid,
      jsonb_build_object('deleted', v_deleted), CURRENT_TIMESTAMP);
  END IF;

  RETURN jsonb_build_object('ok', true, 'deleted', v_deleted);
END;
$function$;

REVOKE ALL ON FUNCTION public.clear_watch_history() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_watch_history() TO authenticated, service_role;

-- 4. get/update_my_privacy + saveWatchHistory ----------------------------------
CREATE OR REPLACE FUNCTION public.get_my_privacy()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT jsonb_build_object(
    'isPrivateAccount', u."isPrivateAccount",
    'videoVisibility', u."videoVisibility",
    'showActivityStatus', u."showActivityStatus",
    'showLikedVideos', u."showLikedVideos",
    'allowComments', u."allowComments",
    'saveWatchHistory', CASE WHEN u."birthDate" IS NOT NULL AND age(u."birthDate") < interval '18 years'
                             THEN false ELSE u."saveWatchHistory" END,
    'updatedAt', u."updatedAt"
  ) INTO v_out
  FROM public."User" u WHERE u."id" = v_uid;
  RETURN coalesce(v_out, '{}'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_my_privacy(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_is_minor boolean;
  v_out jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  -- DPDP §9: minors never get watch history, no matter what the client sends.
  -- Legacy accounts without a birth date are treated as adults (app-wide
  -- convention, matching isMinorAccount).
  SELECT u."birthDate" IS NOT NULL AND age(u."birthDate") < interval '18 years'
  INTO v_is_minor
  FROM public."User" u WHERE u."id" = v_uid;

  UPDATE public."User" u SET
    "isPrivateAccount" = CASE WHEN jsonb_typeof(coalesce(p->'isPrivateAccount','null'::jsonb)) = 'boolean'
                              THEN (p->>'isPrivateAccount')::boolean ELSE u."isPrivateAccount" END,
    "videoVisibility"  = CASE WHEN p->>'videoVisibility' IN ('everyone','followers','only_me')
                              THEN p->>'videoVisibility' ELSE u."videoVisibility" END,
    "showActivityStatus" = CASE WHEN jsonb_typeof(coalesce(p->'showActivityStatus','null'::jsonb)) = 'boolean'
                              THEN (p->>'showActivityStatus')::boolean ELSE u."showActivityStatus" END,
    "showLikedVideos"  = CASE WHEN jsonb_typeof(coalesce(p->'showLikedVideos','null'::jsonb)) = 'boolean'
                              THEN (p->>'showLikedVideos')::boolean ELSE u."showLikedVideos" END,
    "allowComments"    = CASE WHEN jsonb_typeof(coalesce(p->'allowComments','null'::jsonb)) = 'boolean'
                              THEN (p->>'allowComments')::boolean ELSE u."allowComments" END,
    "saveWatchHistory" = CASE WHEN v_is_minor THEN false
                              WHEN jsonb_typeof(coalesce(p->'saveWatchHistory','null'::jsonb)) = 'boolean'
                              THEN (p->>'saveWatchHistory')::boolean ELSE u."saveWatchHistory" END,
    "updatedAt" = now() AT TIME ZONE 'utc'
  WHERE u."id" = v_uid
  RETURNING jsonb_build_object(
    'isPrivateAccount', u."isPrivateAccount",
    'videoVisibility', u."videoVisibility",
    'showActivityStatus', u."showActivityStatus",
    'showLikedVideos', u."showLikedVideos",
    'allowComments', u."allowComments",
    'saveWatchHistory', u."saveWatchHistory",
    'updatedAt', u."updatedAt"
  ) INTO v_out;

  RETURN coalesce(v_out, '{}'::jsonb);
END;
$function$;

-- 5. Legal RPC source allowlists: add CHECKOUT --------------------------------
-- accept_legal_version (same body as 202611090005, allowlist extended).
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
    CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','CHECKOUT','OTHER']) THEN p_source ELSE 'OTHER' END,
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
    CASE WHEN p_source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','CHECKOUT','OTHER']) THEN p_source ELSE 'OTHER' END,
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
