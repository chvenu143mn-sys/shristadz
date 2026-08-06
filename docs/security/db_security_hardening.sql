-- ============================================================================
-- Migration: db_security_hardening (version 20260806184022) - informational
-- copy of the SQL applied to the LIVE Supabase project on 2026-08-07.
--
-- Closes: (1) User RLS privilege escalation, (2) hardened update_profile RPC,
-- (3) Video moderation bypass, (4) admin_audit_log, (5) set_admin_by_token.
--
-- NOTE: this migration's column-level REVOKEs were NO-OPs on columns without
-- a pre-existing per-column ACL (User.passwordHash, User.isAdmin, and every
-- Video column) because privileges fall through to the table-level grant.
-- Migration db_security_hardening_fix_column_grants (20260806184229) fixes
-- that deterministically via table-level REVOKE + column-level re-GRANT and
-- represents the final, verified state. Both are required.
--
-- App-verified column usage (kept writable for authenticated):
--   /api/me PATCH  -> User.username, name, bio, image
--   session.ts     -> User INSERT (id, email, username, name, image) backfill
--   All other User/Video writes go through SECURITY DEFINER RPCs/triggers or
--   the admin app's service-role client (unaffected by these revokes).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1) User: revoke UPDATE on privileged/derived columns from authenticated.
--    UPDATE stays only on username, name, bio, image (app-written).
--    INSERT stays on id, email, username, name, image (session.ts backfill;
--    users_insert_own pins id = auth.uid(), so email can only be set on the
--    caller's own row at first-insert time, never updated afterwards).
-- ---------------------------------------------------------------------------
REVOKE UPDATE (email, "passwordHash", role, "isVerified", "isAdmin", "followerCount", "followingCount", "likeCount", "videoCount", "createdAt", "updatedAt") ON public."User" FROM authenticated;
REVOKE INSERT ("passwordHash", role, "isVerified", "isAdmin", "followerCount", "followingCount", "likeCount", "videoCount", "createdAt", "updatedAt") ON public."User" FROM authenticated;

-- ---------------------------------------------------------------------------
-- 2) update_profile: security-definer RPC writing ONLY the caller's safe
--    columns (username, bio, image). No email/passwordHash/role/isAdmin.
--    Input caps: username <= 30 (matches User_username_check), bio <= 300
--    (User_bio_check widened below), avatar <= 500.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_profile(p_username text, p_bio text, p_avatar text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_row public."User";
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_username IS NOT NULL AND (length(p_username) < 1 OR length(p_username) > 30 OR p_username !~ '^[a-z0-9_]+$') THEN
    RAISE EXCEPTION 'Invalid username';
  END IF;
  IF p_bio IS NOT NULL AND length(p_bio) > 300 THEN
    RAISE EXCEPTION 'Bio too long';
  END IF;
  IF p_avatar IS NOT NULL AND length(p_avatar) > 500 THEN
    RAISE EXCEPTION 'Avatar too long';
  END IF;

  UPDATE public."User"
     SET "username"  = coalesce(p_username, "username"),
         "bio"       = coalesce(p_bio, "bio"),
         "image"     = coalesce(p_avatar, "image"),
         "updatedAt" = now()
   WHERE "id" = v_uid;

  SELECT "id", "username", "name", "bio", "image", "isVerified", "updatedAt"
    INTO v_row
    FROM public."User"
   WHERE "id" = v_uid;

  IF v_row."id" IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  RETURN jsonb_build_object(
    'id', v_row."id",
    'username', v_row."username",
    'name', v_row."name",
    'bio', v_row."bio",
    'image', v_row."image",
    'isVerified', v_row."isVerified",
    'updatedAt', v_row."updatedAt"
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.update_profile(text, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3) Video: revoke UPDATE on moderation/counter columns from authenticated.
--    publish_video (SECURITY DEFINER) is the only path that inserts videos,
--    always with status='PENDING'; only the admin app (service-role) or an
--    SECURITY DEFINER function can ever set PUBLISHED.
--    videos_insert_own now forces status='PENDING' on any direct insert.
--    NOTE: the on_video_view_increment AFTER INSERT trigger updates
--    viewCount as the invoking user, so direct authenticated inserts now
--    fail entirely (permission denied) - only publish_video can create rows.
-- ---------------------------------------------------------------------------
REVOKE UPDATE (status, "isFeatured", "rejectionReason", "viewCount", "likeCount", "commentCount", "saveCount", "shareCount") ON public."Video" FROM authenticated;

DROP POLICY IF EXISTS "videos_insert_own" ON public."Video";
CREATE POLICY "videos_insert_own" ON public."Video"
  FOR INSERT TO authenticated
  WITH CHECK (("creatorId" = (auth.uid())::text) AND (status = 'PENDING'::text));

-- ---------------------------------------------------------------------------
-- 4) admin_audit_log: immutable audit trail (apps/admin/src/lib/audit.ts
--    already writes here via the service-role client).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid,
  action text NOT NULL,
  resource_type text,
  resource_id text,
  before jsonb,
  after jsonb,
  ip text,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_audit_log FROM anon;
REVOKE ALL ON public.admin_audit_log FROM authenticated;
GRANT SELECT, INSERT ON public.admin_audit_log TO service_role;

CREATE POLICY "admin_audit_log_select_service_role" ON public.admin_audit_log
  FOR SELECT TO service_role USING (true);
CREATE POLICY "admin_audit_log_insert_service_role" ON public.admin_audit_log
  FOR INSERT TO service_role WITH CHECK (true);

-- ---------------------------------------------------------------------------
-- 5) set_admin_by_token: one-shot elevation gated by a SHA-256-hashed token.
--    Operator inserts the hash locally:
--      INSERT INTO admin_elevation_token (token_hash)
--      VALUES (encode(sha256('<TOKEN>'::bytea), 'hex'));
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_elevation_token (
  token_hash text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_elevation_token ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_elevation_token FROM anon;
REVOKE ALL ON public.admin_elevation_token FROM authenticated;
GRANT SELECT, INSERT ON public.admin_elevation_token TO service_role;

CREATE OR REPLACE FUNCTION public.set_admin_by_token(p_email text, p_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_email text;
BEGIN
  IF p_email IS NULL OR p_token IS NULL THEN
    RETURN false;
  END IF;

  v_email := lower(btrim(p_email));

  IF NOT EXISTS (SELECT 1 FROM public."User" WHERE lower("email") = v_email) THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.admin_elevation_token
    WHERE token_hash = encode(sha256(p_token::bytea), 'hex')
  ) THEN
    RETURN false;
  END IF;

  UPDATE public."User"
     SET "isAdmin" = true,
         role      = 'ADMIN',
         "updatedAt" = now()
   WHERE lower("email") = v_email;

  RETURN true;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.set_admin_by_token(text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6) Widen User.bio check 150 -> 300 so update_profile's documented 300 cap
--    is honored (the app still slices to 150 at /api/me, so no app change).
-- ---------------------------------------------------------------------------
ALTER TABLE public."User" DROP CONSTRAINT IF EXISTS "User_bio_check";
ALTER TABLE public."User" ADD CONSTRAINT "User_bio_check" CHECK (bio IS NULL OR length(bio) <= 300);
