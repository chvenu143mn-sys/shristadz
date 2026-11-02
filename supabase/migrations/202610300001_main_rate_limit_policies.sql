-- 2026-10-30: Main-app rate limit policies + admin registry reconciliation
--
-- 1. Creates `main_rate_limit_policies`, the runtime-editable override table
--    read by the main app's middleware (src/middleware.ts ->
--    src/lib/main-rate-limit-policy.ts).
--
-- 2. Reconciles `admin_rate_limit_policies` with the shared route registry
--    (src/lib/rate-limit-registry.ts):
--      * legacy `deals` key covered BOTH /api/deals and /api/deals/[id]; the
--        detail route now derives `deals-id`, so enabled overrides are copied
--        across (the original row stays, preserving list-route behaviour)
--      * dead keys removed: `users-plan`, `legal-versions`, `auth`, `gate`,
--        `promotions-id` (there is no /api/promotions/[id] route; only
--        /api/promotions and /api/promotions/[id]/decide exist, so the row was
--        an orphan the console surfaced but nothing could ever match)
--      * new keys seeded disabled: `users-plan-grant`, `admin-rate-limits`
--
-- Design notes:
--   * Absence of a row, or enabled=false, means "use the hardcoded registry
--     default". A row never removes protection; it only overrides it.
--   * (route_key, method) is the primary key, so GET and POST on the same path
--     can carry different policies.
--   * `main_rate_limit_policies.scope` and `.category` are TEXT (not enums) so
--     new categories can ship without a migration. Values are validated by
--     `validatePolicyInput()` in the admin app before every write.
--   * Both tables are deny-all under RLS: only the service role (server code)
--     can read or write. The admin API never exposes the service key.
--
-- Rollback:
--   DROP TABLE IF EXISTS public.main_rate_limit_policies;
--   -- admin reconciliation is data-only; restore the deleted seed rows from
--   -- 202610290001 if a full rollback is required.
--
-- Applied 2026-10-30 to the production project (zsxlcjgickerzatlzqnj) via the
-- Supabase MCP `apply_migration` tool. Because it was applied in three logical
-- parts (DDL, admin reconciliation, orphan cleanup) the migration LEDGER holds
-- three timestamped entries rather than this file's version string:
--   20261030201402  table + indexes + RLS + deny policy + service_role grant
--   20261030201408  admin reconciliation (deals -> deals-id, dead keys, seeds)
--   20261030201821  orphan cleanup (`promotions-id`, found by the console)
-- Re-running is safe: every statement is idempotent (`if not exists`,
-- `on conflict do nothing`, `where route_key in (...)`).
--
-- Post-apply state (verified): admin_rate_limit_policies = 63 rows, 0 enabled;
-- main_rate_limit_policies = 0 rows. Every row disabled => every route keeps its
-- hardcoded default, so the migration changed ZERO live limits.

create table if not exists public.main_rate_limit_policies (
  route_key      text not null,
  method         text not null default '*',
  enabled        boolean not null default false,
  limit_count    integer not null check (limit_count > 0),
  window_seconds integer not null check (window_seconds > 0),
  scope          text not null default 'ip' check (scope in ('ip', 'user', 'admin', 'global')),
  category       text not null default 'read',
  notes          text,
  updated_by     uuid references auth.users(id),
  updated_at     timestamptz not null default now(),
  primary key (route_key, method)
);

create index if not exists idx_main_rate_limit_policies_scope
  on public.main_rate_limit_policies(scope);
create index if not exists idx_main_rate_limit_policies_enabled
  on public.main_rate_limit_policies(enabled);

alter table public.main_rate_limit_policies enable row level security;

-- Deny every client role. RLS is enabled with an explicit false policy so a
-- future `grant select to authenticated` cannot accidentally expose the table.
drop policy if exists "main_rate_limit_policies_deny_clients" on public.main_rate_limit_policies;
create policy "main_rate_limit_policies_deny_clients"
on public.main_rate_limit_policies
for all
to authenticated, anon
using (false)
with check (false);

-- Service role is the only reader/writer (it also bypasses RLS, but the grant
-- documents intent and keeps parity with the other admin tables).
grant select, insert, update, delete on public.main_rate_limit_policies to service_role;

-- --------------------------------------------------------------------------
-- Admin reconciliation (data only)
-- --------------------------------------------------------------------------

-- `deals` used to resolve for both /api/deals and /api/deals/[id]. Copy the
-- row to the new `deals-id` key so the detail route keeps the same override.
insert into public.admin_rate_limit_policies
  (route_key, method, enabled, limit_count, window_seconds, scope, category, notes, updated_by, updated_at)
select
  'deals-id',
  method,
  enabled,
  limit_count,
  window_seconds,
  scope,
  category,
  coalesce(notes, '') || ' (copied from legacy key deals)',
  updated_by,
  updated_at
from public.admin_rate_limit_policies
where route_key = 'deals'
on conflict (route_key, method) do nothing;

-- Keys that never mapped to a real API route (or were duplicate aliases).
-- `promotions-id` is an orphan: no /api/promotions/[id] route file exists.
delete from public.admin_rate_limit_policies
where route_key in ('users-plan', 'legal-versions', 'auth', 'gate', 'promotions-id');

-- New registry keys, seeded disabled so they inherit the hardcoded default
-- until an administrator explicitly enables an override.
insert into public.admin_rate_limit_policies
  (route_key, method, enabled, limit_count, window_seconds, scope, category, notes)
values
  ('users-plan-grant', '*', false, 10, 60, 'admin', 'sensitive',
   'Plan grant/downgrade via POST /api/users. Default: 10/min per admin.'),
  ('admin-rate-limits', '*', false, 20, 60, 'admin', 'sensitive',
   'Rate-limit policy management API (this console). Default: 60/min reads, 20/min writes, 10/min deletes.')
on conflict (route_key, method) do nothing;
