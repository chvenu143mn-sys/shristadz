-- 2026-11-01: drop the orphaned landing-tests rate-limit policy row.
--
-- The admin Landing A/B console was deleted in the 2026-11-01 duplicate-code
-- audit: `(panel)/landing-tests/page.tsx`, `GET /api/landing-tests`, its
-- sidebar entry and its `rate-limit-registry` definition are all gone (the
-- console was historical-only — its `landing_view` producer never reached
-- `interaction_events`, see BUG-011 in AGENTS.md). The seed row written by
-- 202610290001 therefore has no registry definition left and would surface as
-- a permanent "orphaned" entry in the admin rate-limits console.
--
-- Idempotent: safe to re-run; deleting a non-existent row is a no-op.

delete from public.admin_rate_limit_policies
where route_key = 'landing-tests';
