-- 2026-10-29: Admin rate limit policies table
--
-- Runtime-editable rate-limit configuration for the admin panel. Each row is an
-- OPTIONAL override for a known admin API route. When no row exists (or the row
-- is disabled), the enforcement layer falls back to the hardcoded default from
-- rate-limit-config.ts (ADMIN_READ / ADMIN_WRITE category defaults).
--
-- This makes it possible for an administrator to tighten or loosen a route's
-- limit from the Admin Panel WITHOUT editing source code or redeploying.
--
-- Design notes:
--   * route_key matches the AdminRateLimitKey values in rate-limit-config.ts.
--   * method is a simple HTTP verb (GET, POST, PATCH, DELETE) or "*" for all.
--   * scope controls the counter dimension: ip | user | admin | global.
--   * category is informational (read/write/auth/expensive/sensitive/destructive/webhook)
--     and does not change enforcement — it documents WHY the limit was chosen.
--   * The table is deny-all for the `authenticated` role (RLS), same as
--     `app_setting`: only service_role (server code) may read/write.
--
-- Rollback:
--   DROP TABLE IF EXISTS public.admin_rate_limit_policies;
--   DROP TYPE IF EXISTS public.admin_rate_limit_scope;
--   DROP TYPE IF EXISTS public.admin_rate_limit_category;

create type public.admin_rate_limit_scope as enum ('ip', 'user', 'admin', 'global');
create type public.admin_rate_limit_category as enum ('read', 'write', 'expensive', 'auth', 'sensitive', 'destructive', 'webhook');

create table if not exists public.admin_rate_limit_policies (
  route_key  text not null,
  method     text not null default '*',
  enabled    boolean not null default true,
  limit_count integer not null check (limit_count > 0),
  window_seconds integer not null check (window_seconds > 0),
  scope      public.admin_rate_limit_scope not null default 'admin',
  category   public.admin_rate_limit_category not null default 'read',
  notes      text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key (route_key, method)
);

create index if not exists idx_admin_rate_limit_policies_scope on public.admin_rate_limit_policies(scope);
create index if not exists idx_admin_rate_limit_policies_enabled on public.admin_rate_limit_policies(enabled);

alter table public.admin_rate_limit_policies enable row level security;

-- Deny all access from the authenticated client role. Only service_role
-- (server-side code) and SECURITY DEFINER functions may read/write.
create policy "admin_rate_limit_policies_service_only"
on public.admin_rate_limit_policies
for all
to authenticated
using (false)
with check (false);

-- Seed: every route from ADMIN_RATE_LIMITS gets a disabled row so the
-- Admin Panel can show which routes are protected by defaults vs. custom
-- overrides. Disabled = "use the hardcoded default", Enabled = "use this
-- explicit value".
insert into public.admin_rate_limit_policies (route_key, method, enabled, limit_count, window_seconds, scope, category, notes)
values
  ('cms',               '*',  false, 20, 60,  'admin', 'write', 'CMS content management — writes. Default: ADMIN_WRITE (20/min).'),
('cms-id',            '*',  false, 20, 60,  'admin', 'write', 'CMS mutations — writes. Default: ADMIN_WRITE (20/min).'),
('users',             '*',  false, 20, 60,  'admin', 'write', 'User management — mutations. Default: ADMIN_WRITE (20/min).'),
  ('users-plan',        '*',  false, 20, 60,  'admin', 'write', 'Plan changes — mutations. Default: ADMIN_WRITE (20/min).'),
  ('users-purge',       '*',  false, 5,  60,  'admin', 'destructive', 'Permanent user purge — very tight. Default: ADMIN_WRITE but should be far stricter.'),
  ('videos',            '*',  false, 60, 60,  'admin', 'read',  'Video listing — reads. Default: ADMIN_READ (60/min).'),
  ('videos-bulk',       '*',  false, 20, 60,  'admin', 'write', 'Bulk video ops — mutations. Default: ADMIN_WRITE (20/min).'),
  ('deals',             '*',  false, 60, 60,  'admin', 'read',  'Deal listing — reads. Default: ADMIN_READ (60/min).'),
  ('deals-bulk',        '*',  false, 20, 60,  'admin', 'write', 'Bulk deal ops — mutations. Default: ADMIN_WRITE (20/min).'),
  ('deal-categories',   '*',  false, 60, 60,  'admin', 'read',  'Deal categories listing — reads. Default: ADMIN_READ (60/min).'),
  ('deal-categories-id','*',  false, 20, 60,  'admin', 'write', 'Deal category mutations — writes. Default: ADMIN_WRITE (20/min).'),
  ('moderation',        '*',  false, 20, 60,  'admin', 'write', 'Moderation actions — writes. Default: ADMIN_WRITE (20/min).'),
  ('comments',          '*',  false, 20, 60,  'admin', 'write', 'Comment management — writes. Default: ADMIN_WRITE (20/min).'),
  ('comments-bulk',     '*',  false, 10, 60,  'admin', 'write', 'Bulk comment ops — writes. Default: ADMIN_WRITE (20/min).'),
  ('categories',        '*',  false, 20, 60,  'admin', 'write', 'Category management — writes. Default: ADMIN_WRITE (20/min).'),
  ('categories-id',     '*',  false, 20, 60,  'admin', 'write', 'Category mutations — writes. Default: ADMIN_WRITE (20/min).'),
  ('categories-image',  '*',  false, 10, 60,  'admin', 'write', 'Category image upload — expensive. Default: ADMIN_WRITE (20/min).'),
  ('categories-transfer', '*', false, 10, 60, 'admin', 'write', 'Category transfer — writes. Default: ADMIN_WRITE (20/min).'),
  ('brands',            '*',  false, 60, 60,  'admin', 'read',  'Brand listing — reads. Default: ADMIN_READ (60/min).'),
  ('creators',          '*',  false, 60, 60,  'admin', 'read',  'Creator listing — reads. Default: ADMIN_READ (60/min).'),
  ('brand-dashboard',   '*',  false, 60, 60,  'admin', 'read',  'Brand dashboard — reads. Default: ADMIN_READ (60/min).'),
  ('analytics',         '*',  false, 30, 60,  'admin', 'expensive', 'Analytics queries — expensive reads. Default: ADMIN_READ (60/min) but tighter for analytics.'),
  ('audit-logs',        '*',  false, 30, 60,  'admin', 'read',  'Audit log reads. Default: ADMIN_READ (60/min).'),
  ('reports',           '*',  false, 30, 60,  'admin', 'read',  'Reports listing — reads. Default: ADMIN_READ (60/min).'),
  ('reports-id',        '*',  false, 20, 60,  'admin', 'write', 'Report mutations — writes. Default: ADMIN_WRITE (20/min).'),
  ('reports-id-audit',  '*',  false, 30, 60,  'admin', 'read',  'Report audit field — reads. Default: ADMIN_READ (60/min).'),
  ('cohorts-d7',        '*',  false, 20, 60,  'admin', 'read',  'D7 cohorts — reads. Default: ADMIN_READ (60/min).'),
  ('counts',            '*',  false, 60, 60,  'admin', 'read',  'Counts — reads. Default: ADMIN_READ (60/min).'),
  ('inbox',             '*',  false, 30, 60,  'admin', 'read',  'Inbox — reads. Default: ADMIN_READ (60/min).'),
  ('intent',            '*',  false, 30, 60,  'admin', 'read',  'Intent graph — reads. Default: ADMIN_READ (60/min).'),
  ('maintenance',       '*',  false, 10, 60,  'admin', 'write', 'Maintenance mode toggle — writes. Default: ADMIN_WRITE (20/min).'),
  ('feature-flags',     '*',  false, 20, 60,  'admin', 'write', 'Feature flag management — writes. Default: ADMIN_WRITE (20/min).'),
  ('landing-tests',     '*',  false, 20, 60,  'admin', 'write', 'Landing test management — writes. Default: ADMIN_WRITE (20/min).'),
  ('waitlist',          '*',  false, 30, 60,  'admin', 'read',  'Waitlist reads. Default: ADMIN_READ (60/min).'),
  ('scaling',           '*',  false, 30, 60,  'admin', 'read',  'Scaling alerts — reads. Default: ADMIN_READ (60/min).'),
  ('push-health',       '*',  false, 30, 60,  'admin', 'read',  'Push health — reads. Default: ADMIN_READ (60/min).'),
  ('storage',           '*',  false, 30, 60,  'admin', 'read',  'Storage management — reads. Default: ADMIN_READ (60/min).'),
  ('uploads',           '*',  false, 30, 60,  'admin', 'read',  'Upload management — reads. Default: ADMIN_READ (60/min).'),
  ('settings',          '*',  false, 20, 60,  'admin', 'write', 'Settings changes — writes. Default: ADMIN_WRITE (20/min).'),
  ('search-misses',     '*',  false, 30, 60,  'admin', 'read',  'Search miss logs — reads. Default: ADMIN_READ (60/min).'),
  ('referrals',         '*',  false, 30, 60,  'admin', 'read',  'Referral reads. Default: ADMIN_READ (60/min).'),
  ('security-events',   '*',  false, 30, 60,  'admin', 'read',  'Security event reads. Default: ADMIN_READ (60/min).'),
  ('legal',             '*',  false, 20, 60,  'admin', 'write', 'Legal document management — writes. Default: ADMIN_WRITE (20/min).'),
  ('legal-pending',     '*',  false, 20, 60,  'admin', 'write', 'Legal pending management — writes. Default: ADMIN_WRITE (20/min).'),
  ('legal-id',          '*',  false, 20, 60,  'admin', 'write', 'Legal doc mutations — writes. Default: ADMIN_WRITE (20/min).'),
  ('legal-versions',    '*',  false, 20, 60,  'admin', 'write', 'Legal document versions — writes. Default: ADMIN_WRITE (20/min).'),
  ('legal-id-versions', '*',  false, 20, 60,  'admin', 'write', 'Legal doc version mutations — writes. Default: ADMIN_WRITE (20/min).'),
  ('legal-versions-id', '*',  false, 10, 60,  'admin', 'write', 'Legal doc version (by id) — writes. Previously unmapped!'),
  ('notifications',     '*',  false, 20, 60,  'admin', 'write', 'Notification management — writes. Default: ADMIN_WRITE (20/min).'),
  ('pricing',           '*',  false, 20, 60,  'admin', 'write', 'Pricing management — writes. Default: ADMIN_WRITE (20/min).'),
  ('promotions',        '*',  false, 20, 60,  'admin', 'write', 'Promotion management — writes. Default: ADMIN_WRITE (20/min).'),
  ('promotions-id',     '*',  false, 20, 60,  'admin', 'write', 'Promotion mutations — writes. Default: ADMIN_WRITE (20/min).'),
  ('promotions-id-decide','*', false, 5,  60,  'admin', 'destructive', 'Promotion approve/reject — destructive. Previously unmapped!'),
  ('applications',      '*',  false, 30, 60,  'admin', 'read',  'Application listing — reads. Default: ADMIN_READ (60/min).'),
  ('applications-id',   '*',  false, 20, 60,  'admin', 'write', 'Application approve/reject — writes. Default: ADMIN_WRITE (20/min).'),
  ('catalog',           '*',  false, 60, 60,  'admin', 'read',  'Catalog reads. Default: ADMIN_READ (60/min).'),
  ('pilots',            '*',  false, 60, 60,  'admin', 'read',  'Pilot listing — reads. Default: ADMIN_READ (60/min).'),
  ('pilots-id',         '*',  false, 20, 60,  'admin', 'write', 'Pilot mutations — writes. Default: ADMIN_WRITE (20/min).'),
  ('pilots-id-products', '*', false, 20, 60,  'admin', 'write', 'Pilot product ops — writes. Default: ADMIN_WRITE (20/min).'),
  ('me',                '*',  false, 10, 60,  'admin', 'write', 'My profile — mutations. Default: ADMIN_WRITE (20/min).'),
  ('me-change-password','*', false, 5,  60,  'admin', 'sensitive', 'Password change — sensitive. Default: ADMIN_WRITE (20/min).'),
  ('auth',              '*',  false, 10, 60,  'admin', 'auth',  'Auth callbacks — auth. Default: ADMIN_READ (60/min).'),
  ('gate',              '*',  false, 20, 60,  'admin', 'auth',  'Gate unlock — auth. Default: ADMIN_READ (60/min).'),
  ('health-detailed',   '*',  false, 30, 60,  'admin', 'read',  'Health check — reads. Previously unmapped!'),
  ('webhooks',          '*',  false, 30, 60,  'admin', 'read',  'Webhook event listing — reads. Previously unmapped!');
