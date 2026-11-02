-- 202610120001_deal_event_service_role_only.sql
-- Security audit 2026-10-11 — SEC-006.
--
-- record_deal_event(text, text) is SECURITY DEFINER and was granted to anon,
-- authenticated (supabase/migrations/202610020001_deals.sql:170). The only
-- throttles on it live in the app routes (DEAL_TAP 20/min per IP, DEALS 30/min
-- per IP), and an app route is not a boundary a PostgREST client can be forced
-- through: anyone holding the public anon key could POST
-- /rest/v1/rpc/record_deal_event {"p_deal_id":…,"p_kind":"tap"} in a loop and
-- inflate Deal.viewCount / Deal.tapCount without limit while inserting one
-- interaction_events row per call (unbounded table growth on top of the forged
-- commerce metric).
--
-- This is the exact defect already fixed for views: increment_views_batch was
-- revoked from anon/authenticated in 202609160001_tier0_security_fixes.sql and
-- the route was moved onto the service-role client. record_deal_event was
-- missed. This migration closes the same hole; the matching code change is in
-- src/app/api/deals/[id]/tap/route.ts and src/app/api/deals/[id]/route.ts,
-- which now call it with createAdminClient().
--
-- EXECUTE is the only thing that changes here — the function body is untouched
-- and no RLS policy is weakened. Both callers already carry the DEAL_TAP /
-- DEALS per-IP limits, so nothing else was relying on anon reachability.
--
-- Trade-off accepted: with a service-role call auth.uid() is null, so
-- interaction_events.viewer_id is no longer populated for deal taps/views.
-- viewer_id is not read by any earnings or funnel query (deal_tap is a distinct
-- event_type used only by the deal analytics surface), so this costs
-- per-viewer attribution on an already-anonymous metric and buys an unforgeable
-- counter.
--
-- Apply via Supabase SQL editor / MCP. NOT safe for prisma db push.

revoke all on function public.record_deal_event(text, text) from public;
revoke all on function public.record_deal_event(text, text) from anon;
revoke all on function public.record_deal_event(text, text) from authenticated;
grant execute on function public.record_deal_event(text, text) to service_role;

-- Rollback:
--   grant execute on function public.record_deal_event(text, text) to anon, authenticated;
--   and revert src/app/api/deals/[id]/tap/route.ts + src/app/api/deals/[id]/route.ts
--   to the user-session Supabase client.