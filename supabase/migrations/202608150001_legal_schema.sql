-- Getnayi legal/policy system — Phase 2: schema + triggers.
-- NOT Prisma-modeled; never accept `prisma db push` drop proposals for these tables.

-- 0. User: add service-role-only admin_role column (granular admin levels).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS admin_role text;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'User_admin_role_check' AND conrelid = '"User"'::regclass
  ) THEN
    ALTER TABLE "User" ADD CONSTRAINT User_admin_role_check
      CHECK (admin_role IS NULL OR admin_role = ANY (ARRAY['SUPER_ADMIN','ADMIN','LEGAL_EDITOR','CONTENT_ADMIN','MODERATOR']));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.protect_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.admin_role IS DISTINCT FROM OLD.admin_role AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'admin_role is protected';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_user_admin_role_protect ON "User";
CREATE TRIGGER tr_user_admin_role_protect
  BEFORE UPDATE ON "User"
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_admin_role();

-- 1. legal_documents — a single legal document (many versions over time).
CREATE TABLE IF NOT EXISTS public.legal_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (length(slug) >= 1 AND length(slug) <= 100 AND slug ~ '^[a-z0-9-]+$'),
  title text NOT NULL CHECK (length(title) >= 1 AND length(title) <= 200),
  document_type text NOT NULL CHECK (document_type = ANY (ARRAY[
    'TERMS_OF_SERVICE','PRIVACY_POLICY','COMMUNITY_GUIDELINES','CONTENT_COPYRIGHT_POLICY',
    'GRIEVANCE_POLICY','COOKIE_TRACKING_POLICY','COMMERCIAL_CONTENT_POLICY','SUBSCRIPTION_REFUND_POLICY',
    'CREATOR_TERMS','INFLUENCER_TERMS','BRAND_SELLER_AGREEMENT','PRODUCT_LISTING_COMMERCE_POLICY'
  ])),
  audience text NOT NULL DEFAULT 'ALL_USERS' CHECK (audience = ANY (ARRAY[
    'ALL_USERS','USER','CREATOR','INFLUENCER','BRAND','SELLER','AFFILIATE'
  ])),
  description text CHECK (description IS NULL OR length(description) <= 500),
  is_required boolean NOT NULL DEFAULT true,
  requires_acceptance boolean NOT NULL DEFAULT true,
  default_reacceptance_behavior text NOT NULL DEFAULT 'PROMPT' CHECK (default_reacceptance_behavior = ANY (ARRAY['PROMPT','BLOCK'])),
  is_active boolean NOT NULL DEFAULT true,
  created_by text REFERENCES public."User"(id),
  updated_by text REFERENCES public."User"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. legal_document_versions — immutable-ish versions of a document.
CREATE TABLE IF NOT EXISTS public.legal_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.legal_documents(id) ON DELETE CASCADE,
  major_version integer NOT NULL DEFAULT 1 CHECK (major_version >= 1),
  minor_version integer NOT NULL DEFAULT 0 CHECK (minor_version >= 0),
  version text GENERATED ALWAYS AS ('v' || major_version || '.' || minor_version) STORED,
  content text NOT NULL DEFAULT '',
  change_summary text CHECK (change_summary IS NULL OR length(change_summary) <= 1000),
  change_severity text NOT NULL DEFAULT 'MINOR' CHECK (change_severity = ANY (ARRAY['MINOR','IMPORTANT','MATERIAL','CRITICAL'])),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status = ANY (ARRAY['DRAFT','IN_REVIEW','APPROVED','PUBLISHED','SUPERSEDED','ARCHIVED'])),
  requires_notification boolean NOT NULL DEFAULT true,
  requires_reacceptance boolean NOT NULL DEFAULT false,
  effective_at timestamptz,
  published_at timestamptz,
  superseded_at timestamptz,
  created_by text REFERENCES public."User"(id),
  reviewed_by text REFERENCES public."User"(id),
  reviewed_at timestamptz,
  approved_by text REFERENCES public."User"(id),
  approved_at timestamptz,
  published_by text REFERENCES public."User"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legal_document_versions_doc_major_minor_unique UNIQUE (document_id, major_version, minor_version)
);

CREATE INDEX IF NOT EXISTS legal_document_versions_doc_status_idx ON public.legal_document_versions (document_id, status);
CREATE INDEX IF NOT EXISTS legal_document_versions_status_effective_idx ON public.legal_document_versions (status, effective_at);

-- 3. user_agreement_acceptances — exact version acceptance records (immutable).
CREATE TABLE IF NOT EXISTS public.user_agreement_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.legal_documents(id) ON DELETE CASCADE,
  document_version_id uuid NOT NULL REFERENCES public.legal_document_versions(id) ON DELETE CASCADE,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'OTHER' CHECK (source = ANY (ARRAY['SIGNUP','ONBOARDING','POPUP','SETTINGS','UPLOAD','ADMIN','OTHER'])),
  acceptance_method text NOT NULL DEFAULT 'BUTTON' CHECK (acceptance_method = ANY (ARRAY['CHECKBOX','BUTTON','LINK','API','OTHER'])),
  ip_address text,
  user_agent text,
  CONSTRAINT user_agreement_acceptances_user_version_unique UNIQUE (user_id, document_version_id)
);

CREATE INDEX IF NOT EXISTS user_agreement_acceptances_user_idx ON public.user_agreement_acceptances (user_id);
CREATE INDEX IF NOT EXISTS user_agreement_acceptances_doc_idx ON public.user_agreement_acceptances (document_id);

-- 4. user_consents — privacy consents independent of agreements.
CREATE TABLE IF NOT EXISTS public.user_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose = ANY (ARRAY[
    'PERSONALIZED_RECOMMENDATIONS','MARKETING_EMAIL','MARKETING_SMS','MARKETING_PUSH',
    'ANALYTICS','OPTIONAL_TRACKING','OTHER'
  ])),
  status text NOT NULL DEFAULT 'GRANTED' CHECK (status = ANY (ARRAY['GRANTED','WITHDRAWN'])),
  granted_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_consents_user_purpose_unique UNIQUE (user_id, purpose)
);

CREATE INDEX IF NOT EXISTS user_consents_user_idx ON public.user_consents (user_id);

-- 5. user_notification_preferences — delivery channels for legal updates.
CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
  user_id text PRIMARY KEY REFERENCES public."User"(id) ON DELETE CASCADE,
  legal_updates_email boolean NOT NULL DEFAULT true,
  legal_updates_push boolean NOT NULL DEFAULT true,
  legal_updates_sms boolean NOT NULL DEFAULT false,
  product_updates_email boolean NOT NULL DEFAULT true,
  marketing_email boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. legal_update_notifications — per-user outbound records for a published version.
CREATE TABLE IF NOT EXISTS public.legal_update_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
  document_version_id uuid NOT NULL REFERENCES public.legal_document_versions(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel = ANY (ARRAY['IN_APP','EMAIL','PUSH','SMS'])),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status = ANY (ARRAY['PENDING','SENT','DELIVERED','OPENED','FAILED'])),
  sent_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legal_update_notifications_user_version_channel_unique UNIQUE (user_id, document_version_id, channel)
);

CREATE INDEX IF NOT EXISTS legal_update_notifications_user_status_idx ON public.legal_update_notifications (user_id, status);

-- 7. legal_reacceptance_requirements — outstanding re-acceptance obligations.
CREATE TABLE IF NOT EXISTS public.legal_reacceptance_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
  required_version_id uuid NOT NULL REFERENCES public.legal_document_versions(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status = ANY (ARRAY['PENDING','COMPLETED','WAIVED'])),
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT legal_reacceptance_requirements_user_version_unique UNIQUE (user_id, required_version_id)
);

CREATE INDEX IF NOT EXISTS legal_reacceptance_requirements_user_status_idx ON public.legal_reacceptance_requirements (user_id, status);

-- 8. commercial_disclosures — sponsored/affiliate disclosures attached to videos.
CREATE TABLE IF NOT EXISTS public.commercial_disclosures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id text NOT NULL REFERENCES public."Video"(id) ON DELETE CASCADE,
  creator_id text NOT NULL REFERENCES public."User"(id),
  brand_id text REFERENCES public."User"(id),
  disclosure_type text NOT NULL CHECK (disclosure_type = ANY (ARRAY[
    'PAID_PARTNERSHIP','SPONSORED','AFFILIATE','FREE_PRODUCT','PARTNERSHIP','OTHER'
  ])),
  policy_version_id uuid REFERENCES public.legal_document_versions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS commercial_disclosures_video_idx ON public.commercial_disclosures (video_id);
CREATE INDEX IF NOT EXISTS commercial_disclosures_creator_idx ON public.commercial_disclosures (creator_id);

-- Triggers: shared updated_at helper.
CREATE OR REPLACE FUNCTION public.touch_legal_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_legal_documents_updated_at ON public.legal_documents;
CREATE TRIGGER tr_legal_documents_updated_at
  BEFORE UPDATE ON public.legal_documents
  FOR EACH ROW EXECUTE FUNCTION public.touch_legal_updated_at();

DROP TRIGGER IF EXISTS tr_legal_document_versions_updated_at ON public.legal_document_versions;
CREATE TRIGGER tr_legal_document_versions_updated_at
  BEFORE UPDATE ON public.legal_document_versions
  FOR EACH ROW EXECUTE FUNCTION public.touch_legal_updated_at();

DROP TRIGGER IF EXISTS tr_user_consents_updated_at ON public.user_consents;
CREATE TRIGGER tr_user_consents_updated_at
  BEFORE UPDATE ON public.user_consents
  FOR EACH ROW EXECUTE FUNCTION public.touch_legal_updated_at();

DROP TRIGGER IF EXISTS tr_user_notification_preferences_updated_at ON public.user_notification_preferences;
CREATE TRIGGER tr_user_notification_preferences_updated_at
  BEFORE UPDATE ON public.user_notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.touch_legal_updated_at();

-- Version state machine + content freeze.
CREATE OR REPLACE FUNCTION public.legal_next_statuses(p_status text)
RETURNS text[]
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE p_status
    WHEN 'DRAFT'      THEN ARRAY['IN_REVIEW','ARCHIVED']
    WHEN 'IN_REVIEW'  THEN ARRAY['APPROVED','DRAFT','ARCHIVED']
    WHEN 'APPROVED'   THEN ARRAY['PUBLISHED','ARCHIVED']
    WHEN 'PUBLISHED'  THEN ARRAY['SUPERSEDED','ARCHIVED']
    WHEN 'SUPERSEDED' THEN ARRAY['ARCHIVED']
    WHEN 'ARCHIVED'   THEN ARRAY[]::text[]
    ELSE ARRAY[]::text[]
  END
$$;

CREATE OR REPLACE FUNCTION public.legal_version_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_allowed text[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'DRAFT' AND auth.role() <> 'service_role' THEN
      RAISE EXCEPTION 'legal version may only be deleted while DRAFT';
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.content IS DISTINCT FROM OLD.content
     AND OLD.status IN ('PUBLISHED','SUPERSEDED','ARCHIVED')
     AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'content is frozen for % versions', OLD.status;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF auth.role() <> 'service_role' THEN
      RAISE EXCEPTION 'version status may only be changed by an authorized actor';
    END IF;
    v_allowed := public.legal_next_statuses(OLD.status);
    IF NOT (NEW.status = ANY(v_allowed)) THEN
      RAISE EXCEPTION 'invalid legal version transition % -> %', OLD.status, NEW.status;
    END IF;
    IF NEW.status = 'PUBLISHED' THEN
      NEW.published_at := coalesce(NEW.published_at, now());
      NEW.effective_at := coalesce(NEW.effective_at, now());
    ELSIF NEW.status = 'SUPERSEDED' THEN
      NEW.superseded_at := coalesce(NEW.superseded_at, now());
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_legal_version_guard ON public.legal_document_versions;
CREATE TRIGGER tr_legal_version_guard
  BEFORE UPDATE OR DELETE ON public.legal_document_versions
  FOR EACH ROW EXECUTE FUNCTION public.legal_version_guard();

-- Acceptance records are immutable (service_role may delete for GDPR/cleanup).
CREATE OR REPLACE FUNCTION public.legal_acceptance_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'agreement acceptances are immutable';
  END IF;
  IF TG_OP = 'DELETE' AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'agreement acceptances may only be removed by an administrator';
  END IF;
  RETURN COALESCE(OLD, NEW);
END;
$$;

DROP TRIGGER IF EXISTS tr_legal_acceptance_guard ON public.user_agreement_acceptances;
CREATE TRIGGER tr_legal_acceptance_guard
  BEFORE UPDATE OR DELETE ON public.user_agreement_acceptances
  FOR EACH ROW EXECUTE FUNCTION public.legal_acceptance_guard();

-- Consent may only move GRANTED -> WITHDRAWN.
CREATE OR REPLACE FUNCTION public.legal_consent_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'GRANTED' AND NEW.status = 'WITHDRAWN') THEN
    RAISE EXCEPTION 'consent may only transition from GRANTED to WITHDRAWN';
  END IF;
  IF NEW.status = 'WITHDRAWN' THEN
    NEW.withdrawn_at := coalesce(NEW.withdrawn_at, now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_legal_consent_guard ON public.user_consents;
CREATE TRIGGER tr_legal_consent_guard
  BEFORE UPDATE ON public.user_consents
  FOR EACH ROW EXECUTE FUNCTION public.legal_consent_guard();
