-- 20261005_telemetry_retention.sql
-- FIX: security_events / csp_reports / resolved webhook_events grew without
-- bound (PII retention + table growth). 90-day rolling purge for telemetry
-- only. Explicitly OUT of scope: legal/consent tables (compliance retention),
-- interaction_events + watch_progress (product analytics), audit/admin logs.
-- Only RESOLVED webhook rows are purged — unresolved claims are reconciliation
-- evidence and must survive. Runs daily via pg_cron (service_role only).
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: select cron.unschedule('telemetry-retention-90d');
-- drop function public.purge_telemetry_90d();

create or replace function public.purge_telemetry_90d()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_cutoff timestamptz := now() - interval '90 days';
  v_security int := 0;
  v_csp int := 0;
  v_webhook int := 0;
begin
  delete from public.security_events where created_at < v_cutoff;
  get diagnostics v_security = row_count;

  delete from public.csp_reports where created_at < v_cutoff;
  get diagnostics v_csp = row_count;

  delete from public.webhook_events
   where resolved is true
     and created_at < v_cutoff;
  get diagnostics v_webhook = row_count;

  return jsonb_build_object(
    'security_events', v_security,
    'csp_reports', v_csp,
    'webhook_events', v_webhook
  );
end;
$$;

revoke all on function public.purge_telemetry_90d() from public;
grant execute on function public.purge_telemetry_90d() to service_role;

select cron.schedule(
  'telemetry-retention-90d',
  '0 4 * * *',
  $$select public.purge_telemetry_90d();$$
)
where not exists (select 1 from cron.job where jobname = 'telemetry-retention-90d');
