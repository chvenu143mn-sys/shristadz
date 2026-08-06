-- ============================================================================
-- Migration: db_security_hardening_fix_column_grants (version 20260806184229)
-- informational copy of the SQL applied to the LIVE Supabase project on
-- 2026-08-07.
--
-- WHY THIS EXISTS: the column-level REVOKEs in db_security_hardening were
-- no-ops on columns that had no per-column ACL (User.passwordHash,
-- User.isAdmin, and every Video column): for those, privileges fall through
-- to the table-level grant (authenticated=awdDtm). Verified via
-- has_column_privilege() and SET ROLE authenticated executor tests.
--
-- Deterministic fix: revoke at table level, re-grant ONLY safe columns.
-- ===========================================================================

-- User: drop table-level INSERT/UPDATE, re-grant only app-written columns.
--   INSERT -> id, email, username, name, image   (src/lib/session.ts backfill)
--   UPDATE -> username, name, bio, image         (src/app/api/me/route.ts PATCH)
--   Privileged columns (passwordHash, role, isVerified, isAdmin, counters,
--   createdAt, updatedAt) now have NO INSERT/UPDATE for authenticated.
REVOKE INSERT, UPDATE ON public."User" FROM authenticated;
GRANT INSERT (id, email, username, name, image) ON public."User" TO authenticated;
GRANT UPDATE (username, name, bio, image) ON public."User" TO authenticated;

-- Video: drop table-level INSERT/UPDATE for authenticated. The only insert
-- path is publish_video (SECURITY DEFINER), which runs as the owner and is
-- unaffected. UPDATE is re-granted on editable content columns only; the
-- moderation/counter columns (status, isFeatured, rejectionReason, counts)
-- plus id/creatorId are not writable by authenticated.
-- The videos_insert_own policy (status='PENDING') stays as defense in depth.
REVOKE INSERT, UPDATE ON public."Video" FROM authenticated;
GRANT UPDATE (title, description, "videoUrl", "thumbnailUrl", duration, "contentType", "categoryId", "createdAt", "updatedAt") ON public."Video" TO authenticated;
