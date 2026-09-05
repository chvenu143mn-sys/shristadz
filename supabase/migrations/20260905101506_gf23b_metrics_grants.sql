-- 20260905101506_gf23b_metrics_grants.sql
-- GF-23b: the metrics/cleanup invokers are SECURITY DEFINER with no explicit
-- per-role ACLs, so this project's pg_default_acl (explicit anon+authenticated
-- EXECUTE on new public-schema functions — REVOKE FROM PUBLIC is a no-op here)
-- leaves them callable by clients. Deny anon/authenticated by name; the pg_cron
-- jobs run as the DB owner and are unaffected.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: re-grant execute on each function to the roles as needed.

revoke all on function public.snapshot_metrics() from anon, authenticated;
revoke all on function public.check_scaling_thresholds() from anon, authenticated;
revoke all on function public.invoke_edge_bunny_cleanup() from anon, authenticated;
