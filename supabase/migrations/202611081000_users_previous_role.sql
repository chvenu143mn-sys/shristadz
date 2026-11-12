-- 202611081000_users_previous_role.sql
--
-- Admin users console (fix from 2026-11-08 audit): reinstate from the Users
-- page must restore the pre-suspension role instead of hard-coding USER.
--
-- Additive + idempotent: a suspended BRAND or CREATOR keeps its original role
-- in previous_role, and reinstating reads it back. Legacy rows (previous_role
-- null) fall back to the current behavior (USER), so nothing changes for them.

alter table public."User"
  add column if not exists previous_role text;
