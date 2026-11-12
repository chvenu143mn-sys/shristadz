-- Service warmer status (cold-start observability).
-- Records the last time each known warmer hit the app, so anyone can verify
-- warmers are landing without digging through GitHub/UptimeRobot UIs.
create table if not exists public.service_warm_status (
  key text primary key check (key ~ '^[a-z0-9_-]{1,40}$'),
  last_warmed_at timestamptz not null default now()
);

alter table public.service_warm_status enable row level security;

drop policy if exists service_warm_status_read on public.service_warm_status;
create policy service_warm_status_read on public.service_warm_status
  for select to anon, authenticated
  using (true);

create or replace function public.record_service_warm(p_key text)
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  insert into public.service_warm_status (key, last_warmed_at)
  values (p_key, now())
  on conflict (key) do update set last_warmed_at = now();
$$;

revoke all on function public.record_service_warm(text) from public;
grant execute on function public.record_service_warm(text) to anon, authenticated, service_role;
