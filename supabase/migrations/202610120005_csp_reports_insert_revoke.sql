-- 202610120005_csp_reports_insert_revoke.sql
-- Security audit 2026-10-11 — SEC-013.
--
-- public.csp_reports had
--     create policy csp_reports_insert ... for insert with check (true)
-- (supabase/migrations/202608300001_csp_reports.sql:38-39) with no role
-- restriction, so POST /rest/v1/csp_reports with the public anon key wrote a
-- row straight into the table operators triage CSP violations from — bypassing
-- the collector's 30/min bucket entirely, and letting a caller land arbitrary
-- script_sample / blocked_uri text in front of an operator. The read policy on
-- the line above is `using (false)`; the insert side had no equivalent.
--
-- Fix: revoke the table-level INSERT privilege from anon/authenticated and
-- narrow the policy to service_role, the only writer
-- (src/app/api/csp-report/route.ts already builds its client with
-- SUPABASE_SERVICE_ROLE_KEY). The policy is narrowed rather than dropped so the
-- collector still works even if service_role ever lost BYPASSRLS.
--
-- No SELECT is granted anywhere: reports stay server-only.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

revoke insert on public.csp_reports from anon;
revoke insert on public.csp_reports from authenticated;
grant insert on public.csp_reports to service_role;

drop policy if exists csp_reports_insert on public.csp_reports;
create policy csp_reports_insert on public.csp_reports
  for insert to service_role with check (true);

-- Rollback:
--   grant insert on public.csp_reports to anon, authenticated;
--   drop policy if exists csp_reports_insert on public.csp_reports;
--   create policy csp_reports_insert on public.csp_reports
--     for insert with check (true);