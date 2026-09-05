-- 20260905101515_gf23b_public_revoke.sql
-- GF-23b follow-up: 20260905101506 revoked anon/authenticated BY NAME but left
-- the built-in PUBLIC pseudo-grant (=X/postgres in proacl), so anon still had
-- EXECUTE via implicit PUBLIC membership. Remove the PUBLIC grant too.
-- Verified live: ACL is now {postgres,service_role} only, anon_exec=false.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-grant as needed (do NOT re-grant anon/authenticated).

revoke all on function public.snapshot_metrics() from anon, authenticated;
revoke all on function public.check_scaling_thresholds() from anon, authenticated;
revoke all on function public.snapshot_metrics() from public;
revoke all on function public.check_scaling_thresholds() from public;
