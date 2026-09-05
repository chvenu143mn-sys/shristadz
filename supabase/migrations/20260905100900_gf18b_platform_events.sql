-- 20260905100900_gf18b_platform_events.sql
-- GF-18b: platform_events sink for Edge/trigger diagnostics + service-role-only RPC.
-- Apply via Supabase SQL editor / supabase MCP. NOT safe for prisma db push.
-- Rollback: drop function public.log_platform_event(text, text, text, jsonb); drop table public.platform_events;

create table if not exists public.platform_events (
  id uuid primary key default gen_random_uuid(),
  route text,
  level text,
  message text,
  meta jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_events_created
  on public.platform_events (created_at desc);
create index if not exists idx_platform_events_route_level
  on public.platform_events (route, level, created_at desc);

alter table public.platform_events enable row level security;
revoke all on table public.platform_events from public, anon, authenticated;

create or replace function public.log_platform_event(
  p_route text,
  p_level text,
  p_message text,
  p_meta jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_id uuid;
begin
  insert into public.platform_events (route, level, message, meta)
  values (p_route, p_level, p_message, p_meta)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.log_platform_event(text, text, text, jsonb) from public;
grant execute on function public.log_platform_event(text, text, text, jsonb) to service_role;
