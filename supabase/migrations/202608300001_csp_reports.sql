-- 202608300001 — CSP violation reports table
--
-- Receives browser CSP report-uri submissions so we can spot
-- unintended CSP bypasses and adjust directives when needed.
-- Immutability matches security_events: append-only via direct insert;
-- no service_role UPDATE/DELETE.

create table if not exists public.csp_reports (
  id bigserial primary key,
  document_uri text,
  violated_directive text,
  effective_directive text,
  blocked_uri text,
  source_file text,
  line_number integer,
  column_number integer,
  script_sample text,
  disposition text,
  user_agent text,
  ip inet,
  raw jsonb,
  created_at timestamptz not null default now()
);

create index if not exists csp_reports_created_at_idx on public.csp_reports (created_at desc);
create index if not exists csp_reports_directive_idx on public.csp_reports (violated_directive, created_at desc);

revoke update, delete on public.csp_reports from public;
revoke update, delete on public.csp_reports from service_role;

alter table public.csp_reports enable row level security;

-- No read policy = blocked for everyone. Reports are reviewed out-of-band
-- (Supabase dashboard / admin log) so no client needs direct access.
drop policy if exists csp_reports_read on public.csp_reports;
create policy csp_reports_read on public.csp_reports for select using (false);

drop policy if exists csp_reports_insert on public.csp_reports;
create policy csp_reports_insert on public.csp_reports for insert with check (true);

comment on table public.csp_reports is 'Browser CSP report-uri submissions; append-only audit';
