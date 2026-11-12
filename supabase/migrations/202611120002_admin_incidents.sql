-- 202611120002_admin_incidents.sql
-- Incident management console (P2): a minimal table for outages and security
-- incidents so operators can record severity, affected services, owner, a
-- timeline and resolution — instead of only scattered health pages.
--
-- RLS: fully service_role-only through the admin API; no anon/authenticated
-- grants, no permissive policies are added, so default-deny applies to the
-- public roles (matching the repo's post-202610310006 posture).
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

create table if not exists public.admin_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 200),
  severity text not null default 'medium' check (severity in ('critical','high','medium','low')),
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  affected_services text[] not null default '{}',
  summary text,
  owner_id text references public."User"(id) on delete set null,
  created_by text references public."User"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_admin_incidents_status_created on public.admin_incidents (status, created_at desc);
create index if not exists idx_admin_incidents_severity on public.admin_incidents (severity);

-- Rollback:
--   drop table if exists public.admin_incidents;
