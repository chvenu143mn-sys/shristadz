-- 202610120003_creator_100_roster_lockdown.sql
-- Security audit 2026-10-11 — SEC-011.
--
-- public.creator_100 (user_id, rank, "joinedAt") is the roster of the paid
-- creator programme. Its select policy was
--     create policy creator_100_select ... for select using (true)
-- (supabase/migrations/202608230002_catalog_earnings_growth.sql:159-160) with
-- no role restriction and no is_admin() gate, so GET /rest/v1/creator_100 with
-- the public anon key returned every member's user_id and join date. Every
-- neighbouring policy in the same file, and the companion earnings function
-- (get_creator_earnings_summary, locked down in
-- 202609160001_tier0_security_fixes.sql:89-92 for exactly this reason), gate on
-- ownership or is_admin().
--
-- Fix per the audit: drop the unconditional policy and keep only the admin one.
-- Membership is still exposed to a creator through
-- get_creator_earnings_summary's self-scoped isCreator100 boolean; no client
-- code reads the table directly (grep for creator_100 across src/ and
-- apps/admin/src/ returns 0 matches).
--
-- The table is already dropped by
-- supabase/migrations/202609200002_remove_creator_earnings.sql:151 on any
-- database where that migration ran, so every statement here is guarded on
-- to_regclass and the file is a no-op there.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

do $$
begin
  if to_regclass('public.creator_100') is not null then
    drop policy if exists creator_100_select on public.creator_100;
    revoke select on public.creator_100 from anon;
    revoke select on public.creator_100 from authenticated;
    -- creator_100_admin_all (is_admin()) stays as the only reader.
  end if;
end;
$$;

-- Rollback:
--   create policy creator_100_select on public.creator_100
--     for select using (true);
--   grant select on public.creator_100 to anon, authenticated;
--   (only if public.creator_100 still exists — it is dropped by
--    202609200002_remove_creator_earnings.sql.)