# Legal Document / Consent Architecture v2 Implementation Plan (rev 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden Getnayi's legal/consent system into category-aware, append-only-audited decisions (contracts, notices, optional consent, transactional agreements) without breaking existing live flows.

**Architecture:** Additive DB layer (category column, content hash, explicit DENIED consent, one user-facing ledger table, one service-enforcement config table, new RPCs with idempotency keys), then update the app lib/API/UI surfaces. Current-state tables stay the fast query surface; `user_legal_history` is the single immutable, user-readable ledger, written inside the same transaction as each state change (no triggers for events). Privacy Policy is a NOTICE: presented and acknowledged, but never blocking and never treated as consent. Transactional enforcement is server-only and driven by an explicit, admin-managed config table.

**Tech Stack:** Supabase Postgres (hand-authored SQL migrations), Next.js 15 App Router (main app), Next.js 16 (admin app), TypeScript, Vitest + happy-dom, Playwright e2e. Expo app at `apps/mobile` exists but is out of scope for UI changes (see Review Focus + Task 13).

**Spec:** `docs/superpowers/specs/2026-10-06-consent-preferences-design.md` + audit/proposal in conversation (2026-11-09) + 10 correction items from plan review (rev 2).

## Global Constraints

- **Migrations are hand-applied via the Supabase SQL editor.** Never ORM-style sync. The migration file is written by hand; commit and SQL apply are separate steps. **Production migration is NEVER applied without explicit human approval** (stop-and-ask gate).
- **Both types files are byte-identical copies**: `src/types/database.types.ts` and `apps/admin/src/types/database.types.ts` in the same commit (lib-fork drift gate). Admin app does not mirror `src/lib/legal.ts`.
- **Backward compatibility is mandatory:** `get_my_legal_status` only gains keys; existing status strings keep meaning; `grant_consent`/`withdraw_consent` and all changed RPCs gain optional trailing params only; existing callers keep working; no historical rows are touched; nothing is auto-accepted; no fabricated history/backfill.
- **Security posture is never weakened:** SECURITY DEFINER RPCs derive identity from `auth.uid()` (user) or validated `p_actor_id` (admin); enum allowlists; RLS read-own on new tables; explicit `REVOKE UPDATE, DELETE` on ledger/config tables from anon/authenticated; append-only guards.
- **Verify gates before sign-off:** `npm run typecheck`, `npm run lint`, `npm run verify:css`, `npm run verify:illustrations`, `npm run verify:tokens`, `npm run verify:crons`, `npm run verify:lib-fork`, `npm test`, `npm run test:visual` (ZERO baseline updates unless intentional redesign with inspected PNGs committed together), and `npm run build` in the temp copy for structural changes.
- **Reviews:** (a) independent database/security review of Task 1 migration by a fresh subagent BEFORE migration approval; (b) whole-branch review by a fresh reviewer before release. Both gates are stops — nothing ships or applies until they pass and the human approves.
- **No comments in code unless asked.** Keep naming/style consistent with the codebase.

## Review Focus

- **A user who never decided anything** is never treated as withdrawn/denied; DENIED appears only after an explicit action.
- **A rejected required contract** keeps the accept-wall; a rejected optional policy stops being asked; **notices never block app access** (presented/acknowledged, not required).
- **Acknowledgment ≠ consent ≠ app access.** Privacy notice acknowledgment writes no contract acceptance and no consent record, and never gates the app.
- **Superseded / not-yet-effective versions** never surface in requirements, notifications, or service gates.
- **Transactional enforcement is server-only and config-gated**: no config row (or disabled) ⇒ no enforcement; enabled but unpublished ⇒ no enforcement; enabling requires an admin action + audit record.
- **No event on no-op upserts; idempotency keys dedupe retries; events are immutable; state+event write atomically in one transaction.**
- **Direct-API bypass attempts** (REST INSERT/UPDATE/DELETE on ledger/config tables) are denied at RLS/privilege level and guarded.
- **Cross-user isolation**: history/notice/consent reads are strict read-own; no user-id parameter is ever accepted from the client.
- **The Expo app (`apps/mobile`) is a notification-focused client today**: it has no legal/consent UI. This project changes no mobile files; mobile typecheck/unit tests must stay green; RPC signatures stay compatible for a future mobile consent surface.

---

### Task 1: Database migration — schema, RPCs, config, gates

**Files:**
- Create: `supabase/migrations/202611090005_legal_consent_v2.sql` (hand-applied; see Step 8 for the approval gate)
- Test: fresh-DB replay + production-like copy verification (Step 9), plus SQL smoke queries (Step 7)

**Interfaces:**
- Produces:
  - `legal_documents.category` (`CONTRACT|NOTICE|OPTIONAL_CONSENT|TRANSACTIONAL`) — backfilled from `document_type`. (No `applies_to_service` column; service scope lives only in `service_legal_enforcement` — single source of config truth.)
  - `legal_document_versions.content_hash` (core `sha256(convert_to(content,'UTF8'))`).
  - `user_consents.denied_at`, `user_consents.policy_version_id`; status CHECK extended to `GRANTED|WITHDRAWN|DENIED`; `legal_consent_guard` allows exactly `GRANTED ⇄ WITHDRAWN`, `GRANTED ⇄ DENIED`.
  - `user_legal_history` — single ledger table (below).
  - `service_legal_enforcement` — explicit enforcement config (below).
  - RPCs: `grant_consent(text, uuid, text)`, `withdraw_consent(text, uuid, text)`, `deny_consent(text, uuid, text)`, `acknowledge_notice(uuid, uuid, text, text, text)`, `mark_notice_presented(uuid, text)`, `get_my_legal_history(int, int)`, `get_service_legal_requirements(text)`, `current_cookie_policy_version()`, and re-created `get_my_legal_status()` (additive keys; notices non-blocking).

- [ ] **Step 1: Write the migration file**

```sql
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
  ON public.user_legal_history (user_id, request_key) WHERE request_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS user_legal_history_presented_uniq
  ON public.user_legal_history (user_id, document_version_id)
  WHERE record_type = 'DECISION' AND decision = 'PRESENTED';
CREATE INDEX IF NOT EXISTS user_legal_history_user_created_idx
  ON public.user_legal_history (user_id, created_at DESC);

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
  IF NEW.enabled AND NOT EXISTS (
    SELECT 1 FROM public.legal_document_versions vv
    WHERE vv.document_id = NEW.document_id
      AND vv.status = 'PUBLISHED'
      AND (vv.effective_at IS NULL OR vv.effective_at <= now())
  ) THEN
    RAISE EXCEPTION 'cannot enable enforcement: document has no published effective version';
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
  v_already boolean;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_purpose IS NULL OR p_purpose NOT IN (
    'PERSONALIZED_RECOMMENDATIONS','MARKETING_EMAIL','MARKETING_SMS','MARKETING_PUSH',
    'ANALYTICS','OPTIONAL_TRACKING','OTHER'
  ) THEN RAISE EXCEPTION 'invalid consent purpose'; END IF;

  -- Idempotency: same request key already recorded => replay, return success.
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
  ) THEN
    RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'GRANTED', 'replayed', true);
  END IF;

  INSERT INTO user_consents (user_id, purpose, status, granted_at, withdrawn_at, denied_at, policy_version_id)
  VALUES (v_uid, p_purpose, 'GRANTED', now(), NULL, NULL, v_policy)
  ON CONFLICT (user_id, purpose) DO UPDATE
    SET status = 'GRANTED', granted_at = now(), withdrawn_at = NULL, denied_at = NULL,
        policy_version_id = coalesce(EXCLUDED.policy_version_id, user_consents.policy_version_id)
    WHERE user_consents.status IN ('WITHDRAWN','DENIED');

  -- Ledger write in the same transaction. If the state row was already
  -- GRANTED (no-op), still NOT recorded here: only a real transition into
  -- GRANTED produces history. Replays are deduped by request_key above.
  IF p_request_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
  ) THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, purpose, status, policy_version_id, source, acceptance_method)
    VALUES (v_uid, 'CONSENT', p_request_id, p_purpose, 'GRANTED', v_policy, 'API', 'BUTTON')
    ON CONFLICT (user_id, request_key) WHERE request_key IS NOT NULL DO NOTHING;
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
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN RAISE EXCEPTION 'unauthenticated'; END IF;
  IF p_purpose IS NULL OR p_purpose NOT IN (
    'PERSONALIZED_RECOMMENDATIONS','MARKETING_EMAIL','MARKETING_SMS','MARKETING_PUSH',
    'ANALYTICS','OPTIONAL_TRACKING','OTHER'
  ) THEN RAISE EXCEPTION 'invalid consent purpose'; END IF;
  IF p_request_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_legal_history
    WHERE user_id = v_uid AND request_key = p_request_id
  ) THEN
    RETURN jsonb_build_object('ok', true, 'purpose', p_purpose, 'status', 'DENIED', 'replayed', true);
  END IF;

  INSERT INTO user_consents (user_id, purpose, status, granted_at, withdrawn_at, denied_at, policy_version_id)
  VALUES (v_uid, p_purpose, 'DENIED', NULL, NULL, now(), v_policy)
  ON CONFLICT (user_id, purpose) DO UPDATE
    SET status = 'DENIED', denied_at = now(), granted_at = NULL, withdrawn_at = NULL,
        policy_version_id = coalesce(EXCLUDED.policy_version_id, user_consents.policy_version_id)
    WHERE user_consents.status IN ('GRANTED','WITHDRAWN','DENIED');

  INSERT INTO public.user_legal_history
    (user_id, record_type, request_key, purpose, status, policy_version_id, source, acceptance_method)
  VALUES (v_uid, 'CONSENT', p_request_id, p_purpose, 'DENIED', v_policy, 'API', 'BUTTON')
  ON CONFLICT (user_id, request_key) WHERE request_key IS NOT NULL DO NOTHING;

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

  IF v_changed OR p_request_id IS NOT NULL THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, document_id, document_version_id, content_hash,
       decision, category, source, acceptance_method, ip_address)
    VALUES (v_uid, 'DECISION', p_request_id, p_document_id, p_version_id, v_version.content_hash,
      'ACCEPTED', v_doc.category, p_source, p_acceptance_method, NULL)
    ON CONFLICT (user_id, request_key) WHERE request_key IS NOT NULL DO NOTHING;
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

  IF v_changed OR p_request_id IS NOT NULL THEN
    INSERT INTO public.user_legal_history
      (user_id, record_type, request_key, document_id, document_version_id, content_hash,
       decision, category, source, acceptance_method)
    VALUES (v_uid, 'DECISION', p_request_id, p_document_id, p_version_id, v_version.content_hash,
      'DECLINED', v_doc.category, p_source, p_acceptance_method)
    ON CONFLICT (user_id, request_key) WHERE request_key IS NOT NULL DO NOTHING;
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
  ON CONFLICT (user_id, request_key) WHERE request_key IS NOT NULL DO NOTHING;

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
GRANT EXECUTE ON FUNCTION public.grant_consent(text, uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.withdraw_consent(text, uuid, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.withdraw_consent(text, uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.deny_consent(text, uuid, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.deny_consent(text, uuid, text) TO authenticated, service_role;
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
```

- [ ] **Step 2: Independent database/security review (GATE)**
Dispatch a fresh `subagent` (security-audit focused) to review the migration file above against: RLS/policy correctness, privilege revokes, append-only guards, idempotency/race behavior, absence of SQL injection/role confusion, service-enforcement guard, and backward compatibility of changed RPC signatures. Fix any findings in the file. **No SQL is applied anywhere until this review passes AND the human approves.**

- [ ] **Step 3: Apply to a FRESH local database**
Using the local Supabase stack (`supabase db reset` or a local Postgres): replay every existing migration in order, then apply the new file. Verify success with no errors.

- [ ] **Step 4: Apply to a PRODUCTION-LIKE copy**
Create a staging schema that is a schema-only copy of production (`pg_dump --schema-only`) plus an anonymized sample of legal/consent/audit rows (no real PII), apply the new migration on top, and run the smoke queries below.

- [ ] **Step 5: Smoke queries (read-only)**
```sql
SELECT slug, category FROM legal_documents ORDER BY slug;
SELECT count(*) FROM user_legal_history;              -- 0 (no backfill)
SELECT count(*) FROM service_legal_enforcement;       -- 0 (nothing enabled)
-- guard: illegal consent transition raises
UPDATE user_consents SET status = 'WITHDRAWN' WHERE status = 'DENIED' AND user_id = '00000000-0000-0000-0000-000000000000';
-- should raise 'consent may only transition...' (DENIED → WITHDRAWN is not legal;
-- GRANTED ⇄ WITHDRAWN, GRANTED ⇄ DENIED, WITHDRAWN → DENIED are the legal transitions)
-- present/ack smoke on a published notice version (dev DB only):
-- SELECT public.acknowledge_notice('<doc_id>', '<published_ver_id>', 'SETTINGS', 'BUTTON', 'smoke-1');
-- verify ledger row exists with decision ACKNOWLEDGED and no acceptance row created:
-- SELECT count(*) FROM user_agreement_acceptances WHERE document_version_id = '<published_ver_id>' AND user_id = <you>;
```

- [ ] **Step 6: Commit the migration file**
```bash
git add supabase/migrations/202611090005_legal_consent_v2.sql
git commit -m "feat(legal): consent v2 migration - categories, ledger, DENIED, notices, service enforcement config"
```
- [ ] **Step 7: PRODUCTION APPLY — STOP AND ASK**
Do not touch production. Present the reviewed migration + fresh/prod-like verification results to the human and request explicit approval before any production DB change. This is a hard stop.

### Task 2: Sync both database types files

**Files:**
- Modify: `src/types/database.types.ts` and `apps/admin/src/types/database.types.ts` (byte-identical)
- Test: `npm run typecheck` (root) + `cd apps/admin && npm run typecheck` + `npm run verify:lib-fork`

**Interfaces:**
- Produces: types consumed by Tasks 3–11 (`legal_documents.category`, `legal_document_versions.content_hash`, `user_consents.denied_at/policy_version_id`, tables `user_legal_history`, `service_legal_enforcement`, updated function signatures with `p_request_id`, `get_service_legal_requirements`, `get_my_legal_history`).

- [ ] **Step 1: Add/update table shapes** (match existing style)
- `legal_documents.Row/Insert/Update`: add `category: string`.
- `legal_document_versions.Row/Insert/Update`: add `content_hash: string | null`.
- `user_consents.Row/Insert/Update`: add `denied_at: string | null`, `policy_version_id: string | null`.
- New `user_legal_history` (Row with `id: number`, `user_id`, `record_type`, `request_key: string | null`, `document_id`, `document_version_id`, `content_hash`, `decision`, `category`, `purpose`, `status`, `policy_version_id`, `source`, `acceptance_method`, `ip_address`, `user_agent`, `created_at`; `Insert` same minus `id`; `Update: never`).
- New `service_legal_enforcement` (Row/Insert/Update with `service`, `document_id`, `enabled`, `created_by`, `created_at`, `updated_by`, `updated_at`).

- [ ] **Step 2: Update function signatures**
```ts
grant_consent: { Args: { p_purpose: string; p_policy_version_id?: string | null; p_request_id?: string | null }; Returns: Json };
withdraw_consent: { Args: { p_purpose: string; p_policy_version_id?: string | null; p_request_id?: string | null }; Returns: Json };
deny_consent: { Args: { p_purpose: string; p_policy_version_id?: string | null; p_request_id?: string | null }; Returns: Json };
accept_legal_version: { Args: { p_document_id: string; p_version_id: string; p_source?: string; p_acceptance_method?: string; p_request_id?: string | null }; Returns: Json };
reject_legal_policy: { Args: { p_document_id: string; p_version_id: string; p_source?: string; p_acceptance_method?: string; p_request_id?: string | null }; Returns: Json };
acknowledge_notice: { Args: { p_document_id: string; p_version_id: string; p_source?: string; p_acceptance_method?: string; p_request_id?: string | null }; Returns: Json };
mark_notice_presented: { Args: { p_version_id: string; p_request_id?: string | null }; Returns: Json };
get_my_legal_history: { Args: { p_limit?: number; p_offset?: number }; Returns: Json };
get_service_legal_requirements: { Args: { p_service: string }; Returns: Json };
```

- [ ] **Step 3: Copy byte-identical to admin types + verify + commit**
```bash
npm run typecheck
cd apps/admin && npm run typecheck
cd ../.. && npm run verify:lib-fork
git add src/types/database.types.ts apps/admin/src/types/database.types.ts
git commit -m "feat(legal): sync database types for consent v2 (rev 2)"
```

### Task 3: Main app legal lib (`src/lib/legal.ts`)

**Files:**
- Modify: `src/lib/legal.ts`
- Test: `npm test` + typecheck

**Interfaces:**
- Consumes: Task 2 types.
- Produces:
```ts
export type LegalDocumentCategory = "CONTRACT" | "NOTICE" | "OPTIONAL_CONSENT" | "TRANSACTIONAL";
export type NoticeStatus = "UNSEEN" | "PRESENTED" | "ACKNOWLEDGED" | null;
// LegalStatusDocument gains: category: LegalDocumentCategory; effectiveAt: string | null;
//   noticeStatus: NoticeStatus; actionRequired: boolean;
export type LegalHistoryEvent = { id: number; type: "decision" | "consent"; requestKey: string | null;
  documentId?: string | null; documentVersionId?: string | null; slug?: string | null; title?: string | null;
  version?: string | null; category?: LegalDocumentCategory | null; decision?: string | null;
  purpose?: string | null; status?: string | null; policyVersionId?: string | null;
  source?: string | null; acceptanceMethod?: string | null; createdAt: string; };
export type ServiceLegalRequirement = { documentId: string; slug: string; title: string;
  category: LegalDocumentCategory; latestVersionId: string; latestVersion: string; status: LegalDocumentStatus; };
// all RPC wrappers gain an optional requestId param:
export async function acceptLegalVersion(supabase, input: { documentId; versionId; source; acceptanceMethod; requestId?: string }): Promise<{ ok: boolean }>;
export async function rejectLegalPolicy(..., requestId?: string): Promise<{ ok: boolean }>;
export async function acknowledgeNotice(..., requestId?: string): Promise<{ ok: boolean }>;
export async function markNoticePresented(supabase, versionId: string, requestId?: string): Promise<{ ok: boolean }>;
export async function grantConsent(supabase, purpose: string, requestId?: string): Promise<{ ok: boolean }>;
export async function withdrawConsent(supabase, purpose: string, requestId?: string): Promise<{ ok: boolean }>;
export async function denyConsent(supabase, purpose: string, requestId?: string): Promise<{ ok: boolean }>;
export async function getMyLegalHistory(supabase, opts?: { limit?: number; offset?: number }): Promise<{ history: LegalHistoryEvent[] }>;
export async function getServiceLegalRequirements(supabase, service: "SUBSCRIPTION" | "BRAND_ONBOARDING" | "CREATOR_ONBOARDING"): Promise<ServiceLegalRequirement[]>;
export function newRequestId(): string; // crypto.randomUUID()
```

- [ ] **Step 1: Write types + functions**
Implement the exact signatures above; each RPC caller passes `p_request_id: input.requestId ?? null`.
`newRequestId` uses `crypto.randomUUID()` (available in modern browsers/Node).

- [ ] **Step 2: Verify + commit**
```bash
npm run typecheck
npm test
git add src/lib/legal.ts
git commit -m "feat(legal): request-id aware lib for accepts, notices, consent, history, service requirements"
```

### Task 4: API routes — notice, history, consent requestId/deny

**Files:**
- Create: `src/app/api/legal/notice/route.ts`
- Create: `src/app/api/legal/history/route.ts`
- Modify: `src/app/api/legal/accept/route.ts`, `src/app/api/legal/reject/route.ts`, `src/app/api/legal/consent/route.ts`
- Test: `src/app/api/legal/notice/route.test.ts`, `src/app/api/legal/history/route.test.ts`, `src/app/api/legal/accept/route.test.ts` (extend), `src/app/api/legal/consent/route.test.ts` (create)

**Interfaces:**
- Consumes: Task 3.
- Produces:
  - `POST /api/legal/notice` body `{documentId, versionId, source, acceptanceMethod, requestId?}` → 200 `{ok:true, decision:"ACKNOWLEDGED"}`; guard responses 409/403 (incl. `"document is a notice; use acknowledge_notice"` → 409 `DOCUMENT_IS_A_NOTICE`); 401/400/429.
  - `GET /api/legal/history?limit=&offset=` → `{history: [...]}`.
  - `/api/legal/accept` + `/api/legal/reject` accept optional `requestId` (validated: optional string ≤ 64 chars, else 400) and forward it.
  - `/api/legal/consent` accepts `action: "grant" | "withdraw" | "deny"` and optional `requestId`.

- [ ] **Step 1: notice route** (mirror accept route; use `acknowledgeNotice`; add `DOCUMENT_IS_A_NOTICE` to `LEGAL_GUARD_RESPONSES`; validate `requestId` if present).
- [ ] **Step 2: history route** (shape per plan Task 4 previously; `{history}` payload).
- [ ] **Step 3: accept/reject routes** — add requestId pass-through.
- [ ] **Step 4: consent route** — deny + requestId.
- [ ] **Step 5: route tests** for all of the above (mock `rpc`; assert `p_request_id` forwarded; deny maps to `deny_consent`).
- [ ] **Step 6: verify + commit** (`npm test`, typecheck, commit).

### Task 5: Consent provider — DENIED mapping

**Files:**
- Modify: `src/providers/consent-provider.tsx`
- Test: `src/providers/consent-provider.race.test.tsx` (extend)

**Interfaces:**
- Produces: server `status = "DENIED"` merges to local `declined`.

- [ ] **Step 1:** in `consentSync`, treat `"DENIED"` same as `"WITHDRAWN"` → serverState `declined`.
- [ ] **Step 2:** extend race test (server DENIED row → local declined).
- [ ] **Step 3:** verify + commit.

### Task 6: consent-gate + PreferencesDialog — notices non-blocking, deny-only-optional

**Files:**
- Modify: `src/features/legal/consent-gate.ts`, `src/features/legal/PreferencesDialog.tsx`
- Test: `src/features/legal/consent-gate.test.ts`, `src/features/legal/PreferencesDialog.test.tsx`

**Interfaces:**
- Consumes: Tasks 3/4.
- Produces:
```ts
export type PendingDoc = { documentId: string; slug: string; title: string; latestVersionId: string;
  category?: LegalDocumentCategory; rejected?: boolean; };
// partitionLegalDocs returns:
// { blockingContracts: PendingDoc[]; notices: PendingDoc[]; optional: PendingDoc[];
//   accepted: AcceptedDoc[]; rejected: RejectedDoc[]; }
export function canSavePreferences(blockingContracts: readonly PendingDoc[], tickedIds: ReadonlySet<string>): boolean;
// notices never contribute to blocking; they render in an informational,
// dismissible "Please review" section with an Acknowledge button.
```

- [ ] **Step 1: consent-gate.ts**
- `partitionLegalDocs`: required contracts → `blockingContracts` (keep `rejected` flag); required notices → `notices` (never blocking); optional unchanged. `canSavePreferences` only checks contracts.
- `shouldShowPreferences`: blockingCount = blockingContracts.length (notices excluded).
- [ ] **Step 2: PreferencesDialog.tsx**
- Render notices under "Please review" (not "Policies to accept") with per-notice Acknowledge button → `POST /api/legal/notice`; dismissible without acknowledgment (`canDismiss` depends only on blockingContracts).
- **Reject All** (rev 2): touches ONLY optional consent purposes actually presented:
```ts
const rejectAll = () => {
  if (!analyticsEnabled) { applyOutcome(true, []); return; } // no consent UI was presented
  const actions = CONSENT_PURPOSES.map((purpose) => ({
    purpose,
    action: states[purpose] === "granted" ? "withdraw" as const
           : states[purpose] === "unknown" ? "deny" as const
           : null,
  })).filter((a): a is { purpose: ConsentPurpose; action: "withdraw" | "deny" } => a.action !== null);
  const localOk = decide(false);
  const persist = () =>
    Promise.all(actions.map((a) =>
      fetch("/api/legal/consent", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: a.purpose, action: a.action, requestId: newRequestId() }) })));
  if (blockingContracts.length > 0) {
    if (!localOk) void persist().then((rs) => setNotice(rs.every((r) => r.ok) ? "B" : "C"));
    return; // wall stays
  }
  void persist().then((rs) => { if (rs.every((r) => r.ok)) setDismissed(true); else setNotice("C"); });
};
```
- Reject All NEVER calls `/api/legal/reject` and never touches notices/contracts documents.
- Add fallback strings `consent.notice.review_title`, `consent.notice.ack_label` (`"I have read and acknowledge"`), `consent.notice.ack_action`.
- [ ] **Step 3: update unit tests** (partition shape; notice non-blocking; reject-all sends deny only for unknown, withdraw for granted, nothing when analytics disabled; no doc-reject calls).
- [ ] **Step 4: verify + commit**.

### Task 7: PolicyUpdateManager — notices prompt, never block

**Files:**
- Modify: `src/features/legal/PolicyUpdateManager.tsx`
- Test: `src/features/legal/PolicyUpdateManager.test.tsx`

**Interfaces:**
- Produces: queue items carry `category`; NOTICE items route to `/api/legal/notice` (with requestId) and are dismissible regardless of `blocking`; `blocking` only when a contract reacceptance with BLOCK behavior is pending.

- [ ] **Step 1:** add `category` to `QueueItem` from `pendingRequirements[].category`.
- [ ] **Step 2:** `handleAccept` branch endpoint by category; `blocking` from `hasBlockingReacceptance` (server already excludes notices).
- [ ] **Step 3:** tests + verify + commit.

### Task 8: Signup acceptances — contracts accept, notices ack, non-blocking

**Files:**
- Modify: `src/features/legal/signup-acceptances.ts`
- Test: `src/features/legal/signup-acceptances.test.ts`

**Interfaces:**
- Produces: signup checkbox records Terms (contract → `/api/legal/accept`) and Privacy (notice → `/api/legal/notice`), both with requestId; no doc becomes harder to fulfill (notices aren't required).

- [ ] **Step 1:** rewrite using `partitionLegalDocs`: from `blockingContracts` accept slugs in `SIGNUP_ACCEPTANCE_SLUGS`; from `notices` ack slugs in `SIGNUP_ACCEPTANCE_SLUGS` (only `privacy-policy` matches). Both best-effort with requestId per call.
- [ ] **Step 2:** tests + verify + commit.

### Task 9: Settings — decision history page

**Files:**
- Create: `src/app/(main)/settings/legal/history/page.tsx`, `HistoryClient.tsx`
- Modify: `src/app/(main)/settings/legal/page.tsx`
- Test: typecheck + `npm run test:visual` (ZERO baseline updates)

**Interfaces:**
- Produces: `/settings/legal/history` rendering `{history}` grouped by type with labels (Accepted/Declined/Presented/Acknowledged/Granted/Withdrawn/Denied), date, version, source; link from `/settings/legal`.

- [ ] **Steps 1–4:** client, page, link, verify + commit (same as earlier plan, updated to `{history}` payload).

### Task 10: Server-side service enforcement (config-gated)

**Files:**
- Modify: `src/app/api/billing/checkout/route.ts`, `src/app/api/brand/application/route.ts`, `src/app/api/creator/application/route.ts`
- Test: extend each route test

**Interfaces:**
- Consumes: Task 3 `getServiceLegalRequirements`.
- Produces: `409` `{ error: { code: "LEGAL_REQUIREMENT_PENDING", message, documents } }` when enforcement config exists, is enabled, and a published applicable requirement is unmet. Client UI is informational only — the server is the enforcement point.

- [ ] **Step 1:** checkout POST: after `requireAuth()`, `const pending = (await getServiceLegalRequirements(supabase, "SUBSCRIPTION")).filter(d => d.status === "NOT_ACCEPTED");` if any → 409 (documents included).
- [ ] **Step 2:** brand application POST → `"BRAND_ONBOARDING"`.
- [ ] **Step 3:** creator application POST → `"CREATOR_ONBOARDING"`.
- [ ] **Step 4:** tests: (a) no config row → mock `rpc` returns `[]` → flow proceeds; (b) enabled + published + unmet → 409; (c) enabled + published + accepted → proceeds. Commit.

### Task 11: Admin — service enforcement config UI + legal category fields

**Files:**
- Modify: `apps/admin/src/app/(panel)/legal/page.tsx`, `apps/admin/src/app/(panel)/legal/[id]/page.tsx`, `apps/admin/src/app/api/legal/[id]/route.ts`
- Create: `apps/admin/src/app/(panel)/legal/enforcement/page.tsx` (+ API `apps/admin/src/app/api/legal/enforcement/route.ts` and `.../[id]/route.ts` if needed)
- Test: admin typecheck/lint; `npm run verify:lib-fork`

**Interfaces:**
- Produces:
  - `legal_documents` create form + detail: `category` select; PATCH accepts `category`.
  - Enforcement management: list services; choose applicable documents; toggle `enabled`; every write goes through admin RPC/service-role client, calls `logAdminAction` (action `UPDATE_SERVICE_LEGAL_ENFORCEMENT`), and the DB guard rejects enabling without a published effective version.

- [ ] **Step 1:** admin PATCH `[id]` accepts `category`; GET select includes category.
- [ ] **Step 2:** create form + row badge + detail line.
- [ ] **Step 3:** enforcement page + API (read config; upsert rows; no row = disabled).
- [ ] **Step 4:** verify + commit.

### Task 12: Hardening test matrix

**Files:**
- Modify: `tests/e2e/consent.spec.ts`
- Create: `tests/e2e/legal-history.spec.ts`
- Create: `src/lib/legal-hardening.test.ts` (unit-level RPC contract tests via mocked `rpc`)
- Modify: route tests from earlier tasks where needed

**Interfaces:**
- Produces: coverage for the review-focus hazards.

- [ ] **Step 1: Retry/idempotency** — same `requestId` twice through `/api/legal/consent` (grant) → both 200; history contains exactly ONE GRANTED event (mock `rpc` asserts second call returns `replayed:true`).
- [ ] **Step 2: Concurrency** — `Promise.all` of two accepts of the same version with different requestIds → exactly one decision event; state settled (mock + pure-gate test).
- [ ] **Step 3: Stale-version** — accept superseded/not-effective version → guard 409/`VERSION_NOT_IN_EFFECT`; no history row recorded.
- [ ] **Step 4: Cross-user isolation** — `/api/legal/history` returns only own rows; RPC takes no user-id param (assert contract); RLS read-own enforced in a direct REST SELECT test (user B sees 0 rows for user A).
- [ ] **Step 5: Direct-API bypass** — authenticated client attempts REST INSERT/UPDATE/DELETE on `user_legal_history` and `service_legal_enforcement` → all denied (403/RLS), including UPDATE/DELETE attempts (append-only guard for service-role path).
- [ ] **Step 6: Migration compatibility** — fresh DB replay (all migrations incl. new) + production-like copy (Task 1 Step 4); legacy 2-arg `grant_consent(text)` call still works (old signature honored via defaults); existing rows untouched; `get_my_legal_status` old keys unchanged.
- [ ] **Step 7: Notice non-blocking** — pending notice never yields `actionRequired:true`; dialog dismissible; acknowledgment writes no acceptance row.
- [ ] **Step 8: Service gate** — disabled/missing config → no gating; enabled+published+unmet → 409; accepted → proceeds (covered by Task 10 tests; assert at route level).
- [ ] **Step 9: Full verify suite**
```bash
npm run typecheck && npm run lint
npm run verify:css && npm run verify:illustrations && npm run verify:tokens && npm run verify:crons && npm run verify:lib-fork
npm test
npm run test:visual        # ZERO baseline updates
# structural build in temp copy:
cd C:\Users\venug\AppData\Local\Temp\opencode\buildcheck && npm run build
cd apps/mobile && npm run typecheck && npm test   # mobile untouched but must stay green
```
- [ ] **Step 10: commit tests**.

### Task 13: Whole-branch review + release gate

**Files:**
- Review: entire branch diff vs `origin/main`

**Interfaces:**
- Produces: release-ready branch, or fix list.

- [ ] **Step 1: independent whole-branch review** — dispatch a fresh subagent (most capable model) to review the full diff against the spec + corrections; collect findings; fix.
- [ ] **Step 2: present verification report** — fresh-DB + production-like-copy results, test matrix results, review dispositions.
- [ ] **Step 3: STOP — request release approval.** Do not deploy, do not apply anything to production, do not create deployment commits, until the human approves release and separately approves the production migration apply (Task 1 Step 7).

---

## Self-Review (rev 2)

**Spec coverage:** contracts (Tasks 1/6), notices presented/acknowledged non-blocking (Tasks 1/6/7/8), optional consent grant/deny/withdraw (Tasks 1/4/5/6), transactional enforcement server-side config-gated (Tasks 1/10/11), settings history (Task 9), DPDP child gate untouched (existing), cookie preferences unchanged (existing).
**Correction coverage:**
1. No-op upserts → no event (only real transitions write; see `accept_legal_version`/`withdraw_consent` `found`/`v_updated` guards); idempotency keys (`request_key` + replay short-circuit + `ON CONFLICT DO NOTHING`); immutable events (guard + REVOKE UPDATE/DELETE); atomic state/event writes (single RPC transaction). ✅
2. Reject All only touches optional consent purposes actually presented and undecided/granted; never rejects docs. ✅
3. Privacy notice presentation/acknowledgment/consent separated; notices never block (`actionRequired=false`, `hasBlockingReacceptance` excludes notices); acknowledgment writes no acceptance row and no consent. ✅
4. Enforcement exists only in server route handlers (checkout/brand/creator). ✅
5. `service_legal_enforcement` explicit config; missing/disabled = no enforcement; guard requires published effective version before enabling; admin-only writes + audit. ✅
6. AuditLog inspected (`action/entity/entityId/metadata/userId` JSON operational log, not user-queryable, no typing/idempotency); kept unchanged; `user_legal_history` is the single complementary user-facing ledger; consent tables reused for authoritative timestamps; no duplicate tables. ✅
7. Event/config tables: RLS read-own, REVOKE UPDATE/DELETE from anon/authenticated, append-only trigger, tested (Task 12 Step 5). ✅
8. Retry/concurrency/stale-version/cross-user/migration-compat/direct-API-bypass tests added (Task 12). ✅
9. Fresh DB + production-like copy verification (Task 1 Steps 3–4). ✅
10. Expo app resolved: `apps/mobile` exists (Expo 56, RN 0.85) but is a notification-focused client with no consent/legal UI; no mobile files changed; mobile typecheck/unit tests must stay green; RPC signatures stay compatible for a future mobile surface; device builds blocked on external Firebase/APNs/device (documented in `apps/mobile/README.md`). ✅
**Backward compatibility:** all RPC changes append optional params; status strings unchanged; no backfill; no auto-accept; RLS unchanged for existing tables; production untouched.
**Gates:** independent DB/security review before migration approval (Task 1 Step 2); whole-branch review before release (Task 13); explicit human approval required for production migration (Task 1 Step 7) and release.
